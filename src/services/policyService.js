const db = require('../config/database');
const audit = require('./auditService');
const { integer, money } = require('../lib/validate');

const get = () => db.prepare('SELECT * FROM policy WHERE id = 1').get();

function update(input, userId) {
  const next = {
    max_loans: integer(input.maxLoans, 'Loan limit', 1, 50),
    loan_days: integer(input.loanDays, 'Loan days', 1, 365),
    max_renewals: integer(input.maxRenewals, 'Renewals allowed', 0, 10),
    renewal_days: integer(input.renewalDays, 'Renewal days', 1, 365),
    daily_rate: money(input.dailyRate, 'Daily fine rate'),
    max_fine: money(input.maxFine, 'Maximum fine'),
    hold_hours: integer(input.holdHours, 'Hold time', 1, 720),
    unpaid_threshold: money(input.unpaidThreshold, 'Unpaid fine limit')
  };
  return db.transaction(() => {
    const before = get();
    const changes = Object.keys(next).filter((key) => next[key] !== before[key]);
    db.prepare(`UPDATE policy SET ${Object.keys(next).map((key) => `${key} = @${key}`).join(', ')} WHERE id = 1`).run(next);
    if (changes.length) audit.record(userId, 'UPDATE_POLICY', 'policy', 1, changes.map((key) => `${key}: ${before[key]} to ${next[key]}`).join('; '));
    return get();
  })();
}
module.exports = { get, update };
