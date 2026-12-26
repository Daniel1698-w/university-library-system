const db = require('../config/database');
module.exports = {
  findByEmail(email) { return db.prepare('SELECT * FROM users WHERE email = ?').get(email); },
  findById(id) { return db.prepare('SELECT id,full_name,email,role,student_number,created_at FROM users WHERE id = ?').get(id); },
  create(data) {
    const result = db.prepare(`INSERT INTO users(full_name,email,password_hash,role,student_number)
      VALUES(@full_name,@email,@password_hash,@role,@student_number)`).run(data);
    return this.findById(result.lastInsertRowid);
  },
  list() { return db.prepare("SELECT id,full_name,email,role,student_number,created_at FROM users ORDER BY full_name").all(); }
};
