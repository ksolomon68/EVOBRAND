const test = require('node:test');
const assert = require('node:assert/strict');
const { createContractBilling, depositPercent, depositAmount } = require('../src/utils/contractBilling');

test('deposit share comes from depositPct, else from the payment schedule wording', () => {
  assert.equal(depositPercent({ project: { fee: 5000, depositPct: 40 } }), 40);
  assert.equal(depositPercent({ project: { fee: 5000, depositPct: '0' } }), 0);
  assert.equal(depositPercent({ project: { fee: 5000, depositPct: 140 } }), 100);
  assert.equal(depositPercent({ project: { payment: '50% upfront, 50% on delivery' } }), 50);
  assert.equal(depositPercent({ project: { payment: '33% upfront, 33% at midpoint, 33% on delivery' } }), 33);
  assert.equal(depositPercent({ project: { payment: '25% deposit' } }), 25);
  assert.equal(depositPercent({ project: { payment: 'Net 30 upon delivery' } }), 0);
  assert.equal(depositPercent({ project: { payment: 'Monthly retainer' } }), 100);
  assert.equal(depositPercent({ agreementType: 'uploaded', project: { fee: 1200 } }), 100);
  assert.equal(depositAmount({ project: { fee: 5000, payment: '33% upfront' } }), 1650);
  assert.equal(depositAmount({ project: { fee: 999.99, depositPct: 50 } }), 500);
});

