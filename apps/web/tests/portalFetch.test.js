import test from 'node:test';
import assert from 'node:assert/strict';
import { portalFetch } from '../src/lib/portalFetch.js';

for (const [status, error, current, expires] of [
  [403, 'Invalid token', 'old', true],
  [401, 'Access denied', 'old', true],
  [403, 'Admin access required', 'old', false],
  [502, 'Google Calendar events could not be loaded', 'old', false],
  [403, 'Invalid token', 'new', false],
]) {
  test(status + ' ' + error + ' with ' + current + ' session', async t => {
    let token = current;
    let redirects = 0;
    const window = new EventTarget();
    window.addEventListener('evobrand:session-expired', () => redirects++);
    const storage = {
      getItem: key => key === 'evobrand_token' ? token : null,
      removeItem: key => { assert.equal(key, 'evobrand_token'); token = null; },
    };
    for (const [key, value] of Object.entries({ window, localStorage: storage })) {
      const original = Object.getOwnPropertyDescriptor(globalThis, key);
      Object.defineProperty(globalThis, key, { configurable: true, value });
      t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
    }
    t.mock.method(globalThis, 'fetch', async () => Response.json({ error }, { status }));
    const result = await portalFetch('/api/scheduler/calendar-events', {
      headers: { Authorization: 'Bearer old' },
    });
    assert.deepEqual(await result.json(), { error });
    assert.equal(token, expires ? null : current);
    assert.equal(redirects, Number(expires));
  });
}
