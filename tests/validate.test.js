const test = require('node:test');
const assert = require('node:assert/strict');
const { money, date, integer, text } = require('../src/lib/validate');
const clock = require('../src/lib/clock');

test('money converts ETB to exact santim', () => {
  assert.equal(money('12.5', 'Amount'), 1250);
  assert.equal(money(0.29, 'Amount'), 29);
  assert.equal(money('-3', 'Amount', { signed: true }), -300);
});
test('money rejects bad amounts', () => {
  for (const value of ['', 'abc', '1.234', '-1', null, 'Infinity']) assert.throws(() => money(value, 'Amount'), /Amount/);
});
test('dates must exist', () => {
  assert.equal(date('2028-02-29', 'Date'), '2028-02-29');
  assert.throws(() => date('2027-02-29', 'Date'));
});
test('text of only spaces is rejected', () => assert.throws(() => text('   ', 'Title'), /Title is required/));
test('integer enforces its range', () => {
  assert.throws(() => integer('abc', 'Copies', 1, 5));
  assert.throws(() => integer(6, 'Copies', 1, 5));
});
test('day arithmetic crosses months and leap days', () => {
  assert.equal(clock.addDays('2028-02-28', 2), '2028-03-01');
  assert.equal(clock.daysBetween('2026-12-30', '2027-01-02'), 3);
});
test('today uses the library time zone', () => {
  assert.equal(clock.localDate(new Date('2026-12-26T22:30:00Z')), '2026-12-27');
});
