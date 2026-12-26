const bcrypt = require('bcryptjs');
const db = require('../config/database');
const clock = require('../lib/clock');
const audit = require('./auditService');
const { AppError, invalid, notFound, conflict } = require('../lib/errors');
const { text, password: checkPassword } = require('../lib/validate');

const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60000;
const failures = new Map();
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const findActive = (id) => db.prepare(`SELECT u.id, u.username, u.role, m.id AS member_id, m.full_name
  FROM user_account u LEFT JOIN member m ON m.user_id = u.id WHERE u.id = ? AND u.is_active = 1`).get(id);

async function login(username, password, ip = '') {
  const name = String(username || '').trim().toLowerCase();
  const key = `${name}|${ip}`;
  const attempt = failures.get(key);
  if (attempt && attempt.until <= Date.now()) failures.delete(key);
  else if (attempt && attempt.count >= MAX_FAILURES) throw new AppError(429, 'Too many failed attempts. Try again in 15 minutes.');

  const user = db.prepare('SELECT * FROM user_account WHERE username = ?').get(name);
  // Always compare, so response time does not reveal whether the username exists.
  const matches = await bcrypt.compare(String(password || ''), user ? user.password_hash : DUMMY_HASH);
  if (!user || !matches || !user.is_active) {
    if (failures.size > 10000) failures.clear();
    failures.set(key, { count: (failures.get(key)?.count || 0) + 1, until: Date.now() + LOCK_MS });
    throw new AppError(401, 'The username or password is incorrect.');
  }
  failures.delete(key);
  return findActive(user.id);
}
function insert(username, password, role) {
  return db.prepare('INSERT INTO user_account (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .run(username, bcrypt.hashSync(checkPassword(password), 10), role, clock.iso()).lastInsertRowid;
}
function createStaff(input, userId) {
  const username = text(input.username, 'Username', { max: 50 });
  if (!['LIBRARIAN', 'ADMIN'].includes(input.role)) throw invalid('Choose Librarian or Administrator.');
  if (db.prepare('SELECT 1 FROM user_account WHERE username = ?').get(username)) throw conflict('That username is already used.');
  return db.transaction(() => {
    const id = insert(username, input.password, input.role);
    audit.record(userId, 'CREATE_ACCOUNT', 'user_account', id, `${username} (${input.role})`);
    return { id };
  })();
}
function setActive(id, active, userId) {
  if (id === userId) throw invalid('You cannot deactivate your own account.');
  const user = db.prepare('SELECT username FROM user_account WHERE id = ?').get(id);
  if (!user) throw notFound('Account not found.');
  db.transaction(() => {
    db.prepare('UPDATE user_account SET is_active = ? WHERE id = ?').run(active ? 1 : 0, id);
    audit.record(userId, active ? 'ACTIVATE_ACCOUNT' : 'DEACTIVATE_ACCOUNT', 'user_account', id, user.username);
  })();
}
function resetPassword(id, password, userId) {
  const user = db.prepare('SELECT username FROM user_account WHERE id = ?').get(id);
  if (!user) throw notFound('Account not found.');
  const hash = bcrypt.hashSync(checkPassword(password), 10);
  db.transaction(() => {
    db.prepare('UPDATE user_account SET password_hash = ? WHERE id = ?').run(hash, id);
    audit.record(userId, 'RESET_PASSWORD', 'user_account', id, user.username);
  })();
}
async function changeOwnPassword(id, current, next) {
  const user = db.prepare('SELECT password_hash FROM user_account WHERE id = ?').get(id);
  if (!(await bcrypt.compare(String(current || ''), user.password_hash))) throw invalid('Your current password is incorrect.');
  db.prepare('UPDATE user_account SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(checkPassword(next), 10), id);
  audit.record(id, 'CHANGE_PASSWORD', 'user_account', id);
}
const list = (search = '') => db.prepare(`SELECT u.id, u.username, u.role, u.is_active, u.created_at, m.full_name
  FROM user_account u LEFT JOIN member m ON m.user_id = u.id
  WHERE u.username LIKE ? OR m.full_name LIKE ? ORDER BY u.role, u.username LIMIT 200`).all(`%${search}%`, `%${search}%`);

module.exports = { login, findActive, insert, createStaff, setActive, resetPassword, changeOwnPassword, list };
