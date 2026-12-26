const db = require('./database');
const clock = require('../lib/clock');
const accounts = require('../services/accountService');
const catalogue = require('../services/catalogueService');
const members = require('../services/memberService');
const lending = require('../services/lendingService');
const reservations = require('../services/reservationService');

const BOOKS = [
  ['Clean Code', 'Robert C. Martin', 'Software Engineering', '9780132350884', 1200, 3], ['Software Engineering', 'Ian Sommerville', 'Software Engineering', '9780133943030', 1500, 2],
  ['Design Patterns', 'Erich Gamma et al.', 'Software Engineering', '9780201633610', 1300, 1], ['The Pragmatic Programmer', 'David Thomas and Andrew Hunt', 'Software Engineering', '9780135957059', 1100, 2],
  ['Introduction to Algorithms', 'Thomas H. Cormen et al.', 'Algorithms', '9780262033848', 1800, 2], ['The C Programming Language', 'Brian W. Kernighan and Dennis M. Ritchie', 'Programming', '9780131103627', 900, 3],
  ['Effective Java', 'Joshua Bloch', 'Programming', '9780134685991', 1200, 2], ['Computer Networks', 'Andrew S. Tanenbaum and David J. Wetherall', 'Networking', '9780132126953', 1400, 2],
  ['Database System Concepts', 'Abraham Silberschatz et al.', 'Databases', '9780073523323', 1600, 2], ['Operating System Concepts', 'Abraham Silberschatz et al.', 'Operating Systems', '9781118063330', 1500, 2],
  ['Artificial Intelligence: A Modern Approach', 'Stuart Russell and Peter Norvig', 'Artificial Intelligence', '9780136042594', 1900, 1], ['Discrete Mathematics and Its Applications', 'Kenneth H. Rosen', 'Mathematics', '9780073383095', 1500, 2],
  ['Calculus: Early Transcendentals', 'James Stewart', 'Mathematics', '9781285741550', 1700, 2], ['Things Fall Apart', 'Chinua Achebe', 'Literature', '9780385474542', 500, 2]
];
function demoData() {
  const librarian = accounts.insert('librarian', 'Librarian123!', 'LIBRARIAN');
  const books = BOOKS.map(([title, author, category, isbn, value, copies]) => catalogue.create({ title, author, category, isbn, replacementValue: value, copies }, librarian));
  const student = (number, fullName) => members.register({ universityId: `STU-00${number}`, fullName, email: `student${number}@library.test`, expiryDate: clock.addDays(clock.today(), 365), password: 'Student123!' }, librarian);
  const people = ['Demo Student One', 'Demo Student Two', 'Demo Student Three'].map((name, i) => student(i + 1, name));
  const barcode = (book) => catalogue.copies(books[book].id)[0].barcode;
  const lend = (person, book) => lending.checkOut({ universityId: people[person].university_id, barcode: barcode(book) }, librarian);

  // Past activity, so fines, overdue books and reports have something to show.
  clock.setOffsetDays(-40); lend(0, 5);
  clock.setOffsetDays(-22); lending.returnCopy({ barcode: barcode(5) }, librarian);
  clock.setOffsetDays(-18); lend(1, 2);
  clock.setOffsetDays(-13); lend(0, 10);
  clock.setOffsetDays(-2); reservations.reserve(people[2].id, books[2].id, people[2].user_id);
  clock.setOffsetDays(0);
}
function seed() {
  if (db.prepare('SELECT 1 FROM user_account').get()) return;
  const demo = process.env.DEMO_DATA === 'true';
  if (!demo && !process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD for the first administrator, or DEMO_DATA=true for sample data.');
  db.transaction(() => {
    accounts.insert('admin', demo ? 'Admin123!' : process.env.ADMIN_PASSWORD, 'ADMIN');
    if (demo) demoData();
  })();
}
module.exports = { seed };
