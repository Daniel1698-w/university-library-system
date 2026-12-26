const test = require('node:test');
const assert = require('node:assert/strict');
const { start, staff, memberInput } = require('./helpers');

let app; let librarian; let student;
test.before(async () => {
  staff('desk', 'LIBRARIAN');
  app = await start();
  librarian = await app.signIn('desk');
  await librarian('POST', '/members', memberInput(1));
  student = await app.signIn('UGR/1');
});
test.after(() => app.close());

test('a new book gets one barcode per copy', async () => {
  const { body } = await librarian('POST', '/books', { title: 'Clean Code', author: 'Robert C. Martin', category: 'Software', isbn: '978-0132350884', copies: 2 });
  assert.equal(body.book.available_copies, 2);
  assert.equal(body.book.isbn, '9780132350884');
  const detail = await librarian('GET', `/books/${body.book.id}`);
  assert.equal(new Set(detail.body.copies.map((copy) => copy.barcode)).size, 2);
  assert.equal((await student('GET', `/books/${body.book.id}`)).body.copies, undefined);
});
test('incomplete or duplicate books are refused', async () => {
  assert.equal((await librarian('POST', '/books', { title: '  ', author: 'A' })).status, 400);
  assert.equal((await librarian('POST', '/books', { title: 'T', author: 'A', copies: 'abc' })).status, 400);
  assert.equal((await librarian('POST', '/books', { title: 'T', author: 'A', isbn: '9780132350884' })).status, 409);
});
test('search matches title, author and category, and treats % literally', async () => {
  for (const query of ['clean', 'martin', 'software']) assert.equal((await student('GET', `/books?search=${query}`)).body.total, 1);
  assert.equal((await student('GET', '/books?search=%25')).body.total, 0);
  assert.equal((await student('GET', '/books?search=nothing')).body.books.length, 0);
});
test('books can be edited and removed', async () => {
  const { id } = (await librarian('POST', '/books', { title: 'Old', author: 'A' })).body.book;
  assert.equal((await librarian('PUT', `/books/${id}`, { title: 'New', author: 'A' })).body.book.title, 'New');
  assert.equal((await librarian('DELETE', `/books/${id}`)).status, 200);
  assert.equal((await librarian('GET', `/books/${id}`)).status, 404);
});
test('students cannot manage books or members', async () => {
  assert.equal((await student('POST', '/books', { title: 'T', author: 'A' })).status, 403);
  assert.equal((await student('GET', '/members')).status, 403);
});
test('members can be registered, found and edited', async () => {
  const { member } = (await librarian('POST', '/members', memberInput(2))).body;
  assert.equal((await librarian('GET', '/members?search=UGR/2')).body.members.length, 1);
  assert.equal((await librarian('PUT', `/members/${member.id}`, memberInput(22, { status: 'SUSPENDED' }))).body.member.status, 'SUSPENDED');
  await app.signIn('UGR/22');
});
test('invalid or duplicate members are refused', async () => {
  assert.equal((await librarian('POST', '/members', memberInput(1))).status, 409);
  assert.equal((await librarian('POST', '/members', memberInput(3, { email: 'bad' }))).status, 400);
  assert.equal((await librarian('POST', '/members', memberInput(3, { password: 'short' }))).status, 400);
  assert.equal((await librarian('POST', '/members', memberInput(3, { expiryDate: '2027-13-01' }))).status, 400);
});
