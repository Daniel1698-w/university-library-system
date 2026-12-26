const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { SqliteStore, LIFETIME } = require('./middleware/sessionStore');
const { loadUser, requireJson } = require('./middleware/auth');
const { AppError } = require('./lib/errors');

const production = process.env.NODE_ENV === 'production';
if (production && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET must be set in production.');

const app = express();
if (production) app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: production ? [] : null } } }));
app.use(express.static(path.join(__dirname, '../public')));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', requireJson, express.json({ limit: '100kb' }), session({
  name: 'library.sid',
  store: new SqliteStore(),
  secret: process.env.SESSION_SECRET || 'development-only-secret',
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, sameSite: 'lax', secure: production && process.env.HTTPS !== 'false', maxAge: LIFETIME }
}), loadUser);
app.use('/api', require('./routes'));
app.use((req, res, next) => next(new AppError(404, 'The requested page was not found.')));
app.use((error, req, res, next) => {
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
});
module.exports = app;
