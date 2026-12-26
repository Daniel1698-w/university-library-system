const { Store } = require('express-session');
const db = require('../config/database');

const LIFETIME = 2 * 3600000;

// Keeps sessions in the application database, so a restart does not sign everyone out.
class SqliteStore extends Store {
  get(sid, done) {
    const row = db.prepare('SELECT data FROM session WHERE sid = ? AND expires_at > ?').get(sid, Date.now());
    done(null, row ? JSON.parse(row.data) : null);
  }
  set(sid, data, done = () => {}) {
    db.prepare(`INSERT INTO session (sid, data, expires_at) VALUES (?, ?, ?)
      ON CONFLICT (sid) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at`)
      .run(sid, JSON.stringify(data), Date.now() + LIFETIME);
    done(null);
  }
  touch(sid, data, done) { this.set(sid, data, done); }
  destroy(sid, done = () => {}) {
    db.prepare('DELETE FROM session WHERE sid = ? OR expires_at <= ?').run(sid, Date.now());
    done(null);
  }
}
module.exports = { SqliteStore, LIFETIME };
