// All "today" decisions use the library's own time zone, not the server's.
const TIME_ZONE = process.env.LIBRARY_TIMEZONE || 'Africa/Addis_Ababa';
const DAY = 86400000;
let offset = 0;

const now = () => new Date(Date.now() + offset);
const iso = (date = now()) => date.toISOString();
const localDate = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date);
const today = () => localDate(now());
const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

// For messages people read, such as "28 December 2026".
const longDate = (day) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

module.exports = {
  longDate,
  now, iso, today, localDate, addDays, daysBetween,
  addHours: (hours) => iso(new Date(now().getTime() + hours * 3600000)),
  // Used by tests and sample data to move time.
  setOffsetDays: (days) => { offset = days * DAY; }
};
