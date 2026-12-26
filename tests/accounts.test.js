const test = require('node:test');
const assert = require('node:assert/strict');
const { db, start, staff } = require('./helpers');

let app; let admin; let librarian;
test.before(async () => {
  staff('admin', 'ADMIN'); staff('desk', 'LIBRARIAN');
  app = await start();
  admin = await app.signIn('admin'); librarian = await app.signIn('desk');
});
test.after(() => app.close());

test('wrong password is refused and repeated failures are locked', async () => {
  const call = app.client();
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/auth/login', { username: 'nobody', password: 'x' })).status, 401);
  assert.equal((await call('POST', '/auth/login', { username: 'nobody', password: 'x' })).status, 429);
});
test('passwords are stored hashed', () => {
  assert.match(db.prepare("SELECT password_hash FROM user_account WHERE username = 'admin'").get().password_hash, /^\$2/);
});
test('only administrators reach accounts, rules and the audit log', async () => {
  for (const url of ['/accounts', '/audit']) {
    assert.equal((await app.client()('GET', url)).status, 401);
    assert.equal((await librarian('GET', url)).status, 403);
    assert.equal((await admin('GET', url)).status, 200);
  }
  assert.equal((await librarian('PUT', '/policy', {})).status, 403);
});
test('a deactivated account loses access immediately', async () => {
  const { body } = await admin('POST', '/accounts', { username: 'temp', password: 'Password1', role: 'LIBRARIAN' });
  const temp = await app.signIn('temp');
  assert.equal((await temp('GET', '/policy')).status, 200);
  assert.equal((await admin('PUT', `/accounts/${body.id}/active`, { active: false })).status, 200);
  assert.equal((await temp('GET', '/policy')).status, 401);
});
test('administrators cannot lock themselves out', async () => {
  const { body } = await admin('GET', '/auth/me');
  assert.equal((await admin('PUT', `/accounts/${body.user.id}/active`, { active: false })).status, 400);
});
test('rule changes are validated and audited', async () => {
  const rules = { maxLoans: 5, loanDays: 14, maxRenewals: 1, renewalDays: 7, dailyRate: '7.50', maxFine: '500', holdHours: 48, unpaidThreshold: '20' };
  assert.equal((await admin('PUT', '/policy', { ...rules, loanDays: 0 })).status, 400);
  assert.equal((await admin('PUT', '/policy', rules)).body.policy.daily_rate, 750);
  assert.match((await admin('GET', '/audit?search=UPDATE_POLICY')).body.entries[0].details, /daily_rate: 500 to 750/);
});
test('users can change their own password', async () => {
  assert.equal((await librarian('POST', '/auth/password', { current: 'wrong', next: 'Password2' })).status, 400);
  assert.equal((await librarian('POST', '/auth/password', { current: 'Password1', next: 'Password2' })).status, 200);
  await app.signIn('desk', 'Password2');
});
test('non-JSON changes are refused, which blocks forged form posts', async () => {
  assert.equal((await admin('POST', '/auth/logout', undefined, { 'Content-Type': 'text/plain' })).status, 415);
});