// In-memory stand-ins for MySQL and Stripe, covering only the queries the
// billing module makes.
function fakes(contract) {
  const invoices = [];
  const contracts = new Map([[contract.id, { ...contract }]]);
  const pool = {
    async query(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();
      if (/^(CREATE TABLE|ALTER TABLE)/.test(q)) return [{}];
      if (q.startsWith('SELECT * FROM contracts WHERE id = ?')) return [[contracts.get(Number(params[0]))].filter(Boolean)];
      if (q.startsWith('SELECT payment_status, contract_data FROM contracts')) return [[contracts.get(Number(params[0]))].filter(Boolean)];
      if (q.startsWith('SELECT title, client_email, client_user_id FROM contracts')) return [[contracts.get(Number(params[0]))].filter(Boolean)];
      if (q.startsWith('UPDATE contracts SET payment_status = ?')) { contracts.get(Number(params[1])).payment_status = params[0]; return [{ affectedRows: 1 }]; }
      if (q.startsWith('SELECT id, kind, amount_cents')) return [invoices.filter(i => i.contract_id === Number(params[0]))];
      if (q.startsWith("SELECT stripe_invoice_id FROM contract_invoices")) return [invoices.filter(i => i.contract_id === Number(params[0]) && i.status === 'open')];
      if (q.startsWith('INSERT INTO contract_invoices')) {
        const [contract_id, kind, amount_cents, stripe_invoice_id, number, hosted_url] = q.includes("'open', ?, ?, ?, ?, NULL)")
          ? [params[0], params[1], params[2], params[3], params[4], params[5]]
          : params;
        if (!invoices.some(i => i.stripe_invoice_id === stripe_invoice_id)) {
          invoices.push({ id: invoices.length + 1, contract_id: Number(contract_id), kind, amount_cents, status: 'open', stripe_invoice_id, number, hosted_url });
        }
        return [{ affectedRows: 1 }];
      }
      if (q.startsWith("UPDATE contract_invoices SET status = 'paid'")) {
        const inv = invoices.find(i => i.stripe_invoice_id === params[0] && i.status !== 'paid');
        if (inv) inv.status = 'paid';
        return [{ affectedRows: inv ? 1 : 0 }];
      }
      if (q.startsWith("UPDATE contract_invoices SET status = 'void'")) {
        for (const i of invoices) if (i.stripe_invoice_id === params[0]) i.status = 'void';
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Unexpected query: ${q}`);
    },
  };
  const calls = [];
  let n = 0;
  const stripe = {
    customers: {
      list: async () => ({ data: [] }),
      create: async (p) => { calls.push(['customer', p]); return { id: 'cus_1' }; },
    },
    invoices: {
      create: async (p) => { calls.push(['invoice', p]); n += 1; return { id: `in_${n}` }; },
      finalizeInvoice: async (id) => { calls.push(['finalize', id]); return { id }; },
      sendInvoice: async (id) => { calls.push(['send', id]); return { id, number: `EVO-000${n}`, hosted_invoice_url: `https://pay.example/${id}`, invoice_pdf: null }; },
      voidInvoice: async (id) => { calls.push(['void', id]); return { id }; },
    },
    invoiceItems: { create: async (p) => { calls.push(['item', p]); return { id: 'ii_1' }; } },
  };
  const notes = [];
  const billing = createContractBilling({
    pool, stripe,
    createNotification: async (...a) => notes.push(a),
    notifyAdmins: async (...a) => notes.push(a),
    log: { error() {}, info() {} },
  });
  return { billing, invoices, contracts, calls, notes };
}

const signed = (data, extra = {}) => ({
  id: 7, title: 'Website build', status: 'signed', payment_status: 'unpaid',
  client_email: 'client@example.com', client_user_id: 3, contract_data: JSON.stringify(data), ...extra,
});

test('signing sends a deposit invoice, then the final invoice bills only the balance', async () => {
  const { billing, invoices, contracts, calls } = fakes(signed({ project: { fee: 5000, payment: '50% upfront, 50% on delivery' } }));

  const first = await billing.sendInvoiceOnSigning(7);
  assert.equal(first.sent, true);
  assert.equal(first.invoice.kind, 'deposit');
  assert.equal(first.invoice.amount, 2500);
  const item = calls.find(c => c[0] === 'item')[1];
  assert.equal(item.amount, 250000);
  assert.equal(item.invoice, 'in_1');
  const inv = calls.find(c => c[0] === 'invoice')[1];
  assert.equal(inv.collection_method, 'send_invoice');
  assert.equal(inv.pending_invoice_items_behavior, 'exclude');
  assert.deepEqual(inv.metadata, { type: 'contract', id: '7', kind: 'deposit' });
  assert.ok(calls.some(c => c[0] === 'send'));

  // An open invoice blocks a second one.
  assert.equal((await billing.sendInvoice(7)).sent, false);

  // Stripe reports the deposit paid.
  const paid = await billing.applyInvoiceEvent('invoice.paid', { id: 'in_1', metadata: { type: 'contract', id: '7', kind: 'deposit' }, amount_paid: 250000 });
  assert.deepEqual(paid, { contractId: 7, status: 'partial' });
  assert.equal(contracts.get(7).payment_status, 'partial');
  // The same event again changes nothing.
  assert.equal(await billing.applyInvoiceEvent('invoice.paid', { id: 'in_1', metadata: { type: 'contract', id: '7', kind: 'deposit' }, amount_paid: 250000 }), null);

  const final = await billing.sendInvoice(7);
  assert.equal(final.invoice.kind, 'final');
  assert.equal(final.invoice.amount, 2500);
  await billing.applyInvoiceEvent('invoice.paid', { id: 'in_2', metadata: { type: 'contract', id: '7', kind: 'final' }, amount_paid: 250000 });
  assert.equal(contracts.get(7).payment_status, 'paid');
  assert.equal(invoices.length, 2);
  assert.equal((await billing.sendInvoice(7)).sent, false);
});

test('a 100% schedule invoices the whole fee; Net 30 sends nothing at signing but can be billed later', async () => {
  const full = fakes(signed({ agreementType: 'uploaded', project: { fee: 1200 } }));
  const out = await full.billing.sendInvoiceOnSigning(7);
  assert.equal(out.invoice.kind, 'final');
  assert.equal(out.invoice.amount, 1200);

  const net = fakes(signed({ project: { fee: 3000, payment: 'Net 30 upon delivery' } }));
  const atSigning = await net.billing.sendInvoiceOnSigning(7);
  assert.equal(atSigning.sent, false);
  assert.equal(net.calls.length, 0);
  const later = await net.billing.sendInvoice(7);
  assert.equal(later.invoice.amount, 3000);
});

test('no invoice for NDAs, unsigned contracts, missing emails or no Stripe key', async () => {
  assert.equal((await fakes(signed({ agreementType: 'mutual-nda' })).billing.sendInvoiceOnSigning(7)).sent, false);
  assert.equal((await fakes(signed({ project: { fee: 900 } }, { status: 'sent' })).billing.sendInvoiceOnSigning(7)).sent, false);
  assert.equal((await fakes(signed({ project: { fee: 900 } }, { client_email: '' })).billing.sendInvoiceOnSigning(7)).sent, false);
  const noStripe = createContractBilling({ pool: { query: async () => [[]] }, stripe: null });
  assert.deepEqual(await noStripe.sendInvoiceOnSigning(7), { sent: false, reason: 'Stripe is not configured' });
});

test('a deposit recorded by hand counts toward the balance', async () => {
  const { billing } = fakes(signed({ project: { fee: 4000, payment: '50% upfront' }, deposit: { amount: 1000 } }, { payment_status: 'partial' }));
  const out = await billing.sendInvoice(7);
  assert.equal(out.invoice.kind, 'final');
  assert.equal(out.invoice.amount, 3000);
});

test('a Stripe failure on signing is reported, not thrown', async () => {
  const broken = createContractBilling({
    pool: { query: async (sql, p) => (/^SELECT \* FROM contracts/.test(sql) ? [[signed({ project: { fee: 2000, depositPct: 50 } })]] : /SELECT id, kind/.test(sql) ? [[]] : [{}]) },
    stripe: { customers: { list: async () => { throw new Error('Stripe down'); } } },
    log: { error() {}, info() {} },
  });
  const out = await broken.sendInvoiceOnSigning(7);
  assert.equal(out.sent, false);
  assert.equal(out.error, 'Stripe down');
});

test('voiding open invoices marks them void and ignores other contracts\' events', async () => {
  const { billing, invoices, calls } = fakes(signed({ project: { fee: 1000, depositPct: 50 } }));
  await billing.sendInvoice(7);
  assert.equal(await billing.voidOpenInvoices(7), 1);
  assert.equal(invoices[0].status, 'void');
  assert.ok(calls.some(c => c[0] === 'void'));
  assert.equal(await billing.applyInvoiceEvent('invoice.paid', { id: 'in_x', metadata: {} }), null);
});

test('deposit and final invoices use billing contact and carry check instructions in the Stripe memo', async () => {
  const { billing, calls, contracts } = fakes(signed({
    project: { fee: 2000, depositPct: 50 },
    delivery: { billingEmail: 'accounting@example.com', copies: ['review@example.com'] },
  }));
  await billing.sendInvoiceOnSigning(7);
  await billing.applyInvoiceEvent('invoice.paid', {
    id: 'in_1', metadata: { type: 'contract', id: '7', kind: 'deposit' }, amount_paid: 100000,
  });
  await billing.sendInvoice(7);
  assert.deepEqual(calls.filter(([k]) => k === 'customer').map(([, p]) => p.email),
    ['accounting@example.com', 'accounting@example.com']);
  assert.equal(contracts.get(7).client_email, 'client@example.com');
  const drafts = calls.filter(([k]) => k === 'invoice');
  assert.equal(drafts.length, 2);
  for (const [, params] of drafts) {
    assert.match(params.description, /payable to EVOBRAND Concepts LLC and mail to 144 Howe Circle, Italy, TX 76651/);
    assert.match(params.description, /invoice number on the memo line/);
  }
});

test('legacy full invoices default to signer and include the check option', async () => {
  const { billing, calls } = fakes(signed({ project: { fee: 1000, depositPct: 100 } }));
  assert.equal((await billing.sendInvoiceOnSigning(7)).sent, true);
  assert.equal(calls.find(([k]) => k === 'customer')[1].email, 'client@example.com');
  assert.match(calls.find(([k]) => k === 'invoice')[1].description, /Pay by check/);
});

test('imported kickoff and due date reach the Stripe draft', async () => {
  const { billing, calls } = fakes(signed({ project: { fee: 5000, depositPct: 40, invoiceDays: 14 } }));
  const result = await billing.sendInvoiceOnSigning(7);
  assert.equal(result.invoice.amount, 2000);
  assert.equal(calls.find(([key]) => key === 'invoice')[1].days_until_due, 14);
});
