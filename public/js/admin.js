import { api, el, field, form, table, tag, button, dialog, searchBox, card, toast, dateTime, plain } from './ui.js';

export async function accountsPage(user) {
  let search = ''; const results = el('div');
  async function load() {
    const { accounts } = await api('GET', `/accounts?search=${encodeURIComponent(search)}`);
    results.replaceChildren(table([
      ['Username', (account) => account.username], ['Name', (account) => account.full_name], ['Role', (account) => tag(account.role)], ['Status', (account) => tag(account.is_active ? 'ACTIVE' : 'SUSPENDED', account.is_active ? 'Active' : 'Deactivated')],
      ['', (account) => el('div', { class: 'actions' }, button('Reset password', () => reset(account), 'plain small'), account.id !== user.id && button(account.is_active ? 'Deactivate' : 'Activate', async () => {
        await api('PUT', `/accounts/${account.id}/active`, { active: !account.is_active }); toast('Account updated.'); load();
      }, account.is_active ? 'danger small' : 'plain small'))]
    ], accounts, 'No accounts match.'));
  }
  const secret = field('Password', 'password', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }, '(8 or more characters)');
  function reset(account) {
    const box = dialog(`Reset password for ${account.username}`, form([secret.cloneNode(true)], 'Save password', async (values) => { await api('PUT', `/accounts/${account.id}/password`, values); box.close(); toast('Password changed.'); }));
  }
  function add() {
    const box = dialog('Add staff account', form([field('Username', 'username', { required: true, autocomplete: 'off' }), field('Role', 'role', { options: [['LIBRARIAN', 'Librarian'], ['ADMIN', 'Administrator']] }), secret.cloneNode(true)], 'Create account', async (values) => {
      await api('POST', '/accounts', values); box.close(); toast('Account created.'); load();
    }));
  }
  await load();
  return [el('div', { class: 'row between' }, el('h1', {}, 'Accounts'), button('Add staff account', add)), card(el('div', { class: 'row' }, searchBox('Search', (value) => { search = value; load(); }, { placeholder: 'Username or name' })), el('br'), results)];
}
export async function rulesPage() {
  const { policy } = await api('GET', '/policy');
  const number = (label, name, value, hint) => field(label, name, { type: 'number', min: 0, required: true, value }, hint);
  const amount = (label, name, value, hint) => field(label, name, { inputmode: 'decimal', required: true, value: plain(value) }, hint);
  return [el('h1', {}, 'Lending rules'), card(el('p', { class: 'note' }, 'Changes apply to new loans. Books already on loan keep the rate they were borrowed with.'), form([
    number('Loan limit', 'maxLoans', policy.max_loans, '(books per member)'), number('Loan period', 'loanDays', policy.loan_days, '(days)'), number('Renewals allowed', 'maxRenewals', policy.max_renewals), number('Renewal period', 'renewalDays', policy.renewal_days, '(days)'),
    amount('Daily fine', 'dailyRate', policy.daily_rate, '(ETB)'), amount('Maximum fine', 'maxFine', policy.max_fine, '(ETB, if the book has no value)'), amount('Unpaid fine limit', 'unpaidThreshold', policy.unpaid_threshold, '(ETB, blocks borrowing above this)'), number('Hold time', 'holdHours', policy.hold_hours, '(hours)')
  ], 'Save rules', async (values) => { await api('PUT', '/policy', values); toast('Rules saved.'); }))];
}
export async function auditPage() {
  const state = { search: '', page: 1 }; const results = el('div');
  async function load() {
    const { entries, total } = await api('GET', `/audit?${new URLSearchParams(state)}`);
    results.replaceChildren(table([['When', (entry) => dateTime(entry.created_at)], ['User', (entry) => entry.username], ['Action', (entry) => tag(entry.action)], ['Details', (entry) => entry.details]], entries, 'No entries match.'),
      el('div', { class: 'row' }, state.page > 1 && button('Newer', () => { state.page -= 1; return load(); }, 'plain small'), state.page * 25 < total && button('Older', () => { state.page += 1; return load(); }, 'plain small')));
  }
  await load();
  return [el('h1', {}, 'Audit log'), card(el('div', { class: 'row' }, searchBox('Search', (value) => { Object.assign(state, { search: value, page: 1 }); load(); }, { placeholder: 'User, action or detail' })), el('br'), results)];
}
