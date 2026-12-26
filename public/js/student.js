import { api, el, table, tag, button, card, toast, two, day, birr } from './ui.js';

export async function accountPage(user, refresh) {
  const data = await api('GET', '/my');
  const open = data.loans.filter((loan) => !loan.returned_at);
  const past = data.loans.filter((loan) => loan.returned_at);
  const unread = data.notifications.filter((notice) => !notice.read_at);
  const act = (method, url, message) => async () => { await api(method, url); toast(message); refresh(); };
  return [
    el('h1', {}, 'My account'),
    unread.map((notice) => el('p', { class: `note ${{ OVERDUE: 'bad', READY: 'ok' }[notice.type] || 'warn'}` }, notice.message)),
    unread.length ? el('p', {}, button('Mark notices as read', act('POST', '/my/notifications/read', 'Notices marked as read.'), 'plain small')) : null,
    el('div', { class: 'stats' }, [['Books on loan', open.length], ['Unpaid fines', birr(data.member.balance)], ['Membership ends', day(data.member.expiry_date)]]
      .map(([label, value]) => el('div', { class: 'stat' }, el('span', { class: 'muted' }, label), el('b', {}, value)))),
    card(el('h2', {}, 'Current loans'), table([
      ['Book', (loan) => two(loan.title, loan.barcode)], ['Due', (loan) => day(loan.due_date)],
      ['Status', (loan) => (loan.days_overdue ? two(tag('OVERDUE', `${loan.days_overdue} days late`), `Fine so far ${birr(loan.fine_so_far)}`) : tag('ACTIVE', 'On time'))],
      ['', (loan) => !loan.days_overdue && button('Renew', act('POST', `/my/loans/${loan.id}/renew`, 'Loan renewed.'), 'plain small')]
    ], open, 'You have no books on loan.')),
    card(el('h2', {}, 'Reservations'), table([
      ['Book', (item) => item.title], ['Requested', (item) => day(item.requested_at)],
      ['Status', (item) => two(tag(item.status), item.status === 'WAITING' ? `Number ${item.queue_position} in the queue` : item.status === 'READY' ? `Collect by ${day(item.hold_expires_at)}` : '')],
      ['', (item) => ['WAITING', 'READY'].includes(item.status) && button('Cancel', act('DELETE', `/my/reservations/${item.id}`, 'Reservation cancelled.'), 'danger small')]
    ], data.reservations, 'You have no reservations.')),
    card(el('h2', {}, 'Fines'), table([
      ['Book', (fine) => fine.title], ['Days late', (fine) => fine.overdue_days, 'num'], ['Fine', (fine) => birr(fine.amount), 'num'],
      ['Adjusted', (fine) => birr(fine.adjusted), 'num'], ['Paid', (fine) => birr(fine.paid), 'num'], ['Balance', (fine) => birr(fine.balance), 'num']
    ], data.fines, 'You have no fines.'), el('p', { class: 'muted' }, 'Pay fines at the library desk.')),
    past.length ? card(el('h2', {}, 'Past loans'), table([['Book', (loan) => loan.title], ['Borrowed', (loan) => day(loan.checked_out_at)], ['Returned', (loan) => day(loan.returned_at)]], past)) : null
  ];
}
