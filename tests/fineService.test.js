const test = require('node:test');
const assert = require('node:assert/strict');
const {overdueDays} = require('../src/services/fineService');
test('no overdue days when returned on the due date',()=>assert.equal(overdueDays('2026-01-10',new Date('2026-01-10T00:00:00')),0));
test('counts days after due date',()=>assert.equal(overdueDays('2026-01-10',new Date('2026-01-13T00:00:00')),3));
test('does not return negative overdue days',()=>assert.equal(overdueDays('2026-01-10',new Date('2026-01-08T00:00:00')),0));
