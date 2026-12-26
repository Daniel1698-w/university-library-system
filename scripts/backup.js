// Copies the live database safely while the system is running, and keeps the newest 14 copies.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const source = path.resolve(process.env.DATABASE_FILE || './data/library.db');
const folder = path.resolve(process.env.BACKUP_DIR || './data/backups');
const target = path.join(folder, `library-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);

async function main() {
  fs.mkdirSync(folder, { recursive: true });
  const db = new Database(source, { fileMustExist: true, readonly: true });
  await db.backup(target);
  db.close();
  const copy = new Database(target, { readonly: true });
  const check = copy.pragma('integrity_check', { simple: true });
  copy.close();
  if (check !== 'ok') throw new Error(`The backup failed its integrity check: ${check}`);
  const old = fs.readdirSync(folder).filter((name) => /^library-.*\.db$/.test(name)).sort().slice(0, -14);
  old.forEach((name) => fs.rmSync(path.join(folder, name)));
  console.log(`Backup saved to ${target}`);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
