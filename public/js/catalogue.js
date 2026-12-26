import { api, el, field, form, table, tag, button, dialog, searchBox, card, toast, two, plain } from './ui.js';

const availability = (book) => (book.available_copies > 0
  ? tag('AVAILABLE', `${book.available_copies} of ${book.total_copies} available`)
  : tag('BORROWED', book.total_copies ? 'All copies out' : 'No copies'));

export async function cataloguePage(user) {
  const librarian = user.role === 'LIBRARIAN';
  const state = { search: '', category: '', page: 1 };
  const results = el('div'); const categories = el('select', { onchange: (event) => { Object.assign(state, { category: event.target.value, page: 1 }); load(); } });

  async function load() {
    const data = await api('GET', `/books?${new URLSearchParams(state)}`);
    categories.replaceChildren(el('option', { value: '' }, 'All categories'), ...data.categories.map((name) => el('option', { value: name, selected: name === state.category }, name)));
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    results.replaceChildren(
      table([
        ['Book', (book) => two(book.title, book.author)], ['Category', (book) => book.category],
        ['Availability', availability],
        ['', (book) => el('div', { class: 'actions' }, button('Details', () => details(book.id), 'plain small'),
          librarian && button('Edit', () => edit(book), 'plain small'))]
      ], data.books, 'No books match your search.'),
      el('div', { class: 'row between' }, el('p', { class: 'muted' }, `${data.total} ${data.total === 1 ? 'book' : 'books'}, page ${state.page} of ${pages}`),
        el('div', { class: 'row' }, state.page > 1 && button('Previous', () => { state.page -= 1; return load(); }, 'plain small'),
          state.page < pages && button('Next', () => { state.page += 1; return load(); }, 'plain small')))
    );
  }
  async function details(id) {
    const { book, copies } = await api('GET', `/books/${id}`);
    const box = dialog(book.title,
      el('p', {}, `${book.author} | ${book.category} | ISBN ${book.isbn || 'not recorded'}`),
      el('p', {}, availability(book), ` ${book.waiting} ${book.waiting === 1 ? 'person' : 'people'} waiting`),
      user.role === 'STUDENT' && (book.available_copies > 0
        ? el('p', { class: 'note' }, 'A copy is available. Bring your member ID to the library desk to borrow it.')
        : button('Reserve this book', async () => {
          const { reservation } = await api('POST', '/my/reservations', { bookId: id });
          box.close(); toast(`Reserved. You are number ${reservation.queue_position} in the queue.`); load();
        })),
      copies && [el('h2', {}, 'Copies'), table([
        ['Barcode', (copy) => copy.barcode], ['Status', (copy) => tag(copy.status)],
        ['', (copy) => ['AVAILABLE', 'UNAVAILABLE'].includes(copy.status) && button(copy.status === 'AVAILABLE' ? 'Mark unavailable' : 'Return to shelf', async () => {
          await api('PUT', `/copies/${copy.id}/available`, { available: copy.status !== 'AVAILABLE' }); box.close(); load(); details(id);
        }, 'plain small')]
      ], copies), form([field('Add copies', 'count', { type: 'number', min: 1, max: 100, value: 1, required: true })], 'Add', async (values) => {
        await api('POST', `/books/${id}/copies`, values); box.close(); toast('Copies added.'); load(); details(id);
      })]);
  }
  function edit(book) {
    const box = dialog(book ? 'Edit book' : 'Add book', form([
      field('Title', 'title', { required: true, value: book?.title }), field('Author', 'author', { required: true, value: book?.author }),
      field('Category', 'category', { value: book?.category }), field('ISBN', 'isbn', { value: book?.isbn }, '(optional)'),
      field('Replacement value in ETB', 'replacementValue', { inputmode: 'decimal', value: plain(book?.replacement_value) }, '(limits the fine)'),
      !book && field('Copies', 'copies', { type: 'number', min: 1, max: 100, value: 1, required: true })
    ].filter(Boolean), 'Save book', async (values) => {
      await api(book ? 'PUT' : 'POST', book ? `/books/${book.id}` : '/books', values); box.close(); toast('Book saved.'); load();
    }, book && button('Remove book', async () => {
      if (!confirm(`Remove "${book.title}" from the catalogue?`)) return;
      await api('DELETE', `/books/${book.id}`); box.close(); toast('Book removed.'); load();
    }, 'danger')));
  }
  await load();
  return [el('div', { class: 'row between' }, el('h1', {}, 'Catalogue'), librarian && button('Add book', () => edit())),
    card(el('div', { class: 'row' }, searchBox('Search', (value) => { Object.assign(state, { search: value, page: 1 }); load(); }, { placeholder: 'Title, author, category or ISBN' }),
      el('label', {}, 'Category', categories)), el('br'), results)];
}
