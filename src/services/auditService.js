const db = require('../config/database');
const clock = require('../lib/clock');

function record(userId, action, entityType, entityId, details = '') {
  db.prepare(`INSERT INTO audit_log (user_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(userId, action, entityType, entityId, details, clock.iso());
}
function list({ search = '', page = 1 } = {}) {
  const term = `%${search}%`;
  const where = `WHERE a.action LIKE ? OR a.details LIKE ? OR COALESCE(u.username, 'system') LIKE ?`;
  const from = `FROM audit_log a LEFT JOIN user_account u ON u.id = a.user_id ${where}`;
  return {
    total: db.prepare(`SELECT COUNT(*) AS n ${from}`).get(term, term, term).n,
    entries: db.prepare(`SELECT a.*, COALESCE(u.username, 'system') AS username ${from}
      ORDER BY a.id DESC LIMIT 25 OFFSET ?`).all(term, term, term, (page - 1) * 25)
  };
}
module.exports = { record, list };
