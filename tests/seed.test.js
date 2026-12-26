const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DEMO_DATA = 'true';
const { db } = require('./helpers');
const { seed } = require('../src/config/seed');

test('sample data loads once and includes a fine, an overdue loan and a reservation', () => {
  seed(); seed();
  const count = (sql) => db.prepare(sql).pluck().get();
  assert.equal(count('SELECT COUNT(*) FROM book'), 14);
  assert.equal(count('SELECT amount FROM fine'), 2000);
  assert.equal(count("SELECT COUNT(*) FROM loan WHERE returned_at IS NULL AND due_date < date('now')"), 1);
  assert.equal(count("SELECT COUNT(*) FROM reservation WHERE status = 'WAITING'"), 1);
});
