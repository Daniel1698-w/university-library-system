const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const Database = require('better-sqlite3');

test('a backup can be opened and holds the same records', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'library-'));
  const env = { ...process.env, DATABASE_FILE: path.join(folder, 'live.db'), BACKUP_DIR: path.join(folder, 'backups'), DEMO_DATA: 'true' };
  const root = path.join(__dirname, '..');
  execFileSync(process.execPath, ['-e', "require('./src/config/seed').seed()"], { cwd: root, env });
  execFileSync(process.execPath, ['scripts/backup.js'], { cwd: root, env });
  const [name] = fs.readdirSync(env.BACKUP_DIR);
  const copy = new Database(path.join(env.BACKUP_DIR, name), { readonly: true });
  assert.equal(copy.prepare('SELECT COUNT(*) FROM book').pluck().get(), 24);
  copy.close();
  fs.rmSync(folder, { recursive: true, force: true });
});
