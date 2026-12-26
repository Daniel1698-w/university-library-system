const db = require('../config/database');
const audit = require('./auditService');
const { invalid, notFound, conflict } = require('../lib/errors');
const { text, integer, money } = require('../lib/validate');

const PAGE_SIZE = 12;
const COUNTS = `(SELECT COUNT(*) FROM book_copy c WHERE c.book_id = b.id) AS total_copies,
  (SELECT COUNT(*) FROM book_copy c WHERE c.book_id = b.id AND c.status = 'AVAILABLE') AS available_copies,
  (SELECT COUNT(*) FROM reservation r WHERE r.book_id = b.id AND r.status = 'WAITING') AS waiting`;

function search({ search: query = '', category = '', page = 1 } = {}) {
  // Escape LIKE wildcards so a search for "100%" means exactly that.
  const term = `%${query.trim().replace(/[\\%_]/g, '\\$&')}%`;
  const where = `WHERE b.is_active = 1 AND (@category = '' OR b.category = @category)
    AND (b.title LIKE @term ESCAPE '\\' OR b.author LIKE @term ESCAPE '\\' OR b.category LIKE @term ESCAPE '\\' OR b.isbn LIKE @term ESCAPE '\\')`;
  const values = { category, term };
  return {
    total: db.prepare(`SELECT COUNT(*) AS n FROM book b ${where}`).get(values).n,
    pageSize: PAGE_SIZE,
    categories: db.prepare('SELECT DISTINCT category FROM book WHERE is_active = 1 ORDER BY category').pluck().all(),
    books: db.prepare(`SELECT b.*, ${COUNTS} FROM book b ${where} ORDER BY b.title LIMIT ${PAGE_SIZE} OFFSET @offset`)
      .all({ ...values, offset: (page - 1) * PAGE_SIZE })
  };
}
function get(id) {
  const book = db.prepare(`SELECT b.*, ${COUNTS} FROM book b WHERE b.id = ? AND b.is_active = 1`).get(id);
  if (!book) throw notFound('Book not found.');
  return book;
}
const copies = (bookId) => db.prepare('SELECT id, barcode, status FROM book_copy WHERE book_id = ? ORDER BY id').all(bookId);

function read(input) {
  const isbn = text(input.isbn, 'ISBN', { max: 20, optional: true });
  if (isbn && !/^(\d{9}[\dXx]|\d{13})$/.test(isbn.replace(/[- ]/g, ''))) throw invalid('ISBN must have 10 or 13 digits.');
  const value = String(input.replacementValue ?? '').trim();
  return {
    isbn: isbn && isbn.replace(/[- ]/g, '').toUpperCase(),
    title: text(input.title, 'Title'),
    author: text(input.author, 'Author'),
    category: text(input.category, 'Category', { max: 60, optional: true }) || 'General',
    replacement_value: value ? money(value, 'Replacement value', { min: 1 }) : null
  };
}
function checkIsbn(isbn, exceptId = 0) {
  if (isbn && db.prepare('SELECT 1 FROM book WHERE isbn = ? AND id <> ?').get(isbn, exceptId)) throw conflict('Another book already has that ISBN.');
}
function insertCopies(bookId, count) {
  const first = db.prepare('SELECT COUNT(*) AS n FROM book_copy WHERE book_id = ?').get(bookId).n + 1;
  const insert = db.prepare('INSERT INTO book_copy (book_id, barcode) VALUES (?, ?)');
  return Array.from({ length: count }, (_, i) => insert.run(bookId, `BK-${String(bookId).padStart(4, '0')}-${String(first + i).padStart(2, '0')}`).lastInsertRowid);
}
function create(input, userId) {
  const book = read(input);
  const count = integer(input.copies ?? 1, 'Copies', 1, 100);
  checkIsbn(book.isbn);
  return db.transaction(() => {
    const id = db.prepare(`INSERT INTO book (isbn, title, author, category, replacement_value)
      VALUES (@isbn, @title, @author, @category, @replacement_value)`).run(book).lastInsertRowid;
    insertCopies(id, count);
    audit.record(userId, 'CREATE_BOOK', 'book', id, `${book.title} (${count} copies)`);
    return get(id);
  })();
}
function update(id, input, userId) {
  get(id);
  const book = read(input);
  checkIsbn(book.isbn, id);
  return db.transaction(() => {
    db.prepare(`UPDATE book SET isbn = @isbn, title = @title, author = @author, category = @category,
      replacement_value = @replacement_value WHERE id = @id`).run({ ...book, id });
    audit.record(userId, 'UPDATE_BOOK', 'book', id, book.title);
    return get(id);
  })();
}
// Books with history are hidden rather than deleted, so old loans and fines stay readable.
function remove(id, userId) {
  const book = get(id);
  const busy = db.prepare("SELECT 1 FROM book_copy WHERE book_id = ? AND status IN ('BORROWED','ON_HOLD')").get(id)
    || db.prepare("SELECT 1 FROM reservation WHERE book_id = ? AND status IN ('WAITING','READY')").get(id);
  if (busy) throw conflict('This book has copies on loan or active reservations.');
  db.transaction(() => {
    db.prepare('UPDATE book SET is_active = 0, isbn = NULL WHERE id = ?').run(id);
    db.prepare("UPDATE book_copy SET status = 'UNAVAILABLE' WHERE book_id = ?").run(id);
    audit.record(userId, 'REMOVE_BOOK', 'book', id, `${book.title}, ISBN ${book.isbn || 'none'}`);
  })();
}
module.exports = { search, get, copies, create, update, remove, insertCopies };
