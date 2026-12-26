import { api, el, field, form, table, tag, button, dialog, searchBox, card, toast, two, day, dateTime, birr } from './ui.js';

const person = (row) => two(row.full_name, row.university_id);
const note = (kind, ...text) => el('p', { class: `note ${kind}` }, text);

export async function deskPage() {
  const memberInfo = el('div', { 'aria-live': 'polite' }); const returnInfo = el('div', { 'aria-live': 'polite' });
  async function checkMember(event) {
    memberInfo.replaceChildren();
    if (!event.target.value.trim()) return;
    try {
      const { member, reasons, dueDate } = await api('GET', `/lending/member?id=${encodeURIComponent(event.target.value)}`);
      memberInfo.replaceChildren(note(reasons.length ? 'bad' : 'ok', el('strong', {}, member.full_name), `: ${member.open_loans} on loan, ${birr(member.balance)} unpaid. `,
        reasons.length ? reasons.join(' ') : `Can borrow. Due date will be ${day(dueDate)}.`));
    } catch (error) { memberInfo.replaceChildren(note('bad', error.message)); }
  }
  return [el('h1', {}, 'Library desk'), el('div', { class: 'two' },
    card(el('h2', {}, 'Check out'), form([field('Member ID', 'universityId', { required: true, autocomplete: 'off', onchange: checkMember }), field('Copy barcode', 'barcode', { required: true, autocomplete: 'off' })],
      'Confirm check-out', async (values, node) => {
        const { loan } = await api('POST', '/loans', values);
        node.reset(); memberInfo.replaceChildren(note('ok', `"${loan.title}" lent to ${loan.full_name}. Due ${day(loan.due_date)}.`));
      }), memberInfo),
    card(el('h2', {}, 'Return'), form([field('Copy barcode', 'barcode', { required: true, autocomplete: 'off' })], 'Confirm return', async (values, node) => {
      returnInfo.replaceChildren();
      const result = await api('POST', '/returns', values);
      node.reset();
      returnInfo.replaceChildren(...[
        note('ok', `"${result.loan.title}" returned by ${result.loan.full_name}.`),
        result.fine && note('bad', `${result.daysOverdue} days late. Fine ${birr(result.fine.amount)}. Total owed ${birr(result.balance)}. `, button('Record payment', () => finePanel(result.fine.id, 'LIBRARIAN'), 'small')),
        result.hold && note('warn', `Keep this copy at the desk. It is held for ${result.hold.member} until ${day(result.hold.expires)}.`)
      ].filter(Boolean));
    }), returnInfo))];
}
export async function loansPage() {
  const state = { search: '', overdue: false }; const results = el('div');
  async function load() {
    const { loans } = await api('GET', `/loans?${new URLSearchParams(state)}`);
    results.replaceChildren(table([
      ['Book', (loan) => two(loan.title, loan.barcode)], ['Member', person], ['Due', (loan) => day(loan.due_date)],
      ['Status', (loan) => (loan.days_overdue ? tag('OVERDUE', `${loan.days_overdue} days late`) : tag('ACTIVE', 'On time'))], ['Fine so far', (loan) => birr(loan.fine_so_far), 'num']
    ], loans, 'No loans match.'));
  }
  await load();
  return [el('h1', {}, 'Books on loan'), card(el('div', { class: 'row' }, searchBox('Search', (value) => { state.search = value; load(); }, { placeholder: 'Book, barcode or member' }),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', onchange: (event) => { state.overdue = event.target.checked; load(); } }), 'Overdue only')), el('br'), results)];
}
export async function membersPage() {
  let search = ''; const results = el('div');
  async function load() {
    const { members } = await api('GET', `/members?search=${encodeURIComponent(search)}`);
    results.replaceChildren(table([
      ['Member', person], ['Email', (member) => member.email], ['Status', (member) => tag(member.status)], ['Ends', (member) => day(member.expiry_date)],
      ['On loan', (member) => member.open_loans, 'num'], ['Owes', (member) => birr(member.balance), 'num'], ['', (member) => button('Edit', () => edit(member), 'plain small')]
    ], members, 'No members match.'));
  }
  function edit(member) {
    const nextYear = `${new Date().getFullYear() + 1}-12-31`;
    const box = dialog(member ? 'Edit member' : 'Register member', form([
      field('Full name', 'fullName', { required: true, value: member?.full_name }), field('University ID', 'universityId', { required: true, value: member?.university_id }, '(used to sign in)'),
      field('Email', 'email', { type: 'email', required: true, value: member?.email }), field('Membership ends', 'expiryDate', { type: 'date', required: true, value: member?.expiry_date || nextYear }),
      member ? field('Status', 'status', { value: member.status, options: [['ACTIVE', 'Active'], ['SUSPENDED', 'Suspended']] })
        : field('First password', 'password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }, '(8 or more characters)')
    ], 'Save member', async (values) => {
      await api(member ? 'PUT' : 'POST', member ? `/members/${member.id}` : '/members', values); box.close(); toast('Member saved.'); load();
    }));
  }
  await load();
  return [el('div', { class: 'row between' }, el('h1', {}, 'Members'), button('Register member', () => edit())),
    card(el('div', { class: 'row' }, searchBox('Search', (value) => { search = value; load(); }, { placeholder: 'Name, ID or email' })), el('br'), results)];
}
export async function reservationsPage(user, refresh) {
  const { reservations } = await api('GET', '/reservations');
  return [el('h1', {}, 'Reservations'), card(table([
    ['Book', (item) => item.title], ['Member', person], ['Requested', (item) => dateTime(item.requested_at)],
    ['Status', (item) => two(tag(item.status), item.status === 'READY' ? `Copy ${item.barcode}, until ${dateTime(item.hold_expires_at)}` : `Number ${item.queue_position} in the queue`)],
    ['', (item) => button('Cancel', async () => { await api('DELETE', `/reservations/${item.id}`); toast('Reservation cancelled.'); refresh(); }, 'danger small')]
  ], reservations, 'There are no active reservations.'))];
}
async function finePanel(id, role, onChange = () => {}) {
  const { fine } = await api('GET', `/fines/${id}`);
  const again = (box, message) => { box.close(); toast(message); onChange(); finePanel(id, role, onChange); };
  const box = dialog(`Fine for "${fine.title}"`,
    el('p', {}, `${fine.full_name} (${fine.university_id}). Due ${day(fine.due_date)}, returned ${day(fine.returned_at)}, ${fine.overdue_days} days late.`),
    el('p', {}, `Fine ${birr(fine.amount)}, adjusted ${birr(fine.adjusted)}, paid ${birr(fine.paid)}. `, el('strong', {}, `Balance ${birr(fine.balance)}`)),
    (fine.payments.length || fine.adjustments.length) ? table([['Date', (row) => day(row.paid_on || row.adjusted_at)], ['Entry', (row) => (row.reason ? `Adjustment: ${row.reason}` : 'Payment')], ['By', (row) => row.username], ['Amount', (row) => birr(row.amount), 'num']],
      [...fine.payments, ...fine.adjustments]) : null,
    fine.balance > 0 && role === 'LIBRARIAN' && [el('h2', {}, 'Record payment'), form([field('Amount in ETB', 'amount', { required: true, inputmode: 'decimal', value: (fine.balance / 100).toFixed(2) })], 'Record payment', async (values) => {
      await api('POST', `/fines/${id}/payments`, values); again(box, 'Payment recorded.');
    })],
    [el('h2', {}, 'Waive or adjust'), form([field('Amount in ETB', 'amount', { required: true }, '(-10 waives 10)'), field('Reason', 'reason', { required: true })], 'Save adjustment', async (values) => {
      await api('POST', `/fines/${id}/adjustments`, values); again(box, 'Adjustment saved.');
    })]);
}
export async function finesPage(user) {
  const state = { search: '', unpaid: true }; const results = el('div');
  async function load() {
    const { fines } = await api('GET', `/fines?${new URLSearchParams(state)}`);
    results.replaceChildren(table([
      ['Book', (fine) => fine.title], ['Member', person], ['Days late', (fine) => fine.overdue_days, 'num'], ['Fine', (fine) => birr(fine.amount), 'num'], ['Paid', (fine) => birr(fine.paid), 'num'],
      ['Balance', (fine) => birr(fine.balance), 'num'], ['', (fine) => tag(fine.balance > 0 ? 'UNPAID' : 'PAID', fine.balance > 0 ? 'Unpaid' : 'Settled')], ['', (fine) => button('Open', () => finePanel(fine.id, user.role, load), 'plain small')]
    ], fines, 'No fines match.'));
  }
  await load();
  return [el('h1', {}, 'Fines'), card(el('div', { class: 'row' }, searchBox('Search', (value) => { state.search = value; load(); }, { placeholder: 'Book or member' }),
    el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: true, onchange: (event) => { state.unpaid = event.target.checked; load(); } }), 'Unpaid only')), el('br'), results)];
}
const REPORTS = {
  overdue: ['Overdue books', [['Book', (r) => r.title], ['Member', person], ['Due', (r) => day(r.due_date)], ['Days late', (r) => r.days_overdue, 'num'], ['Fine so far', (r) => birr(r.fine_so_far), 'num']]],
  activity: ['Borrowing and returns', [['Book', (r) => r.title], ['Member', person], ['Borrowed', (r) => day(r.checked_out_at)], ['Due', (r) => day(r.due_date)], ['Returned', (r) => day(r.returned_at) || 'On loan']]],
  fines: ['Fines', [['Book', (r) => r.title], ['Member', person], ['Date', (r) => day(r.created_at)], ['Fine', (r) => birr(r.amount), 'num'], ['Adjusted', (r) => birr(r.adjusted), 'num'], ['Paid', (r) => birr(r.paid), 'num'], ['Balance', (r) => birr(r.balance), 'num']]],
  books: ['Books and use', [['Book', (r) => two(r.title, r.author)], ['Category', (r) => r.category], ['Copies', (r) => r.copies, 'num'], ['Loans in period', (r) => r.loans, 'num']]],
  members: ['Members', [['Member', person], ['Status', (r) => tag(r.status)], ['Ends', (r) => day(r.expiry_date)], ['All loans', (r) => r.loans, 'num'], ['On loan', (r) => r.open_loans, 'num']]]
};
export async function reportsPage() {
  const totals = await api('GET', '/reports/summary'); const results = el('div');
  async function generate({ type, from, to }) {
    const report = await api('GET', `/reports/${type}?${new URLSearchParams({ from, to })}`);
    results.replaceChildren(card(el('div', { class: 'row between' }, el('h2', {}, REPORTS[type][0]), button('Print', () => window.print(), 'plain small')),
      ['overdue', 'members'].includes(type) ? null : el('p', { class: 'muted' }, `${day(report.from)} to ${day(report.to)}`), table(REPORTS[type][1], report.rows, 'Nothing in this period.')));
  }
  const iso = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const first = { type: 'overdue', from: iso(new Date(Date.now() - 30 * 86400000)), to: iso(new Date()) };
  await generate(first);
  return [el('h1', {}, 'Reports'), el('div', { class: 'stats' }, [['Books', totals.books], ['Copies', totals.copies], ['Active members', totals.members], ['On loan', totals.openLoans], ['Overdue', totals.overdue], ['Reservations', totals.reservations], ['Fines paid', birr(totals.paid)], ['Fines unpaid', birr(totals.unpaid)]]
    .map(([label, value]) => el('div', { class: 'stat' }, el('span', { class: 'muted' }, label), el('b', {}, value)))),
  card(form([field('Report', 'type', { options: Object.entries(REPORTS).map(([key, [label]]) => [key, label]) }), field('From', 'from', { type: 'date', value: first.from, required: true }), field('To', 'to', { type: 'date', value: first.to, required: true })], 'Generate report', generate)), results];
}
