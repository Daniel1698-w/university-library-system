const db = require('../config/database');
const clock = require('../lib/clock');
const audit = require('./auditService');
const policy = require('./policyService');
const catalogue = require('./catalogueService');
const members = require('./memberService');
const notifications = require('./notificationService');
const { invalid, notFound, conflict } = require('../lib/errors');

const POSITION = `(SELECT COUNT(*) FROM reservation q WHERE q.book_id = r.book_id AND q.status = 'WAITING' AND q.id <= r.id)`;
const SELECT = `SELECT r.*, b.title, m.full_name, m.university_id, c.barcode,
    CASE WHEN r.status = 'WAITING' THEN ${POSITION} END AS queue_position
  FROM reservation r JOIN book b ON b.id = r.book_id JOIN member m ON m.id = r.member_id
  LEFT JOIN book_copy c ON c.id = r.copy_id`;

const forMember = (memberId) => db.prepare(`${SELECT} WHERE r.member_id = ? ORDER BY r.id DESC LIMIT 50`).all(memberId);
const list = (search = '') => db.prepare(`${SELECT} WHERE r.status IN ('WAITING','READY')
  AND (b.title LIKE @term OR m.full_name LIKE @term OR m.university_id LIKE @term) ORDER BY r.status, r.id LIMIT 200`).all({ term: `%${search}%` });

// Gives a free copy to whoever has waited longest, or puts it back on the shelf.
// Members whose membership is no longer valid are passed over but keep their place.
function assignNextHold(copyId) {
  const copy = db.prepare('SELECT c.id, c.book_id, b.title FROM book_copy c JOIN book b ON b.id = c.book_id WHERE c.id = ?').get(copyId);
  const next = db.prepare(`SELECT r.id, r.member_id, m.full_name FROM reservation r JOIN member m ON m.id = r.member_id
    WHERE r.book_id = ? AND r.status = 'WAITING' AND m.status = 'ACTIVE' AND m.expiry_date >= ? ORDER BY r.id LIMIT 1`).get(copy.book_id, clock.today());
  if (!next) {
    db.prepare("UPDATE book_copy SET status = 'AVAILABLE' WHERE id = ?").run(copyId);
    return null;
  }
  const expires = clock.addHours(policy.get().hold_hours);
  db.prepare("UPDATE reservation SET status = 'READY', copy_id = ?, hold_expires_at = ? WHERE id = ?").run(copyId, expires, next.id);
  db.prepare("UPDATE book_copy SET status = 'ON_HOLD' WHERE id = ?").run(copyId);
  notifications.send(next.member_id, 'READY', `reservation:${next.id}`, `"${copy.title}" is ready to collect. We will hold it until ${clock.longDate(clock.localDate(new Date(expires)))}.`);
  return { member: next.full_name, expires };
}
function reserve(memberId, bookId, userId) {
  return db.transaction(() => {
    const member = members.get(memberId);
    const blocked = members.blockedReason(member);
    if (blocked) throw conflict(blocked);
    const book = catalogue.get(bookId);
    if (book.available_copies > 0) throw conflict('A copy is available now. Ask at the library desk to borrow it.');
    if (!db.prepare("SELECT 1 FROM book_copy WHERE book_id = ? AND status <> 'UNAVAILABLE'").get(bookId)) throw conflict('This book has no copies that can be lent.');
    if (db.prepare("SELECT 1 FROM reservation WHERE member_id = ? AND book_id = ? AND status IN ('WAITING','READY')").get(memberId, bookId)) throw conflict('You already have a reservation for this book.');
    if (db.prepare('SELECT 1 FROM loan l JOIN book_copy c ON c.id = l.copy_id WHERE l.member_id = ? AND c.book_id = ? AND l.returned_at IS NULL').get(memberId, bookId)) throw conflict('You already have this book on loan.');
    const id = db.prepare('INSERT INTO reservation (book_id, member_id, requested_at) VALUES (?, ?, ?)').run(bookId, memberId, clock.iso()).lastInsertRowid;
    audit.record(userId, 'RESERVE', 'reservation', id, book.title);
    return db.prepare(`${SELECT} WHERE r.id = ?`).get(id);
  })();
}
function close(reservation, status) {
  db.prepare('UPDATE reservation SET status = ? WHERE id = ?').run(status, reservation.id);
  if (reservation.status === 'READY') assignNextHold(reservation.copy_id);
}
// memberId is given when a student cancels, so they can only cancel their own.
function cancel(id, userId, memberId = null) {
  db.transaction(() => {
    const reservation = db.prepare('SELECT * FROM reservation WHERE id = ?').get(id);
    if (!reservation || (memberId !== null && reservation.member_id !== memberId)) throw notFound('Reservation not found.');
    if (!['WAITING', 'READY'].includes(reservation.status)) throw invalid('This reservation is already closed.');
    close(reservation, 'CANCELLED');
    audit.record(userId, 'CANCEL_RESERVATION', 'reservation', id);
  })();
}
function expireHolds() {
  db.transaction(() => {
    const expired = db.prepare("SELECT r.*, b.title FROM reservation r JOIN book b ON b.id = r.book_id WHERE r.status = 'READY' AND r.hold_expires_at <= ?").all(clock.iso());
    for (const reservation of expired) {
      close(reservation, 'EXPIRED');
      notifications.send(reservation.member_id, 'EXPIRED', `reservation:${reservation.id}`, `Your hold on "${reservation.title}" has ended because it was not collected.`);
      audit.record(null, 'EXPIRE_HOLD', 'reservation', reservation.id, reservation.title);
    }
  })();
}
module.exports = { list, forMember, reserve, cancel, expireHolds, assignNextHold };
