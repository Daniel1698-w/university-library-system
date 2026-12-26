const db = require('../config/database');
module.exports = {
  list(search = '') {
    const term = `%${search}%`;
    return db.prepare(`SELECT * FROM books WHERE title LIKE ? OR author LIKE ? OR isbn LIKE ? OR category LIKE ? ORDER BY title`).all(term,term,term,term);
  },
  find(id) { return db.prepare('SELECT * FROM books WHERE id=?').get(id); },
  create(book) {
    const result = db.prepare(`INSERT INTO books(isbn,title,author,category,publisher,publication_year,total_copies,available_copies)
      VALUES(@isbn,@title,@author,@category,@publisher,@publication_year,@total_copies,@total_copies)`).run(book);
    return this.find(result.lastInsertRowid);
  },
  update(id, book) {
    db.prepare(`UPDATE books SET isbn=@isbn,title=@title,author=@author,category=@category,publisher=@publisher,
      publication_year=@publication_year,total_copies=@total_copies,
      available_copies=available_copies + (@total_copies-total_copies) WHERE id=@id`).run({...book,id});
    return this.find(id);
  },
  delete(id) { return db.prepare('DELETE FROM books WHERE id=?').run(id); }
};
