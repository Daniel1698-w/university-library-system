process.env.DATABASE_FILE = ':memory:';
const db = require('../src/config/database');
const accounts = require('../src/services/accountService');

// Starts the real application on a free port and returns clients that keep their own cookies.
async function start() {
  const server = require('../src/app').listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://localhost:${server.address().port}/api`;
  function client() {
    let cookie = '';
    return async (method, url, body, headers = { 'Content-Type': 'application/json' }) => {
      const response = await fetch(base + url, {
        method, headers: { ...headers, cookie }, body: body === undefined ? undefined : JSON.stringify(body)
      });
      const set = response.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: response.status, body: await response.json() };
    };
  }
  async function signIn(username, password = 'Password1') {
    const call = client();
    const result = await call('POST', '/auth/login', { username, password });
    if (result.status !== 200) throw new Error(`Sign-in failed for ${username}`);
    return call;
  }
  return { client, signIn, close: () => { server.closeAllConnections(); server.close(); } };
}
const staff = (username, role) => accounts.insert(username, 'Password1', role);

// Sensible defaults for creating records in tests.
const memberInput = (number, extra = {}) => ({
  universityId: `UGR/${number}`, fullName: `Student ${number}`, email: `s${number}@example.test`, expiryDate: '2099-12-31', password: 'Password1', ...extra
});
module.exports = { db, start, staff, memberInput };
