const { invalid } = require('./errors');

function text(value, label, { max = 200, optional = false } = {}) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!result) {
    if (optional) return null;
    throw invalid(`${label} is required.`);
  }
  if (result.length > max) throw invalid(`${label} must be ${max} characters or fewer.`);
  return result;
}
function integer(value, label, min, max) {
  const result = Number(value);
  if (value === '' || value === null || !Number.isInteger(result) || result < min || result > max) {
    throw invalid(`${label} must be a whole number from ${min} to ${max}.`);
  }
  return result;
}
// Converts an ETB amount such as "12.50" to whole santim without floating-point errors.
function money(value, label, { min = 0, signed = false } = {}) {
  const match = /^(-?)(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
  if (!match || (match[1] && !signed)) throw invalid(`${label} must be an amount such as 12.50.`);
  const amount = (Number(match[2]) * 100 + Number((match[3] || '').padEnd(2, '0'))) * (match[1] ? -1 : 1);
  if (!signed && amount < min) throw invalid(`${label} must be at least ${(min / 100).toFixed(2)} ETB.`);
  return amount;
}
function date(value, label) {
  const result = text(value, label);
  const parsed = new Date(`${result}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result) {
    throw invalid(`${label} must be a valid date.`);
  }
  return result;
}
function email(value) {
  const result = text(value, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw invalid('Enter a valid email address.');
  return result;
}
function password(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 72) throw invalid('Password must have 8 to 72 characters.');
  return value;
}
const birr = (santim) => `${(santim / 100).toFixed(2)} ETB`;

module.exports = { text, integer, money, date, email, password, birr };
