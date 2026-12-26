const db = require('../config/database');
const clock = require('../lib/clock');
const notifications = require('./notificationService');
const reservations = require('./reservationService');

// Expires old holds and sends due-date notices. Safe to run at any time and as often as needed.
function runDailyJobs() {
  reservations.expireHolds();
  const today = clock.today();
  const loans = db.prepare(`SELECT l.id, l.member_id, l.due_date, b.title FROM loan l JOIN book_copy c ON c.id = l.copy_id JOIN book b ON b.id = c.book_id
    WHERE l.returned_at IS NULL AND l.due_date <= ?`).all(clock.addDays(today, 2));
  for (const loan of loans) {
    const overdue = loan.due_date < today;
    notifications.send(loan.member_id, overdue ? 'OVERDUE' : 'DUE_SOON', `loan:${loan.id}:${loan.due_date}`,
      overdue ? `"${loan.title}" was due on ${clock.longDate(loan.due_date)}. A fine is added for each day it is late.` : `"${loan.title}" is due on ${clock.longDate(loan.due_date)}.`);
  }
}
module.exports = { runDailyJobs };
