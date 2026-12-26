const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DEMO_DATA = 'true';
const { db } = require('./helpers');
const { seed } = require('../src/config/seed');
const clock = require('../src/lib/clock');
const lending = require('../src/services/lendingService');
const members = require('../src/services/memberService');
const fines = require('../src/services/fineService');
const reservations = require('../src/services/reservationService');

test('sample data loads once and gives each student their own situation', () => {
  seed(); seed();
  const count = (sql) => db.prepare(sql).pluck().get();
  const reasons = (n) => lending.checkMember(`STU-00${n}`).reasons.join(' ');
  const member = (n) => members.findByUniversityId(`STU-00${n}`);
  const openLoans = (n) => lending.forMember(member(n).id).filter((loan) => !loan.returned_at);
  const latest = (n) => reservations.forMember(member(n).id)[0];

  assert.equal(count('SELECT COUNT(*) FROM book'), 24);
  assert.equal(count('SELECT COUNT(*) FROM member'), 8);
  assert.equal(member(1).balance, 2000);
  assert.equal(openLoans(1)[0].due_date, clock.addDays(clock.today(), 1));
  assert.equal(openLoans(2)[0].fine_so_far, 2000);
  assert.equal(latest(3).status, 'WAITING');
  assert.equal(latest(4).status, 'READY');
  assert.equal(member(5).balance, 3500);
  assert.match(reasons(5), /Unpaid fines/);
  assert.match(reasons(6), /loan limit/);
  assert.match(reasons(7), /suspended/i);
  assert.deepEqual(fines.forMember(member(8).id).map((fine) => fine.balance), [0, 0]);
  assert.equal(openLoans(8)[0].renewal_count, 1);
  for (const n of [1, 2, 3, 4, 8]) assert.equal(reasons(n), '');
});
