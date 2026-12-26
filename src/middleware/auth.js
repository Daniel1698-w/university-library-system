const accounts = require('../services/accountService');
const { AppError } = require('../lib/errors');

// Reads the account on every request, so a deactivated user loses access at once.
function loadUser(req, res, next) {
  req.user = req.session.userId ? accounts.findActive(req.session.userId) : null;
  next();
}
const allow = (...roles) => (req, res, next) => {
  if (!req.user) return next(new AppError(401, 'Please sign in first.'));
  if (roles.length && !roles.includes(req.user.role)) return next(new AppError(403, 'You do not have permission to do this.'));
  next();
};
// Other websites cannot send JSON here without permission, which blocks forged requests.
function requireJson(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !(req.get('content-type') || '').startsWith('application/json')) {
    return next(new AppError(415, 'Requests must use JSON.'));
  }
  next();
}
// Passes errors from async handlers to Express and sends the returned value as JSON.
const handle = (action) => async (req, res, next) => {
  try { res.json((await action(req, res)) ?? { ok: true }); } catch (error) { next(error); }
};
module.exports = { loadUser, allow, requireJson, handle };
