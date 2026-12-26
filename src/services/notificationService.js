const db = require('../config/database');
const clock = require('../lib/clock');

// The unique key on member, type and reference stops the same notice being sent twice.
function send(memberId, type, reference, message) {
  db.prepare(`INSERT OR IGNORE INTO notification (member_id, type, reference, message, created_at)
    VALUES (?, ?, ?, ?, ?)`).run(memberId, type, reference, message, clock.iso());
}
const list = (memberId) => db.prepare('SELECT * FROM notification WHERE member_id = ? ORDER BY id DESC LIMIT 30').all(memberId);
const markRead = (memberId) => { db.prepare('UPDATE notification SET read_at = ? WHERE member_id = ? AND read_at IS NULL').run(clock.iso(), memberId); };

module.exports = { send, list, markRead };
