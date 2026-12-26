const router = require('express').Router();
const lending = require('../services/lendingService');
const reservations = require('../services/reservationService');
const fines = require('../services/fineService');
const notifications = require('../services/notificationService');
const members = require('../services/memberService');
const reports = require('../services/reportService');
const { allow, handle } = require('../middleware/auth');

const id = (req) => Number(req.params.id);
const search = (req) => String(req.query.search || '');
const student = allow('STUDENT'); const librarian = allow('LIBRARIAN'); const staff = allow('LIBRARIAN', 'ADMIN');

// Student self-service: the member always comes from the session, never from the request.
router.get('/my', student, handle((req) => ({
  member: members.get(req.user.member_id), loans: lending.forMember(req.user.member_id), reservations: reservations.forMember(req.user.member_id),
  fines: fines.forMember(req.user.member_id), notifications: notifications.list(req.user.member_id)
})));
router.post('/my/notifications/read', student, handle((req) => notifications.markRead(req.user.member_id)));
router.post('/my/loans/:id/renew', student, handle((req) => ({ loan: lending.renew(id(req), req.user.member_id, req.user.id) })));
router.post('/my/reservations', student, handle((req) => ({ reservation: reservations.reserve(req.user.member_id, Number(req.body.bookId), req.user.id) })));
router.delete('/my/reservations/:id', student, handle((req) => reservations.cancel(id(req), req.user.id, req.user.member_id)));

router.get('/lending/member', librarian, handle((req) => lending.checkMember(req.query.id)));
router.get('/loans', librarian, handle((req) => ({ loans: lending.open({ search: search(req), overdueOnly: req.query.overdue === 'true' }) })));
router.post('/loans', librarian, handle((req) => ({ loan: lending.checkOut(req.body, req.user.id) })));
router.post('/returns', librarian, handle((req) => lending.returnCopy(req.body, req.user.id)));
router.post('/books/:id/copies', librarian, handle((req) => ({ copies: lending.addCopies(id(req), req.body, req.user.id) })));
router.put('/copies/:id/available', librarian, handle((req) => lending.setCopyAvailable(id(req), req.body.available === true, req.user.id)));
router.get('/reservations', librarian, handle((req) => ({ reservations: reservations.list(search(req)) })));
router.delete('/reservations/:id', librarian, handle((req) => reservations.cancel(id(req), req.user.id)));

router.get('/fines', staff, handle((req) => ({ fines: fines.list({ search: search(req), unpaid: req.query.unpaid === 'true' }) })));
router.get('/fines/:id', staff, handle((req) => ({ fine: fines.get(id(req)) })));
router.post('/fines/:id/payments', librarian, handle((req) => ({ fine: fines.pay(id(req), req.body, req.user.id) })));
router.post('/fines/:id/adjustments', staff, handle((req) => ({ fine: fines.adjust(id(req), req.body, req.user.id) })));
router.get('/reports/summary', staff, handle(() => reports.summary()));
router.get('/reports/:type', staff, handle((req) => reports.run(req.params.type, req.query.from, req.query.to)));

module.exports = router;
