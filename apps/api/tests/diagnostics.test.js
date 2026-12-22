const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const jwt = require('jsonwebtoken');

const SECRET = 'diagnostics-test-secret';
const src = path.join(__dirname, '../src');

// index.js starts the real server, so it runs in its own process with the
// database replaced. User 1 is an admin.
const boot = `
  const stub = (file, exports) => { const id = require.resolve(${JSON.stringify(src)} + file); require.cache[id] = { id, filename: id, loaded: true, exports }; };
  const query = async (sql, args) => [/is_admin/.test(sql) && args ? [{ is_admin: args[0] === 1 ? 1 : 0 }] : []];
  stub('/db/connection.js', { query, getConnection: async () => ({ query: async () => [[{ n: 0 }]], release() {} }) });
  stub('/db/init.js', { initializeDatabase: async () => {} });
  const http = require('http'); const listen = http.Server.prototype.listen;
  http.Server.prototype.listen = function (port, cb) { return listen.call(this, 0, '127.0.0.1', () => { cb && cb(); process.send(this.address().port); }); };
  require(${JSON.stringify(src)} + '/index.js');
`;

test('diagnostics need an admin and the install routes are gone', async () => {
  const child = spawn(process.execPath, ['-e', boot], {
    env: { ...process.env, JWT_SECRET: SECRET, RESEND_API_KEY: '' },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  try {
    const port = await new Promise((resolve, reject) => {
      child.once('message', resolve);
      child.once('exit', (code) => reject(new Error(`API exited with ${code}`)));
    });
    const get = async (url, id) => (await fetch(`http://127.0.0.1:${port}${url}`, id ? { headers: { Authorization: `Bearer ${jwt.sign({ id }, SECRET)}` } } : {}));

    for (const url of ['/api/diag', '/api/db-health', '/api/crash', '/api/email-health', '/API/Crash/']) {
      assert.equal((await get(url)).status, 401, `${url} signed out`);
      assert.equal((await get(url, 2)).status, 403, `${url} as a client`);
      assert.equal((await get(url, 1)).status, 200, `${url} as an admin`);
    }
    for (const url of ['/api/install', '/api/install-log', '/install-log']) {
      assert.equal((await get(url, 1)).status, 404, url);
    }
    const health = await get('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(Object.keys(await health.json()).sort(), ['booted_at', 'message', 'status']);
  } finally {
    child.kill();
  }
});
