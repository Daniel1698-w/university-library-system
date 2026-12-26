const db = require('../config/database');
const clock = require('../lib/clock');
const audit = require('./auditService');
const { invalid, notFound } = require('../lib/errors');
const { money, text, birr } = require('../lib/validate');

const overdueDays = (dueDate, day) => Math.max(0, clock.daysBetween(dueDate, day));
const calculate = (loan, day) => Math.min(overdueDays(loan.due_date, day) * loan.daily_rate, loan.fine_cap);

const SELECT = `SELECT * FROM (SELECT f.id, f.loan_id, f.overdue_days, f.amount, f.created_at, l.due_date, l.returned_at, l.member_id,
    b.title, m.full_name, m.university_id,
    COALESCE((SELECT SUM(amount) FROM fine_adjustment WHERE fine_id = f.id), 0) AS adjusted,
    COALESCE((SELECT SUM(amount) FROM fine_payment WHERE fine_id = f.id), 0) AS paid
  FROM fine f JOIN loan l ON l.id = f.loan_id JOIN book_copy c ON c.id = l.copy_id JOIN book b ON b.id = c.book_id JOIN member m ON m.id = l.member_id)`;
const withBalance = (fine) => ({ ...fine, balance: fine.amount + fine.adjusted - fine.paid });

function assess(loan, day) {
  const amount = calculate(loan, day);
  if (!amount) return null;
  const id = db.prepare('INSERT INTO fine (loan_id, overdue_days, amount, created_at) VALUES (?, ?, ?, ?)')
    .run(loan.id, overdueDays(loan.due_date, day), amount, clock.iso()).lastInsertRowid;
  return withBalance(db.prepare(`${SELECT} WHERE id = ?`).get(id));
}
function get(id) {
  const fine = db.prepare(`${SELECT} WHERE id = ?`).get(id);
  if (!fine) throw notFound('Fine not found.');
  return {
    ...withBalance(fine),
    payments: db.prepare('SELECT p.*, u.username FROM fine_payment p JOIN user_account u ON u.id = p.recorded_by WHERE p.fine_id = ? ORDER BY p.id').all(id),
    adjustments: db.prepare('SELECT a.*, u.username FROM fine_adjustment a JOIN user_account u ON u.id = a.adjusted_by WHERE a.fine_id = ? ORDER BY a.id').all(id)
  };
}
const forMember = (memberId) => db.prepare(`${SELECT} WHERE member_id = ? ORDER BY id DESC`).all(memberId).map(withBalance);
const list = ({ search = '', unpaid = false } = {}) => db.prepare(`${SELECT}
  WHERE (title LIKE @term OR full_name LIKE @term OR university_id LIKE @term) ${unpaid ? 'AND amount + adjusted - paid > 0' : ''}
  ORDER BY id DESC LIMIT 200`).all({ term: `%${search}%` }).map(withBalance);

function pay(id, input, userId) {
  const amount = money(input.amount, 'Payment', { min: 1 });
  return db.transaction(() => {
    const { balance } = get(id);
    if (amount > balance) throw invalid(`The payment is more than the balance of ${birr(balance)}.`);
    db.prepare('INSERT INTO fine_payment (fine_id, amount, paid_on, recorded_by) VALUES (?, ?, ?, ?)').run(id, amount, clock.today(), userId);
    audit.record(userId, 'RECORD_PAYMENT', 'fine', id, birr(amount));
    return get(id);
  })();
}
// A negative amount waives part of the fine. A positive amount adds to it.
function adjust(id, input, userId) {
  const amount = money(input.amount, 'Adjustment', { signed: true });
  const reason = text(input.reason, 'Reason', { max: 300 });
  if (amount === 0) throw invalid('Adjustment cannot be zero.');
  return db.transaction(() => {
    const { balance } = get(id);
    if (balance + amount < 0) throw invalid(`You can waive at most ${birr(balance)}.`);
    db.prepare('INSERT INTO fine_adjustment (fine_id, amount, reason, adjusted_by, adjusted_at) VALUES (?, ?, ?, ?, ?)').run(id, amount, reason, userId, clock.iso());
    audit.record(userId, 'ADJUST_FINE', 'fine', id, `${birr(amount)}: ${reason}`);
    return get(id);
  })();
}
module.exports = { overdueDays, calculate, assess, get, forMember, list, pay, adjust };
