const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const file = process.env.DATABASE_FILE || './data/library.db';
if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });

const db = new Database(file === ':memory:' ? file : path.resolve(file));
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

module.exports = db;
