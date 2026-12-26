const db = require('../config/database');
const FINE_PER_DAY = Number(process.env.FINE_PER_DAY || 5);

function overdueDays(dueAt, returnedAt = new Date()) {
  const due = new Date(`${dueAt}T00:00:00`);
  const end = returnedAt instanceof Date ? returnedAt : new Date(`${returnedAt}T00:00:00`);
  return Math.max(0, Math.ceil((end - due) / 86400000));
}

function assessFine(loanId, userId, dueAt, returnedAt = new Date()) {
  const days = overdueDays(dueAt, returnedAt);
  const amount = days * FINE_PER_DAY;
  if (amount <= 0) return null;
  const existing = db.prepare('SELECT * FROM fines WHERE loan_id=?').get(loanId);
  if (existing) return existing;
  const result = db.prepare('INSERT INTO fines(loan_id,user_id,amount) VALUES(?,?,?)').run(loanId,userId,amount);
  return db.prepare('SELECT * FROM fines WHERE id=?').get(result.lastInsertRowid);
}
module.exports = { overdueDays, assessFine, FINE_PER_DAY };
