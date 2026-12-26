const db = require('./database');
const accounts = require('../services/accountService');

function seed() {
  if (db.prepare('SELECT 1 FROM user_account').get()) return;
  const demo = process.env.DEMO_DATA === 'true';
  if (!demo && !process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD for the first administrator, or DEMO_DATA=true for sample data.');
  accounts.insert('admin', demo ? 'Admin123!' : process.env.ADMIN_PASSWORD, 'ADMIN');
}
module.exports = { seed };
