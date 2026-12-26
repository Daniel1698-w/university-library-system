const router = require('express').Router();
const accounts = require('../services/accountService');
const policy = require('../services/policyService');
const audit = require('../services/auditService');
const { allow, handle } = require('../middleware/auth');

const page = (value) => Math.max(1, Number.parseInt(value, 10) || 1);

router.post('/auth/login', handle(async (req) => {
  const user = await accounts.login(req.body.username, req.body.password, req.ip);
  await new Promise((resolve, reject) => req.session.regenerate((error) => (error ? reject(error) : resolve())));
  req.session.userId = user.id;
  return { user };
}));
router.post('/auth/logout', (req, res, next) => req.session.destroy((error) => (error ? next(error) : res.json({ ok: true }))));
router.get('/auth/me', handle((req) => ({ user: req.user })));
router.post('/auth/password', allow(), handle((req) => accounts.changeOwnPassword(req.user.id, req.body.current, req.body.next)));

router.get('/accounts', allow('ADMIN'), handle((req) => ({ accounts: accounts.list(String(req.query.search || '')) })));
router.post('/accounts', allow('ADMIN'), handle((req) => accounts.createStaff(req.body, req.user.id)));
router.put('/accounts/:id/active', allow('ADMIN'), handle((req) => accounts.setActive(Number(req.params.id), req.body.active === true, req.user.id)));
router.put('/accounts/:id/password', allow('ADMIN'), handle((req) => accounts.resetPassword(Number(req.params.id), req.body.password, req.user.id)));

router.get('/policy', allow(), handle(() => ({ policy: policy.get() })));
router.put('/policy', allow('ADMIN'), handle((req) => ({ policy: policy.update(req.body, req.user.id) })));
router.get('/audit', allow('ADMIN'), handle((req) => audit.list({ search: String(req.query.search || ''), page: page(req.query.page) })));

module.exports = router;
