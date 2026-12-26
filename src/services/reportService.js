const db = require('../config/database');
const clock = require('../lib/clock');
const lending = require('./lendingService');
const { invalid } = require('../lib/errors');
const { date } = require('../lib/validate');

const TYPES = {
  overdue: () => lending.open({ overdueOnly: true }),
  activity: (period) => db.prepare(`SELECT l.checked_out_at, l.due_date, l.returned_at, b.title, m.full_name, m.university_id
    FROM loan l JOIN book_copy c ON c.id = l.copy_id JOIN book b ON b.id = c.book_id JOIN member m ON m.id = l.member_id
    WHERE substr(l.checked_out_at, 1, 10) BETWEEN @from AND @to OR substr(l.returned_at, 1, 10) BETWEEN @from AND @to ORDER BY l.id DESC LIMIT 1000`).all(period),
  fines: (period) => db.prepare(`SELECT * FROM (SELECT f.created_at, f.overdue_days, f.amount, b.title, m.full_name, m.university_id,
      COALESCE((SELECT SUM(amount) FROM fine_adjustment WHERE fine_id = f.id), 0) AS adjusted,
      COALESCE((SELECT SUM(amount) FROM fine_payment WHERE fine_id = f.id), 0) AS paid
    FROM fine f JOIN loan l ON l.id = f.loan_id JOIN book_copy c ON c.id = l.copy_id JOIN book b ON b.id = c.book_id JOIN member m ON m.id = l.member_id
    WHERE substr(f.created_at, 1, 10) BETWEEN @from AND @to ORDER BY f.id DESC LIMIT 1000)`).all(period).map((row) => ({ ...row, balance: row.amount + row.adjusted - row.paid })),
  books: (period) => db.prepare(`SELECT b.title, b.author, b.category, COUNT(DISTINCT c.id) AS copies,
      COUNT(DISTINCT CASE WHEN substr(l.checked_out_at, 1, 10) BETWEEN @from AND @to THEN l.id END) AS loans
    FROM book b LEFT JOIN book_copy c ON c.book_id = b.id LEFT JOIN loan l ON l.copy_id = c.id
    WHERE b.is_active = 1 GROUP BY b.id ORDER BY loans DESC, b.title LIMIT 1000`).all(period),
  members: () => db.prepare(`SELECT m.full_name, m.university_id, m.status, m.expiry_date,
      COUNT(l.id) AS loans, COUNT(CASE WHEN l.id IS NOT NULL AND l.returned_at IS NULL THEN 1 END) AS open_loans
    FROM member m LEFT JOIN loan l ON l.member_id = m.id GROUP BY m.id ORDER BY m.full_name LIMIT 1000`).all()
};
function run(type, from, to) {
  if (!Object.hasOwn(TYPES, type)) throw invalid('Choose a report type.');
  const period = { from: date(from || clock.addDays(clock.today(), -30), 'From date'), to: date(to || clock.today(), 'To date') };
  if (period.from > period.to) throw invalid('The from date must be before the to date.');
  return { type, ...period, rows: TYPES[type](period) };
}
const summary = () => db.prepare(`SELECT
  (SELECT COUNT(*) FROM book WHERE is_active = 1) AS books,
  (SELECT COUNT(*) FROM book_copy c JOIN book b ON b.id = c.book_id WHERE b.is_active = 1) AS copies,
  (SELECT COUNT(*) FROM member WHERE status = 'ACTIVE' AND expiry_date >= @today) AS members,
  (SELECT COUNT(*) FROM loan WHERE returned_at IS NULL) AS openLoans,
  (SELECT COUNT(*) FROM loan WHERE returned_at IS NULL AND due_date < @today) AS overdue,
  (SELECT COUNT(*) FROM reservation WHERE status IN ('WAITING','READY')) AS reservations,
  (SELECT COALESCE(SUM(amount), 0) FROM fine_payment) AS paid,
  (SELECT COALESCE(SUM(amount), 0) FROM fine) + (SELECT COALESCE(SUM(amount), 0) FROM fine_adjustment)
    - (SELECT COALESCE(SUM(amount), 0) FROM fine_payment) AS unpaid`).get({ today: clock.today() });

module.exports = { run, summary };
