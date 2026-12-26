import { api, el, field, form, button, dialog, toast } from './ui.js';
import { cataloguePage } from './catalogue.js';
import { accountPage } from './student.js';
import { deskPage, loansPage, membersPage, reservationsPage, finesPage, reportsPage } from './staff.js';
import { accountsPage, rulesPage, auditPage } from './admin.js';

const root = document.getElementById('root');
const brand = () => el('div', { class: 'brand' }, el('img', { src: '/icon.svg', alt: '' }), 'University Library');
const PAGES = {
  STUDENT: [['catalogue', 'Catalogue', cataloguePage], ['account', 'My account', accountPage]],
  LIBRARIAN: [['desk', 'Desk', deskPage], ['catalogue', 'Catalogue', cataloguePage], ['members', 'Members', membersPage], ['loans', 'On loan', loansPage], ['reservations', 'Reservations', reservationsPage], ['fines', 'Fines', finesPage], ['reports', 'Reports', reportsPage]],
  ADMIN: [['accounts', 'Accounts', accountsPage], ['rules', 'Rules', rulesPage], ['catalogue', 'Catalogue', cataloguePage], ['fines', 'Fines', finesPage], ['reports', 'Reports', reportsPage], ['audit', 'Audit log', auditPage]]
};
function showLogin() {
  root.replaceChildren(el('main', { class: 'card login' }, brand(), form([
    field('Username', 'username', { required: true, autocomplete: 'username', autofocus: true }, '(students: your university ID)'), field('Password', 'password', { type: 'password', required: true, autocomplete: 'current-password' })
  ], 'Sign in', async (values) => { const { user } = await api('POST', '/auth/login', values); location.hash = ''; showApp(user); }, null, 'stack')));
}
function passwordDialog() {
  const box = dialog('Change password', form([field('Current password', 'current', { type: 'password', required: true, autocomplete: 'current-password' }), field('New password', 'next', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' })], 'Change password', async (values) => {
    await api('POST', '/auth/password', values); box.close(); toast('Password changed.');
  }));
}
function showApp(user) {
  const pages = PAGES[user.role]; const main = el('main'); const links = el('div', { class: 'bar' });
  let request = 0;
  async function render() {
    const [name, , page] = pages.find(([key]) => key === location.hash.slice(1)) || pages[0];
    const current = ++request;
    links.replaceChildren(...pages.map(([key, label]) => el('a', { href: `#${key}`, 'aria-current': key === name ? 'page' : null }, label)));
    let content;
    try { content = await page(user, render); } catch (error) { content = [el('p', { class: 'note bad' }, error.message)]; }
    if (current === request) main.replaceChildren(...content.flat().filter(Boolean));
  }
  window.onhashchange = render;
  root.replaceChildren(el('header', {}, el('div', { class: 'bar' }, brand(), el('span', {}, `${user.full_name || user.username} (${user.role.toLowerCase()})`), button('Change password', passwordDialog, 'small'),
    button('Sign out', async () => { await api('POST', '/auth/logout'); location.hash = ''; location.reload(); }, 'small'))), el('nav', { 'aria-label': 'Main' }, links), main);
  render();
}
const { user } = await api('GET', '/auth/me');
if (user) showApp(user); else showLogin();
