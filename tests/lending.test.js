const test = require('node:test');
const assert = require('node:assert/strict');
const { db, start, staff, memberInput } = require('./helpers');
const clock = require('../src/lib/clock');
const { runDailyJobs } = require('../src/services/jobs');

let app; let desk; let admin; const students = {};
let counter = 0;
test.before(async () => {
  staff('desk', 'LIBRARIAN'); staff('admin', 'ADMIN');
  app = await start();
  desk = await app.signIn('desk'); admin = await app.signIn('admin');
  for (const n of [1, 2, 3]) {
    const { member } = (await desk('POST', '/members', memberInput(n))).body;
    students[n] = { id: member.id, call: await app.signIn(`UGR/${n}`) };
  }
});
test.after(() => app.close());
test.afterEach(() => clock.setOffsetDays(0));

async function book(copies = 1, extra = {}) {
  const { id } = (await desk('POST', '/books', { title: `Book ${++counter}`, author: 'Author', copies, ...extra })).body.book;
  return { id, barcodes: (await desk('GET', `/books/${id}`)).body.copies.map((copy) => copy.barcode) };
}
const checkOut = (n, barcode) => desk('POST', '/loans', { universityId: `UGR/${n}`, barcode });
const giveBack = (barcode) => desk('POST', '/returns', { barcode });
const reserve = (n, bookId) => students[n].call('POST', '/my/reservations', { bookId });
const mine = async (n) => (await students[n].call('GET', '/my')).body;

