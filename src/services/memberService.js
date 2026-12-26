const db = require('../config/database');
const clock = require('../lib/clock');
const audit = require('./auditService');
const accounts = require('./accountService');
const { invalid, notFound, conflict } = require('../lib/errors');
const { text, email, date } = require('../lib/validate');

const BALANCE = `COALESCE((SELECT SUM(f.amount
    + COALESCE((SELECT SUM(amount) FROM fine_adjustment WHERE fine_id = f.id), 0)
    - COALESCE((SELECT SUM(amount) FROM fine_payment WHERE fine_id = f.id), 0))
  FROM fine f JOIN loan l ON l.id = f.loan_id WHERE l.member_id = m.id), 0)`;
const SELECT = `SELECT m.*, ${BALANCE} AS balance,
  (SELECT COUNT(*) FROM loan l WHERE l.member_id = m.id AND l.returned_at IS NULL) AS open_loans FROM member m`;

const list = (search = '') => db.prepare(`${SELECT} WHERE m.full_name LIKE @term OR m.university_id LIKE @term OR m.email LIKE @term
  ORDER BY m.full_name LIMIT 200`).all({ term: `%${search.trim()}%` });
function get(id) {
  const member = db.prepare(`${SELECT} WHERE m.id = ?`).get(id);
  if (!member) throw notFound('Member not found.');
  return member;
}
function findByUniversityId(universityId) {
  const member = db.prepare(`${SELECT} WHERE m.university_id = ?`).get(text(universityId, 'Member ID'));
  if (!member) throw notFound('No member has that ID.');
  return member;
}
function read(input) {
  const status = input.status || 'ACTIVE';
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) throw invalid('Choose Active or Suspended.');
  return {
    university_id: text(input.universityId, 'University ID', { max: 40 }),
    full_name: text(input.fullName, 'Full name', { max: 120 }),
    email: email(input.email),
    status,
    expiry_date: date(input.expiryDate, 'Membership end date')
  };
}
function checkUnique(member, exceptId = 0, userId = 0) {
  if (db.prepare('SELECT 1 FROM member WHERE university_id = ? AND id <> ?').get(member.university_id, exceptId)
    || db.prepare('SELECT 1 FROM user_account WHERE username = ? AND id <> ?').get(member.university_id, userId)) {
    throw conflict('That university ID is already registered.');
  }
  if (db.prepare('SELECT 1 FROM member WHERE email = ? AND id <> ?').get(member.email, exceptId)) throw conflict('That email is already registered.');
}
// The member signs in with their university ID.
function register(input, userId) {
  const member = read(input);
  checkUnique(member);
  return db.transaction(() => {
    const account = accounts.insert(member.university_id, input.password, 'STUDENT');
    const id = db.prepare(`INSERT INTO member (user_id, university_id, full_name, email, status, expiry_date)
      VALUES (@account, @university_id, @full_name, @email, @status, @expiry_date)`).run({ ...member, account }).lastInsertRowid;
    audit.record(userId, 'REGISTER_MEMBER', 'member', id, `${member.full_name} (${member.university_id})`);
    return get(id);
  })();
}
function update(id, input, userId) {
  const current = get(id);
  const member = read(input);
  checkUnique(member, id, current.user_id);
  return db.transaction(() => {
    db.prepare(`UPDATE member SET university_id = @university_id, full_name = @full_name, email = @email,
      status = @status, expiry_date = @expiry_date WHERE id = @id`).run({ ...member, id });
    db.prepare('UPDATE user_account SET username = ? WHERE id = ?').run(member.university_id, current.user_id);
    audit.record(userId, 'UPDATE_MEMBER', 'member', id, `${member.full_name}, ${member.status}, until ${member.expiry_date}`);
    return get(id);
  })();
}
// Returns the reason a member cannot use lending services, or null.
function blockedReason(member) {
  if (member.status !== 'ACTIVE') return 'This membership is suspended.';
  if (member.expiry_date < clock.today()) return `This membership ended on ${clock.longDate(member.expiry_date)}.`;
  return null;
}
module.exports = { list, get, findByUniversityId, register, update, blockedReason };
