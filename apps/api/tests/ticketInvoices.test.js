const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { ticketInvoices } = require('../src/utils/ticketInvoices');

const owner = { id: 7, admin: false };
const admin = { id: 1, admin: true };
const close = { status: 'closed' };

// Exercise the real queries against an isolated database. Translate only the
// MySQL lock and time expressions, and expose mysql2's result shapes.
function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT);
    INSERT INTO users VALUES (7, 'Sam & Lee', 'test@example.com');
    CREATE TABLE support_tickets (id INTEGER PRIMARY KEY, user_id INTEGER, subject TEXT,
      status TEXT, priority TEXT, quoted_price NUMERIC, is_paid INTEGER, plan_covered INTEGER, ticket_type TEXT);
    INSERT INTO support_tickets VALUES (12, 7, '<Fix> & review', 'open', 'normal', 85, 0, 0, 'standard');
    CREATE TABLE ticket_invoices (ticket_id INTEGER PRIMARY KEY, amount NUMERIC,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, sent_at TEXT, attempts INTEGER DEFAULT 0,
      next_attempt TEXT DEFAULT CURRENT_TIMESTAMP);
  `);
  const pool = {
    getConnection: async () => pool,
    beginTransaction: () => db.exec('BEGIN'),
    commit: () => db.exec('COMMIT'),
    rollback: () => db.exec('ROLLBACK'),
    release() {},
    async query(sql, args = []) {
      const stmt = db.prepare(sql.replace(' FOR UPDATE', '')
        .replace('DATE_ADD(NOW(), INTERVAL 5 MINUTE)', "datetime('now','+5 minutes')")
        .replaceAll('NOW()', 'CURRENT_TIMESTAMP'));
      return [stmt.columns().length ? stmt.all(...args) : { affectedRows: stmt.run(...args).changes }];
    },
  };
  const messages = [], alerts = [];
  const invoices = ticketInvoices({
    pool,
    sendEmail: async message => {
      if (db.isTransaction) throw Error('Sent before commit');
      messages.push(message);
    },
    notifyAdmins: async (...args) => alerts.push(args),
  });
  return { db, pool, invoices, messages, alerts };
}

test('admin closes with a new quote, one email even with competing delivery and repeated closure', async t => {
  const { invoices, messages } = fixture(t);
  assert.equal((await invoices.update(12, admin, { ...close, quoted_price: '102.50' })).queued, true);
  await Promise.all([invoices.deliver(12), invoices.deliver(12), invoices.retry()]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, 'test@example.com');
  assert.match(messages[0].subject, /SUP-12.*\$102\.50 USD/);
  assert.match(messages[0].html, /&lt;Fix&gt; &amp; review/);
  assert.match(messages[0].html, /client-portal#my-tickets/);
  assert.equal((await invoices.update(12, owner, close)).queued, false);
  await invoices.update(12, admin, { status: 'open' });
  assert.equal((await invoices.update(12, owner, close)).queued, false);
});

test('only owner or admin can close, resolved alone does not invoice', async t => {
  const { invoices, messages } = fixture(t);
  assert.equal((await invoices.update(12, { id: 8 }, close)).error, 403);
  assert.equal((await invoices.update(99, owner, close)).error, 404);
  assert.equal((await invoices.update(12, admin, { status: 'resolved' })).queued, false);
  assert.equal((await invoices.update(12, owner, close)).queued, true);
  await invoices.deliver(12);
  assert.match(messages[0].subject, /\$85\.00/);
});

for (const condition of ['is_paid=1', 'plan_covered=1', "ticket_type='plan_covered'", 'quoted_price=0', 'quoted_price=NULL', "status='closed'"]) {
  test('no invoice when ' + condition, async t => {
    const { db, invoices, messages } = fixture(t);
    db.exec('UPDATE support_tickets SET ' + condition);
    assert.equal((await invoices.update(12, owner, close)).queued, false);
    await invoices.retry();
    assert.equal(messages.length, 0);
  });
}

test('failed send is retried after the lease expires', async t => {
  const { db, pool, invoices, messages } = fixture(t);
  const failing = ticketInvoices({ pool, sendEmail: async () => { throw Error('mock mail outage'); } });
  await failing.update(12, owner, close);
  await failing.deliver(12);
  await invoices.retry();
  assert.equal(messages.length, 0);
  db.exec('UPDATE ticket_invoices SET next_attempt=CURRENT_TIMESTAMP');
  await invoices.retry();
  assert.equal(messages.length, 1);
});

test('payment before retry cancels delivery', async t => {
  const { invoices, messages } = fixture(t);
  await invoices.update(12, owner, close);
  await invoices.update(12, admin, { is_paid: 1 });
  await invoices.retry();
  assert.equal(messages.length, 0);
});

test('queue insert failure rolls back ticket closure', async t => {
  const { db, invoices } = fixture(t);
  db.exec('DROP TABLE ticket_invoices');
  await assert.rejects(invoices.update(12, owner, close));
  assert.equal(db.prepare('SELECT status FROM support_tickets').get().status, 'open');
});

test('both HTTP endpoints email the client before responding and retain the admin notice', async t => {
  const { db, pool, messages } = fixture(t);
  db.exec("ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0; INSERT INTO users VALUES (1, 'Admin', 'admin@example.com', 1)");
  const express = require('express');
  const app = express();
  app.use(express.json());
  const stubs = {
    '../src/db/connection': pool,
    '../src/middleware/auth': { authenticateToken(req, res, next) {
      req.user = { id: req.method === 'PUT' ? 1 : 7 };
      next();
    } },
    '../src/utils/crmHelpers': {},
    '../src/utils/notifications': { createNotification: async () => {}, notifyAdmins: async () => {} },
    '../src/utils/mailer': { sendEmail: async message => messages.push(message) },
  };
  for (const [name, exports] of Object.entries(stubs)) {
    const key = require.resolve(name);
    const previous = require.cache[key];
    require.cache[key] = { exports, loaded: true };
    t.after(() => { if (previous) require.cache[key] = previous; else delete require.cache[key]; });
  }
  app.use(require('../src/routes/support'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/tickets/12';
  for (const method of ['PUT', 'POST']) {
    db.exec("DELETE FROM ticket_invoices; UPDATE support_tickets SET status='open'");
    messages.length = 0;
    const response = await fetch(url + (method === 'POST' ? '/close' : ''), {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(close),
    });
    assert.equal(response.status, 200);
    assert.equal(messages.length, 2);
    assert.equal(messages[0].to, 'test@example.com');
    assert.match(messages[0].subject, /invoice SUP-12/);
    assert.equal(messages[1].to, process.env.ADMIN_EMAIL || 'ks@evobrand.net');
  }
});