test('check-out sets the due date and blocks a second loan of the copy', async () => {
  const { id, barcodes } = await book();
  const { body } = await checkOut(1, barcodes[0]);
  assert.equal(body.loan.due_date, clock.addDays(clock.today(), 14));
  assert.equal((await desk('GET', `/books/${id}`)).body.book.available_copies, 0);
  assert.equal((await checkOut(2, barcodes[0])).status, 409);
  assert.equal((await giveBack(barcodes[0])).body.fine, null);
  assert.equal((await giveBack(barcodes[0])).status, 409);
});
test('the database itself refuses two open loans for one copy', async () => {
  const { barcodes } = await book();
  await checkOut(1, barcodes[0]);
  assert.throws(() => db.prepare(`INSERT INTO loan (copy_id, member_id, issued_by, checked_out_at, due_date, daily_rate, fine_cap)
    SELECT copy_id, member_id, issued_by, checked_out_at, due_date, 0, 0 FROM loan WHERE returned_at IS NULL LIMIT 1`).run(), /UNIQUE/);
  await giveBack(barcodes[0]);
});
test('a return 3 days late is fined 3 days, and payments reduce the balance', async () => {
  const { barcodes } = await book();
  await checkOut(1, barcodes[0]);
  clock.setOffsetDays(17);
  const { body } = await giveBack(barcodes[0]);
  assert.equal(body.daysOverdue, 3);
  assert.equal(body.fine.amount, 1500);
  const pay = (amount) => desk('POST', `/fines/${body.fine.id}/payments`, { amount });
  assert.equal((await pay('15.01')).status, 400);
  assert.equal((await pay('0')).status, 400);
  assert.equal((await pay('5')).body.fine.balance, 1000);
  const done = await pay('10');
  assert.equal(done.body.fine.balance, 0);
  assert.equal(done.body.fine.payments.length, 2);
});
test('a fine never exceeds the replacement value of the book', async () => {
  const { barcodes } = await book(1, { replacementValue: '12.50' });
  await checkOut(1, barcodes[0]);
  clock.setOffsetDays(100);
  const { body } = await giveBack(barcodes[0]);
  assert.equal(body.fine.amount, 1250);
  assert.equal((await admin('POST', `/fines/${body.fine.id}/adjustments`, { amount: '-12.50', reason: '' })).status, 400);
  assert.equal((await admin('POST', `/fines/${body.fine.id}/adjustments`, { amount: '-13', reason: 'Too much' })).status, 400);
  assert.equal((await admin('POST', `/fines/${body.fine.id}/adjustments`, { amount: '-12.50', reason: 'Illness' })).body.fine.balance, 0);
});
test('changing the rate does not affect books already on loan', async () => {
  const { barcodes } = await book();
  await checkOut(1, barcodes[0]);
  db.prepare('UPDATE policy SET daily_rate = 9900').run();
  clock.setOffsetDays(15);
  const { body } = await giveBack(barcodes[0]);
  db.prepare('UPDATE policy SET daily_rate = 500').run();
  assert.equal(body.fine.amount, 500);
  await desk('POST', `/fines/${body.fine.id}/payments`, { amount: '5' });
});
test('unpaid fines above the limit block borrowing until paid', async () => {
  const first = await book(); const second = await book();
  await checkOut(3, first.barcodes[0]);
  clock.setOffsetDays(19);
  const { fine } = (await giveBack(first.barcodes[0])).body;
  const refused = await checkOut(3, second.barcodes[0]);
  assert.equal(refused.status, 409);
  assert.match(refused.body.error, /Unpaid fines/);
  await desk('POST', `/fines/${fine.id}/payments`, { amount: '25' });
  assert.equal((await checkOut(3, second.barcodes[0])).status, 200);
  await giveBack(second.barcodes[0]);
});
test('the loan limit, suspension and end date block borrowing', async () => {
  const { barcodes } = await book(1);
  db.prepare('UPDATE policy SET max_loans = 1').run();
  const other = await book();
  await checkOut(2, other.barcodes[0]);
  assert.match((await checkOut(2, barcodes[0])).body.error, /loan limit/);
  db.prepare('UPDATE policy SET max_loans = 5').run();
  await giveBack(other.barcodes[0]);
  for (const change of [{ status: 'SUSPENDED' }, { expiryDate: '2020-01-01' }]) {
    await desk('PUT', `/members/${students[2].id}`, memberInput(2, change));
    assert.equal((await checkOut(2, barcodes[0])).status, 409);
  }
  await desk('PUT', `/members/${students[2].id}`, memberInput(2));
});
test('a returned book is held for whoever reserved it first', async () => {
  const { id, barcodes } = await book();
  assert.equal((await reserve(2, id)).status, 409, 'available books cannot be reserved');
  await checkOut(1, barcodes[0]);
  assert.equal((await reserve(1, id)).status, 409, 'the borrower cannot reserve it');
  assert.equal((await reserve(2, id)).body.reservation.queue_position, 1);
  assert.equal((await reserve(3, id)).body.reservation.queue_position, 2);
  assert.equal((await reserve(2, id)).status, 409, 'no duplicate reservations');
  assert.equal((await giveBack(barcodes[0])).body.hold.member, 'Student 2');
  assert.equal((await checkOut(3, barcodes[0])).status, 409, 'nobody else can take a held copy');
  assert.ok((await mine(2)).notifications.some((notice) => notice.type === 'READY'));
  assert.equal((await checkOut(2, barcodes[0])).status, 200);
  assert.equal((await mine(2)).reservations[0].status, 'FULFILLED');
  assert.equal((await giveBack(barcodes[0])).body.hold.member, 'Student 3');
  await students[3].call('DELETE', `/my/reservations/${(await mine(3)).reservations[0].id}`);
  assert.equal((await desk('GET', `/books/${id}`)).body.book.available_copies, 1);
});
test('a book can be reserved and cancelled more than once', async () => {
  const { id, barcodes } = await book();
  await checkOut(1, barcodes[0]);
  for (let i = 0; i < 3; i++) {
    const { reservation } = (await reserve(2, id)).body;
    assert.equal((await students[3].call('DELETE', `/my/reservations/${reservation.id}`)).status, 404, 'not someone else\'s');
    assert.equal((await students[2].call('DELETE', `/my/reservations/${reservation.id}`)).status, 200);
  }
  await giveBack(barcodes[0]);
});
test('an uncollected hold passes to the next member', async () => {
  const { id, barcodes } = await book();
  await checkOut(1, barcodes[0]);
  await reserve(2, id); await reserve(3, id);
  await giveBack(barcodes[0]);
  clock.setOffsetDays(3);
  runDailyJobs();
  assert.equal((await mine(2)).reservations[0].status, 'EXPIRED');
  assert.equal((await mine(3)).reservations[0].status, 'READY');
  await students[3].call('DELETE', `/my/reservations/${(await mine(3)).reservations[0].id}`);
});
test('renewal works once, and not when overdue or when someone is waiting', async () => {
  const { id, barcodes } = await book();
  const { loan } = (await checkOut(1, barcodes[0])).body;
  const renew = (n = 1) => students[n].call('POST', `/my/loans/${loan.id}/renew`);
  assert.equal((await renew(2)).status, 404);
  const { reservation } = (await reserve(2, id)).body;
  assert.match((await renew()).body.error, /waiting/);
  await students[2].call('DELETE', `/my/reservations/${reservation.id}`);
  clock.setOffsetDays(15);
  assert.match((await renew()).body.error, /Overdue/);
  clock.setOffsetDays(0);
  assert.equal((await renew()).body.loan.due_date, clock.addDays(loan.due_date, 7));
  assert.match((await renew()).body.error, /limit/);
  await giveBack(barcodes[0]);
});
test('due notices are sent once', async () => {
  const { barcodes } = await book();
  await checkOut(1, barcodes[0]);
  clock.setOffsetDays(13); runDailyJobs(); runDailyJobs();
  clock.setOffsetDays(15); runDailyJobs(); runDailyJobs();
  const types = (await mine(1)).notifications.filter((notice) => notice.message.includes(`Book ${counter}"`)).map((notice) => notice.type).sort();
  assert.deepEqual(types, ['DUE_SOON', 'OVERDUE']);
  const overdue = (await desk('GET', '/loans?overdue=true')).body.loans;
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].fine_so_far, 500);
  assert.equal((await desk('GET', '/reports/overdue')).body.rows.length, 1);
  clock.setOffsetDays(0); await giveBack(barcodes[0]);
});
test('new copies go to waiting members, and unavailable copies cannot be lent', async () => {
  const { id, barcodes } = await book();
  await checkOut(1, barcodes[0]);
  await reserve(2, id);
  const { copies } = (await desk('POST', `/books/${id}/copies`, { count: 2 })).body;
  assert.deepEqual(copies.map((copy) => copy.status), ['BORROWED', 'ON_HOLD', 'AVAILABLE']);
  await desk('PUT', `/copies/${copies[2].id}/available`, { available: false });
  assert.equal((await checkOut(3, copies[2].barcode)).status, 409);
  assert.equal((await desk('DELETE', `/books/${id}`)).status, 409);
});
test('reports cover every type and reject bad input', async () => {
  for (const type of ['overdue', 'activity', 'fines', 'books', 'members']) assert.equal((await admin('GET', `/reports/${type}`)).status, 200);
  assert.equal((await admin('GET', '/reports/constructor')).status, 400);
  assert.equal((await admin('GET', '/reports/fines?from=2027-01-02&to=2027-01-01')).status, 400);
  const summary = (await admin('GET', '/reports/summary')).body;
  assert.equal(summary.unpaid, 0);
  assert.ok(summary.paid > 0);
});
test('each role can only do its own work', async () => {
  const { call } = students[1];
  for (const url of ['/loans', '/fines', '/reservations', '/reports/summary']) assert.equal((await call('GET', url)).status, 403);
  assert.equal((await admin('POST', '/loans', {})).status, 403);
  assert.equal((await desk('GET', '/my')).status, 403);
  assert.equal((await app.client()('GET', '/books')).status, 401);
});
