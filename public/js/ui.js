export async function api(method, url, body) {
  const response = await fetch(`/api${url}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !url.startsWith('/auth/')) location.reload();
  if (!response.ok) throw new Error(data.error || 'The server could not be reached. Please try again.');
  return data;
}
// Builds page elements. Text is always added as text, never as HTML, so stored data cannot run scripts.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}
export const birr = (santim) => `${(santim / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`;
export const plain = (santim) => (santim === null || santim === undefined ? '' : (santim / 100).toFixed(2));
export const day = (value) => (value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const dateTime = (value) => new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const TONES = { AVAILABLE: 'ok', ACTIVE: 'ok', READY: 'ok', PAID: 'ok', FULFILLED: 'ok', BORROWED: 'warn', WAITING: 'warn', ON_HOLD: 'warn', OVERDUE: 'bad', UNPAID: 'bad', SUSPENDED: 'bad' };
const words = (value) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ');
export const tag = (status, label) => el('span', { class: `tag ${TONES[status] || ''}` }, label || words(status));

let timer;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message; box.classList.add('show');
  clearTimeout(timer); timer = setTimeout(() => box.classList.remove('show'), 4000);
}
// A button that runs an action, blocks double clicks and reports errors.
export function button(label, action, kind = '') {
  const node = el('button', { type: 'button', class: kind }, label);
  node.addEventListener('click', async () => {
    node.disabled = true;
    try { await action(); } catch (error) { toast(error.message); } finally { node.disabled = false; }
  });
  return node;
}
export function field(label, name, props = {}, hint = '') {
  const { options, ...rest } = props;
  const control = options
    ? el('select', { name, ...rest }, options.map(([value, text]) => el('option', { value, selected: String(value) === String(rest.value) }, text)))
    : el('input', { name, ...rest });
  return el('label', {}, label, hint ? el('small', {}, ` ${hint}`) : null, control);
}
// A form that sends its values to an action and shows any error beside the button.
export function form(fields, submitLabel, action, extra = null, layout = 'fields') {
  const error = el('p', { class: 'error', role: 'alert' });
  const submit = el('button', { type: 'submit' }, submitLabel);
  const node = el('form', {}, el('div', { class: layout }, fields), el('div', { class: 'row' }, submit, extra), error);
  node.addEventListener('submit', async (event) => {
    event.preventDefault(); error.textContent = ''; submit.disabled = true;
    try { await action(Object.fromEntries(new FormData(node)), node); } catch (problem) { error.textContent = problem.message; } finally { submit.disabled = false; }
  });
  return node;
}
export function table(columns, rows, empty = 'Nothing to show.') {
  return el('div', { class: 'scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, columns.map(([label, , kind]) => el('th', { class: kind, scope: 'col' }, label)))),
    el('tbody', {}, rows.length ? rows.map((row) => el('tr', {}, columns.map(([, cell, kind]) => el('td', { class: kind }, cell(row) ?? ''))))
      : el('tr', {}, el('td', { class: 'empty', colspan: columns.length }, empty)))));
}
export function dialog(title, ...content) {
  const node = el('dialog', { 'aria-label': title }, el('div', { class: 'row between' }, el('h2', {}, title), button('Close', () => node.close(), 'plain small')), content);
  node.addEventListener('close', () => node.remove());
  document.body.append(node); node.showModal();
  return node;
}
// A search box that reloads a list after a short pause in typing.
export function searchBox(label, onSearch, props = {}) {
  let wait;
  return el('label', { class: 'grow' }, label, el('input', {
    type: 'search', ...props, oninput: (event) => { clearTimeout(wait); wait = setTimeout(() => onSearch(event.target.value), 250); }
  }));
}
export const card = (...children) => el('section', { class: 'card' }, children);
export const two = (main, sub) => [main, el('span', { class: 'sub' }, sub)];
