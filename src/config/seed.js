const db = require('./database');
const clock = require('../lib/clock');
const accounts = require('../services/accountService');
const catalogue = require('../services/catalogueService');
const members = require('../services/memberService');
const lending = require('../services/lendingService');
const reservations = require('../services/reservationService');
const fines = require('../services/fineService');

const BOOKS = [
  ['Clean Code', 'Robert C. Martin', 'Software Engineering', '9780132350884', 1200, 3], ['Software Engineering', 'Ian Sommerville', 'Software Engineering', '9780133943030', 1500, 2],
  ['Design Patterns', 'Erich Gamma et al.', 'Software Engineering', '9780201633610', 1300, 1], ['The Pragmatic Programmer', 'David Thomas and Andrew Hunt', 'Software Engineering', '9780135957059', 1100, 2],
  ['Introduction to Algorithms', 'Thomas H. Cormen et al.', 'Algorithms', '9780262033848', 1800, 2], ['The C Programming Language', 'Brian W. Kernighan and Dennis M. Ritchie', 'Programming', '9780131103627', 900, 3],
  ['Effective Java', 'Joshua Bloch', 'Programming', '9780134685991', 1200, 2], ['Computer Networks', 'Andrew S. Tanenbaum and David J. Wetherall', 'Networking', '9780132126953', 1400, 2],
  ['Database System Concepts', 'Abraham Silberschatz et al.', 'Databases', '9780073523323', 1600, 2], ['Operating System Concepts', 'Abraham Silberschatz et al.', 'Operating Systems', '9781118063330', 1500, 2],
  ['Artificial Intelligence: A Modern Approach', 'Stuart Russell and Peter Norvig', 'Artificial Intelligence', '9780136042594', 1900, 1], ['Discrete Mathematics and Its Applications', 'Kenneth H. Rosen', 'Mathematics', '9780073383095', 1500, 2],
  ['Calculus: Early Transcendentals', 'James Stewart', 'Mathematics', '9781285741550', 1700, 2], ['Things Fall Apart', 'Chinua Achebe', 'Literature', '9780385474542', 500, 2],
  ['Refactoring', 'Martin Fowler', 'Software Engineering', '9780134757599', 1400, 2], ['Compilers: Principles, Techniques, and Tools', 'Alfred V. Aho et al.', 'Programming', '9780321486813', 1700, 1],
  ['Structure and Interpretation of Computer Programs', 'Harold Abelson and Gerald Jay Sussman', 'Programming', '9780262510875', 1300, 2], ['Computer Organization and Design', 'David A. Patterson and John L. Hennessy', 'Computer Architecture', '9780124077263', 1600, 2],
  ['Code Complete', 'Steve McConnell', 'Software Engineering', '9780735619678', 1200, 2], ['Linear Algebra and Its Applications', 'David C. Lay', 'Mathematics', '9780321982384', 1500, 2],
  ['University Physics', 'Hugh D. Young and Roger A. Freedman', 'Physics', '9780321973610', 1900, 2], ['Learning Python', 'Mark Lutz', 'Programming', '9781449355739', 1300, 2],
  ['Fikir Eske Mekabir', 'Haddis Alemayehu', 'Literature', undefined, 600, 1], ['Oromay', 'Baalu Girma', 'Literature', undefined, 500, 2]
];
function demoData() {
  const librarian = accounts.insert('librarian', 'Librarian123!', 'LIBRARIAN');
  const books = BOOKS.map(([title, author, category, isbn, value, copies]) => catalogue.create({ title, author, category, isbn, replacementValue: value, copies }, librarian));
  const student = (number, fullName) => members.register({ universityId: `STU-00${number}`, fullName, email: `student${number}@library.test`, expiryDate: clock.addDays(clock.today(), 365), password: 'Student123!' }, librarian);
  const people = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'].map((name, i) => student(i + 1, `Demo Student ${name}`));
  const [one, two, three, four, five, six, seven, eight] = people;
  const barcode = (book, copy = 0) => catalogue.copies(books[book].id)[copy].barcode;
  const lend = (person, book, copy) => lending.checkOut({ universityId: person.university_id, barcode: barcode(book, copy) }, librarian);
  const giveBack = (book) => lending.returnCopy({ barcode: barcode(book) }, librarian);
  const reserve = (person, book) => reservations.reserve(person.id, books[book].id, person.user_id);
  const on = (day, action) => { clock.setOffsetDays(day); action(); };

  // Past activity in date order. Each student shows a different situation; the README lists them.
  let renewable;
  on(-60, () => lend(eight, 14));
  on(-58, () => lend(four, 13));
  on(-45, () => giveBack(13));
  on(-44, () => fines.pay(giveBack(14).fine.id, { amount: '10' }, librarian));
  on(-40, () => lend(one, 5));
  on(-35, () => lend(eight, 16));
  on(-32, () => lend(five, 17));
  on(-22, () => giveBack(5));
  on(-20, () => lending.setCopyAvailable(catalogue.copies(books[12].id)[1].id, false, librarian));
  on(-18, () => lend(two, 2));
  on(-15, () => fines.adjust(giveBack(16).fine.id, { amount: '-30', reason: 'Student was ill' }, librarian));
  on(-13, () => lend(one, 10));
  on(-12, () => { renewable = lend(eight, 18); });
  on(-11, () => lend(seven, 22));
  on(-10, () => lend(six, 15));
  on(-9, () => fines.pay(giveBack(17).fine.id, { amount: '10' }, librarian));
  on(-5, () => lending.renew(renewable.id, eight.id, eight.user_id));
  on(-4, () => { lend(six, 0, 1); lend(six, 3); lend(six, 7); lend(six, 8); });
  on(-3, () => reserve(four, 22));
  on(-2, () => { reserve(three, 2); reserve(eight, 15); });
  on(0, () => {
    giveBack(22);
    members.update(seven.id, { universityId: seven.university_id, fullName: seven.full_name, email: seven.email, expiryDate: seven.expiry_date, status: 'SUSPENDED' }, librarian);
  });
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
