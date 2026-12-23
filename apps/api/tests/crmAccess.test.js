const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'crm-access-test-secret';
const calls = [];
const id = require.resolve('../src/db/connection');
require.cache[id] = { id, filename: id, loaded: true, exports: { query: async (sql, args) => {
  if (/SELECT is_admin FROM users/.test(sql)) return [[{ is_admin: args[0] === 1 ? 1 : 0 }]];
  calls.push(sql);
  if (/SELECT html_content FROM crm_campaigns/.test(sql)) return [[{ html_content: '<a href="https://example.com/a">A</a>' }]];
  return [[]];
} } };
const router = require('../src/routes/crm');

test('every CRM route except email tracking needs an admin', async () => {
  const app = express();
  app.use(express.json());
  app.use('/crm', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const request = (method, url, user) => fetch(`http://127.0.0.1:${server.address().port}/crm${url}`, {
    method, redirect: 'manual',
    headers: user ? { Authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}` } : {},
  });
  try {
    await new Promise(resolve => setTimeout(resolve, 50)); // let the startup list migration finish
    calls.length = 0;
    const routes = router.stack.filter(l => l.route).flatMap(l => Object.keys(l.route.methods).map(m => [m.toUpperCase(), l.route.path]));
    const guarded = routes.filter(([, p]) => !p.startsWith('/track/'));
    assert.ok(guarded.length >= 13);
    for (const [method, p] of guarded) {
      assert.equal((await request(method, p.replace(':id', '1'))).status, 401, `${method} ${p} signed out`);
      assert.equal((await request(method, p.replace(':id', '1'), 2)).status, 403, `${method} ${p} as a client`);
    }
    assert.deepEqual(calls, [], 'refused requests never reach CRM data');

    assert.equal((await request('GET', '/contacts', 1)).status, 200);
    const pixel = await request('GET', '/track/open?cid=1');
    assert.equal(pixel.status, 200);
    assert.equal(pixel.headers.get('content-type'), 'image/gif');
    const click = await request('GET', '/track/click?cid=1&url=https%3A%2F%2Fexample.com%2Fa');
    assert.equal(click.status, 302);
    assert.equal(click.headers.get('location'), 'https://example.com/a');
    for (const query of ['cid=1&url=https%3A%2F%2Fevil.example%2F', 'url=https%3A%2F%2Fexample.com%2Fa', 'url=https%3A%2F%2Fevobrand.net.evil.example%2F']) {
      const refused = await request('GET', `/track/click?${query}`);
      assert.equal(refused.headers.get('location'), process.env.SITE_URL || 'https://evobrand.net', query);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
