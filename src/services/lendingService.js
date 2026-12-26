const db = require('../config/database');
const clock = require('../lib/clock');
const audit = require('./auditService');
const policy = require('./policyService');
const catalogue = require('./catalogueService');
const members = require('./memberService');
const fines = require('./fineService');
const reservations = require('./reservationService');
const { invalid, notFound, conflict } = require('../lib/errors');
const { text, integer, birr } = require('../lib/validate');

const SELECT = `SELECT l.*, c.barcode, c.book_id, b.title, b.author, m.full_name, m.university_id
  FROM loan l JOIN book_copy c ON c.id = l.copy_id JOIN book b ON b.id = c.book_id JOIN member m ON m.id = l.member_id`;
// Adds the days overdue and the fine so far, so an open loan shows its cost before it is returned.
const withOverdue = (loan) => ({
  ...loan,
  days_overdue: loan.returned_at ? 0 : fines.overdueDays(loan.due_date, clock.today()),
  fine_so_far: loan.returned_at ? 0 : fines.calculate(loan, clock.today())
});
function findCopy(barcode) {
  const copy = db.prepare('SELECT c.*, b.title, b.replacement_value, b.is_active FROM book_copy c JOIN book b ON b.id = c.book_id WHERE c.barcode = ?').get(text(barcode, 'Barcode'));
  if (!copy || !copy.is_active) throw notFound('No book copy has that barcode.');
  return copy;
}
// Every reason a member cannot borrow, for the check-out screen and the check-out itself.
function eligibility(member) {
  const rules = policy.get();
  const reasons = [members.blockedReason(member)];
  if (member.open_loans >= rules.max_loans) reasons.push(`The loan limit of ${rules.max_loans} books has been reached.`);
  if (member.balance > rules.unpaid_threshold) reasons.push(`Unpaid fines of ${birr(member.balance)} are above the ${birr(rules.unpaid_threshold)} limit.`);
  return reasons.filter(Boolean);
}
function checkMember(universityId) {
  const member = members.findByUniversityId(universityId);
  return { member, reasons: eligibility(member), dueDate: clock.addDays(clock.today(), policy.get().loan_days) };
}
function checkOut(input, userId) {
  reservations.expireHolds();
  return db.transaction(() => {
    const member = members.findByUniversityId(input.universityId);
    const copy = findCopy(input.barcode);
    const reasons = eligibility(member);
    if (reasons.length) throw conflict(reasons.join(' '));
    const own = db.prepare("SELECT * FROM reservation WHERE member_id = ? AND book_id = ? AND status IN ('WAITING','READY')").get(member.id, copy.book_id);
    const heldForMember = copy.status === 'ON_HOLD' && own?.copy_id === copy.id;
    if (copy.status === 'BORROWED') throw conflict('This copy is already on loan.');
    if (copy.status === 'ON_HOLD' && !heldForMember) throw conflict('This copy is being held for another member.');
    if (copy.status === 'UNAVAILABLE') throw conflict('This copy is marked unavailable.');
    if (db.prepare('SELECT 1 FROM loan l JOIN book_copy c ON c.id = l.copy_id WHERE l.member_id = ? AND c.book_id = ? AND l.returned_at IS NULL').get(member.id, copy.book_id)) throw conflict('This member already has a copy of this book.');

    const rules = policy.get();
    // The rate and cap are stored on the loan, so later rule changes do not affect it.
    const id = db.prepare(`INSERT INTO loan (copy_id, member_id, issued_by, checked_out_at, due_date, daily_rate, fine_cap) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(copy.id, member.id, userId, clock.iso(), clock.addDays(clock.today(), rules.loan_days), rules.daily_rate, copy.replacement_value ?? rules.max_fine).lastInsertRowid;
    db.prepare("UPDATE book_copy SET status = 'BORROWED' WHERE id = ?").run(copy.id);
    if (own) {
      db.prepare("UPDATE reservation SET status = 'FULFILLED' WHERE id = ?").run(own.id);
      if (own.status === 'READY' && !heldForMember) reservations.assignNextHold(own.copy_id);
    }
    audit.record(userId, 'CHECK_OUT', 'loan', id, `${copy.barcode} to ${member.university_id}`);
    return withOverdue(db.prepare(`${SELECT} WHERE l.id = ?`).get(id));
  })();
}
function returnCopy(input, userId) {
  return db.transaction(() => {
    const copy = findCopy(input.barcode);
    const loan = db.prepare('SELECT * FROM loan WHERE copy_id = ? AND returned_at IS NULL').get(copy.id);
    if (!loan) throw conflict('This copy is not on loan.');
    const overdue = fines.overdueDays(loan.due_date, clock.today());
    db.prepare('UPDATE loan SET returned_at = ? WHERE id = ?').run(clock.iso(), loan.id);
    const fine = fines.assess(loan, clock.today());
    const hold = reservations.assignNextHold(copy.id);
    audit.record(userId, 'RETURN', 'loan', loan.id, `${copy.barcode}, ${overdue} days overdue, fine ${birr(fine?.amount || 0)}`);
    return { loan: db.prepare(`${SELECT} WHERE l.id = ?`).get(loan.id), daysOverdue: overdue, fine, hold, balance: members.get(loan.member_id).balance };
  })();
}
function renew(loanId, memberId, userId) {
  return db.transaction(() => {
    const loan = db.prepare(`${SELECT} WHERE l.id = ? AND l.member_id = ? AND l.returned_at IS NULL`).get(loanId, memberId);
    if (!loan) throw notFound('Loan not found.');
    const rules = policy.get();
    const blocked = members.blockedReason(members.get(memberId));
    if (blocked) throw conflict(blocked);
    if (loan.due_date < clock.today()) throw conflict('Overdue books cannot be renewed.');
    if (loan.renewal_count >= rules.max_renewals) throw conflict('This loan has reached its renewal limit.');
    if (db.prepare("SELECT 1 FROM reservation WHERE book_id = ? AND status = 'WAITING'").get(loan.book_id)) throw conflict('Another member is waiting for this book.');
    const due = clock.addDays(loan.due_date, rules.renewal_days);
    db.prepare('UPDATE loan SET due_date = ?, renewal_count = renewal_count + 1 WHERE id = ?').run(due, loanId);
    audit.record(userId, 'RENEW', 'loan', loanId, `New due date ${due}`);
    return withOverdue(db.prepare(`${SELECT} WHERE l.id = ?`).get(loanId));
  })();
}
const forMember = (memberId) => db.prepare(`${SELECT} WHERE l.member_id = ? ORDER BY l.returned_at IS NOT NULL, l.due_date LIMIT 100`).all(memberId).map(withOverdue);
const open = ({ search = '', overdueOnly = false } = {}) => db.prepare(`${SELECT} WHERE l.returned_at IS NULL
  AND (b.title LIKE @term OR m.full_name LIKE @term OR m.university_id LIKE @term OR c.barcode LIKE @term)
  AND (@overdue = 0 OR l.due_date < @today) ORDER BY l.due_date LIMIT 500`)
  .all({ term: `%${search}%`, overdue: overdueOnly ? 1 : 0, today: clock.today() }).map(withOverdue);

function addCopies(bookId, input, userId) {
  const count = integer(input.count, 'Copies', 1, 100);
  return db.transaction(() => {
    const book = catalogue.get(bookId);
    catalogue.insertCopies(bookId, count).forEach(reservations.assignNextHold);
    audit.record(userId, 'ADD_COPIES', 'book', bookId, `${count} for ${book.title}`);
    return catalogue.copies(bookId);
  })();
}
// Lets a librarian take a lost or damaged copy out of lending, or bring it back.
function setCopyAvailable(copyId, available, userId) {
  db.transaction(() => {
    const copy = db.prepare('SELECT * FROM book_copy WHERE id = ?').get(copyId);
    if (!copy) throw notFound('Copy not found.');
    if (copy.status !== (available ? 'UNAVAILABLE' : 'AVAILABLE')) throw invalid('Only copies on the shelf can be changed.');
    if (available) reservations.assignNextHold(copyId);
    else db.prepare("UPDATE book_copy SET status = 'UNAVAILABLE' WHERE id = ?").run(copyId);
    audit.record(userId, available ? 'COPY_AVAILABLE' : 'COPY_UNAVAILABLE', 'book_copy', copyId, copy.barcode);
  })();
}
module.exports = { checkMember, checkOut, returnCopy, renew, forMember, open, addCopies, setCopyAvailable };
