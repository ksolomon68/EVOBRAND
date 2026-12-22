const { checkInstructions } = require('./contractDelivery');
// Contract billing: Stripe invoices sent from contracts.
//
// When a client signs (in the portal, or when an admin marks a contract
// signed), the deposit invoice goes out at once. Stripe emails it with a pay
// link and a PDF, and chases it with its own reminders. An admin sends the
// final invoice for the balance later. Stripe's invoice.paid webhook marks
// each invoice paid and moves the contract to 'partial' or 'paid'.
//
// Invoices are kept in contract_invoices, one row per Stripe invoice, so a
// contract has at most one deposit and one final invoice that is not void.

const VALID_KINDS = ['deposit', 'final'];

const money = (n) => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const toCents = (n) => Math.round(Number(n) * 100);

function parseData(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') { try { return JSON.parse(raw) || {}; } catch { return {}; } }
  return raw;
}

function contractFee(data) {
  const fee = Number(data?.project?.fee);
  return Number.isFinite(fee) && fee > 0 ? fee : 0;
}

// Share of the fee invoiced at signing, 0-100. An explicit depositPct on the
// contract wins. Older contracts only have the payment schedule text, so read
// "50% upfront" style wording from it; "Net 30" means nothing is due at
// signing; anything else (or an uploaded contract with just a fee) bills the
// whole fee, which is what portal checkout charged before.
function depositPercent(data) {
  const p = data?.project || {};
  if (p.depositPct !== undefined && p.depositPct !== null && p.depositPct !== '') {
    const n = Number(p.depositPct);
    if (Number.isFinite(n)) return Math.min(100, Math.max(0, n));
  }
  const text = String(p.payment || '');
  const m = text.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*(?:up\s*-?\s*front|deposit|(?:due\s+)?(?:at|on|upon)\s+signing)/i);
  if (m) return Math.min(100, Number(m[1]));
  if (/\bnet\s*\d+/i.test(text)) return 0;
  return 100;
}

// Dollar amount due at signing, rounded to the cent. 33% of $5,000 is $1,650.
function depositAmount(data) {
  return Math.round(contractFee(data) * depositPercent(data)) / 100;
}

function createContractBilling({ pool, stripe, sendEmail, getEmailTemplate, notifyAdmins, createNotification, log = console } = {}) {
  const from = () => `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`;
  const adminEmail = () => process.env.ADMIN_EMAIL || 'ks@evobrand.net';
  const daysUntilDue = () => {
    const n = parseInt(process.env.INVOICE_DAYS_UNTIL_DUE, 10);
    return Number.isFinite(n) && n >= 0 ? n : 7;
  };

  let ready;
  function ensureTable() {
    if (!ready) {
      ready = (async () => {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS contract_invoices (
            id INT AUTO_INCREMENT PRIMARY KEY,
            contract_id INT NOT NULL,
            kind ENUM('deposit','final') NOT NULL,
            amount_cents INT NOT NULL,
            status ENUM('open','paid','void') NOT NULL DEFAULT 'open',
            stripe_invoice_id VARCHAR(255) UNIQUE,
            number VARCHAR(64),
            hosted_url TEXT,
            pdf_url TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            paid_at TIMESTAMP NULL,
            INDEX idx_contract_invoices_contract (contract_id)
          )
        `);
        try {
          await pool.query("ALTER TABLE contracts MODIFY COLUMN payment_status ENUM('unpaid','partial','paid') DEFAULT 'unpaid'");
        } catch (e) { /* contracts table not created yet; contracts.js adds the column */ }
      })().catch((err) => { ready = null; throw err; });
    }
    return ready;
  }

  async function listInvoices(contractId) {
    await ensureTable();
    const [rows] = await pool.query(
      'SELECT id, kind, amount_cents, status, number, hosted_url, pdf_url, created_at, paid_at FROM contract_invoices WHERE contract_id = ? ORDER BY id',
      [contractId]
    );
    return rows.map((r) => ({ ...r, amount: r.amount_cents / 100 }));
  }

  // Money already received for a contract: paid Stripe invoices plus a deposit
  // an admin recorded by hand (check, Zelle...).
  function paidCents(data, invoices) {
    const viaInvoices = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount_cents, 0);
    const manual = data?.deposit?.amount ? toCents(data.deposit.amount) : 0;
    return viaInvoices + manual;
  }

  // What the next invoice for this contract should be, or { reason } when
  // there is none. atSigning: only what the payment schedule bills at signing.
  function planNext(contract, invoices, { atSigning = false } = {}) {
    const data = parseData(contract.contract_data);
    if (data.agreementType === 'mutual-nda') return { reason: 'NDAs have no fee' };
    const feeCents = toCents(contractFee(data));
    if (!feeCents) return { reason: 'This contract has no fee' };
    if (contract.payment_status === 'paid' && !data.deposit) return { reason: 'This contract is already paid' };
    if (invoices.some((i) => i.status === 'open')) return { reason: 'An invoice is already open for this contract' };

    const balance = feeCents - paidCents(data, invoices);
    if (balance < 50) return { reason: 'Nothing is left to bill' };

    const hasDeposit = invoices.some((i) => i.kind === 'deposit' && i.status !== 'void') || !!data.deposit;
    if (!hasDeposit) {
      const dep = toCents(depositAmount(data));
      if (dep >= 50 && dep < feeCents) return { kind: 'deposit', amountCents: dep, pct: depositPercent(data) };
      if (dep >= feeCents) return { kind: 'final', amountCents: balance, full: true };
      if (atSigning) return { reason: 'Nothing is due at signing on this payment schedule' };
      return { kind: 'final', amountCents: balance, full: balance === feeCents };
    }
    if (invoices.some((i) => i.kind === 'final' && i.status !== 'void')) return { reason: 'The final invoice has already been sent' };
    return { kind: 'final', amountCents: balance };
  }

  async function findOrCreateCustomer(email, name) {
    const found = await stripe.customers.list({ email, limit: 1 });
    if (found.data.length) return found.data[0].id;
    const created = await stripe.customers.create({ email, ...(name ? { name } : {}), metadata: { source: 'evobrand-contracts' } });
    return created.id;
  }

  // Create, finalize and email one Stripe invoice for a contract. Returns
  // { sent: true, invoice } or { sent: false, reason }.
  async function sendInvoice(contractId, { kind: wantKind, atSigning = false } = {}) {
    if (!stripe) return { sent: false, reason: 'Stripe is not configured' };
    await ensureTable();
    const [rows] = await pool.query('SELECT * FROM contracts WHERE id = ?', [contractId]);
    const contract = rows[0];
    if (!contract) return { sent: false, reason: 'Contract not found' };
    if (contract.status !== 'signed') return { sent: false, reason: 'The contract is not signed yet' };
    if (!contract.client_email || !contract.client_email.includes('@')) return { sent: false, reason: 'The contract has no client email' };

    const invoices = await listInvoices(contractId);
    const plan = planNext(contract, invoices, { atSigning });
    if (!plan.kind) return { sent: false, reason: plan.reason };
    if (wantKind && VALID_KINDS.includes(wantKind) && wantKind !== plan.kind) {
      return { sent: false, reason: `The next invoice for this contract is the ${plan.kind} invoice` };
    }

    const data = parseData(contract.contract_data);
    const client = data.clientInfo || {};
    const label = plan.kind === 'deposit'
      ? `Deposit (${plan.pct}%): ${contract.title}`
      : plan.full ? contract.title : `Final balance: ${contract.title}`;

    const billingEmail = data.delivery?.billingEmail || contract.client_email;
    const customer = await findOrCreateCustomer(billingEmail, client.companyName || client.repName || '');
    const metadata = { type: 'contract', id: String(contractId), kind: plan.kind };
    // Same contract, kind and amount within Stripe's 24h idempotency window
    // returns the same invoice instead of a second one.
    const idem = `contract-${contractId}-${plan.kind}-${plan.amountCents}-${invoices.length}`;

    const draft = await stripe.invoices.create({
      customer,
      collection_method: 'send_invoice',
      days_until_due: Number.isInteger(data.project?.invoiceDays) && data.project.invoiceDays > 0 && data.project.invoiceDays <= 999
        ? data.project.invoiceDays : daysUntilDue(),
      pending_invoice_items_behavior: 'exclude',
      auto_advance: false,
      description: `EVOBRAND Concepts LLC: ${contract.title}\n\n${checkInstructions}`,
      metadata,
    }, { idempotencyKey: `${idem}-inv` });
    await stripe.invoiceItems.create({
      customer,
      invoice: draft.id,
      amount: plan.amountCents,
      currency: 'usd',
      description: label,
      metadata,
    }, { idempotencyKey: `${idem}-item` });
    await stripe.invoices.finalizeInvoice(draft.id, {}, { idempotencyKey: `${idem}-fin` });
    const sent = await stripe.invoices.sendInvoice(draft.id, {}, { idempotencyKey: `${idem}-send` });

    await pool.query(
      `INSERT INTO contract_invoices (contract_id, kind, amount_cents, status, stripe_invoice_id, number, hosted_url, pdf_url)
       VALUES (?, ?, ?, 'open', ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE number = VALUES(number), hosted_url = VALUES(hosted_url), pdf_url = VALUES(pdf_url)`,
      [contractId, plan.kind, plan.amountCents, sent.id, sent.number || null, sent.hosted_invoice_url || null, sent.invoice_pdf || null]
    );

    const amount = money(plan.amountCents / 100);
    const what = plan.kind === 'deposit' ? 'deposit invoice' : plan.full ? 'invoice' : 'final invoice';
    if (createNotification && contract.client_user_id) {
      await createNotification(contract.client_user_id, 'Invoice sent', `Your ${what} for "${contract.title}" (${amount}) is ready. Pay online from your contracts page or by mailed check.`, '/client-portal', 'contract').catch(() => {});
    }
    if (sendEmail && getEmailTemplate) {
      sendEmail({
        from: from(),
        to: adminEmail(),
        subject: `Invoice Sent: ${contract.title}`,
        html: getEmailTemplate('Invoice Sent', `<p>Stripe emailed the ${what} for <strong>${contract.title}</strong> to <strong>${billingEmail}</strong>.</p>
          <p><strong>Amount:</strong> ${amount}${sent.number ? `<br><strong>Invoice:</strong> ${sent.number}` : ''}</p>
          ${sent.hosted_invoice_url ? `<p><a href="${sent.hosted_invoice_url}" style="color:#22c8e5;font-weight:bold;text-decoration:none;">View the invoice</a></p>` : ''}`),
      }).catch((err) => log.error('Invoice-sent admin email failed:', err));
    }

    return { sent: true, invoice: { kind: plan.kind, amount: plan.amountCents / 100, number: sent.number, hostedUrl: sent.hosted_invoice_url } };
  }

  // Never throws: signing must succeed even when Stripe is down. Problems are
  // logged and emailed to the admin, who can send the invoice by hand.
  async function sendInvoiceOnSigning(contractId) {
    try {
      const out = await sendInvoice(contractId, { atSigning: true });
      if (!out.sent) log.info?.(`No invoice sent on signing for contract ${contractId}: ${out.reason}`);
      return out;
    } catch (err) {
      log.error(`Could not send the invoice for contract ${contractId}:`, err);
      if (sendEmail && getEmailTemplate) {
        sendEmail({
          from: from(),
          to: adminEmail(),
          subject: `Invoice NOT sent for contract #${contractId}`,
          html: getEmailTemplate('Invoice Not Sent', `<p>Contract #${contractId} was signed, but Stripe would not create its invoice:</p>
            <p><code>${String(err.message || err).replace(/</g, '&lt;')}</code></p>
            <p>Send it from Contracts in the admin portal once the problem is fixed.</p>`),
        }).catch(() => {});
      }
      return { sent: false, reason: 'Stripe error', error: err.message };
    }
  }

  // Bring the contract's payment_status in line with what has been paid.
  async function refreshPaymentStatus(contractId) {
    const [rows] = await pool.query('SELECT payment_status, contract_data FROM contracts WHERE id = ?', [contractId]);
    if (!rows[0]) return null;
    const data = parseData(rows[0].contract_data);
    const invoices = await listInvoices(contractId);
    const feeCents = toCents(contractFee(data));
    const paid = paidCents(data, invoices);
    let status = rows[0].payment_status || 'unpaid';
    if (feeCents && paid >= feeCents - 50) status = 'paid';
    else if (paid > 0) status = 'partial';
    if (status !== rows[0].payment_status) {
      await pool.query('UPDATE contracts SET payment_status = ? WHERE id = ?', [status, contractId]);
    }
    return status;
  }

  // Handle a Stripe invoice event (invoice.paid, invoice.voided,
  // invoice.marked_uncollectible). Only invoices this module created, which
  // carry type=contract metadata, are touched. Safe to repeat.
  async function applyInvoiceEvent(type, inv) {
    if (inv?.metadata?.type !== 'contract') return null;
    const contractId = Number(inv.metadata.id);
    if (!contractId) return null;
    await ensureTable();

    if (type === 'invoice.voided' || type === 'invoice.marked_uncollectible') {
      await pool.query("UPDATE contract_invoices SET status = 'void' WHERE stripe_invoice_id = ? AND status = 'open'", [inv.id]);
      return { contractId, status: 'void' };
    }
    if (type !== 'invoice.paid') return null;

    const kind = VALID_KINDS.includes(inv.metadata.kind) ? inv.metadata.kind : 'final';
    const amountCents = typeof inv.amount_paid === 'number' && inv.amount_paid > 0 ? inv.amount_paid : inv.total;
    // An invoice sent from Stripe's dashboard with this metadata, or one whose
    // row was lost, is still recorded.
    await pool.query(
      `INSERT INTO contract_invoices (contract_id, kind, amount_cents, status, stripe_invoice_id, number, hosted_url, pdf_url, paid_at)
       VALUES (?, ?, ?, 'open', ?, ?, ?, ?, NULL)
       ON DUPLICATE KEY UPDATE id = id`,
      [contractId, kind, amountCents || 0, inv.id, inv.number || null, inv.hosted_invoice_url || null, inv.invoice_pdf || null]
    );
    const [res] = await pool.query(
      "UPDATE contract_invoices SET status = 'paid', paid_at = NOW() WHERE stripe_invoice_id = ? AND status <> 'paid'",
      [inv.id]
    );
    if (!res.affectedRows) return null; // already recorded

    const status = await refreshPaymentStatus(contractId);
    const [rows] = await pool.query('SELECT title, client_email, client_user_id FROM contracts WHERE id = ?', [contractId]);
    const c = rows[0] || {};
    const title = c.title || `Contract #${contractId}`;
    const amount = money((amountCents || 0) / 100);
    const what = kind === 'deposit' ? 'deposit' : 'payment';
    if (notifyAdmins) await notifyAdmins('Contract Payment Received', `${c.client_email || 'A client'} paid the ${amount} ${what} invoice for "${title}".`, '/client-portal', 'contract').catch(() => {});
    if (createNotification && c.client_user_id) {
      await createNotification(c.client_user_id, 'Payment received', `Thank you. Your ${amount} ${what} for "${title}" has been received.`, '/client-portal', 'contract').catch(() => {});
    }
    if (sendEmail && getEmailTemplate) {
      sendEmail({
        from: from(),
        to: adminEmail(),
        subject: `Invoice Paid: ${title}`,
        html: getEmailTemplate('Invoice Paid', `<p><strong>${c.client_email || 'A client'}</strong> paid the ${amount} ${what} invoice${inv.number ? ` (${inv.number})` : ''} for <strong>${title}</strong>.</p>
          <p>The contract is now marked <strong>${status === 'paid' ? 'Paid' : 'Deposit paid'}</strong> in the client portal.</p>`),
      }).catch((err) => log.error('Invoice-paid admin email failed:', err));
    }
    return { contractId, status };
  }

  // Void a contract's open invoices (an admin recorded payment another way),
  // so Stripe stops sending the client reminders.
  async function voidOpenInvoices(contractId) {
    if (!stripe) return 0;
    await ensureTable();
    const [rows] = await pool.query("SELECT stripe_invoice_id FROM contract_invoices WHERE contract_id = ? AND status = 'open'", [contractId]);
    let voided = 0;
    for (const r of rows) {
      try {
        await stripe.invoices.voidInvoice(r.stripe_invoice_id);
        voided += 1;
      } catch (err) {
        log.error(`Could not void Stripe invoice ${r.stripe_invoice_id}:`, err.message);
      }
      await pool.query("UPDATE contract_invoices SET status = 'void' WHERE stripe_invoice_id = ?", [r.stripe_invoice_id]);
    }
    return voided;
  }

  // Billing summary for the portal: fee, deposit, paid so far, the open
  // invoice (with its pay link) and what an admin could send next.
  async function summary(contract) {
    const data = parseData(contract.contract_data);
    const invoices = await listInvoices(contract.id);
    const next = contract.status === 'signed' ? planNext(contract, invoices) : { reason: 'Not signed yet' };
    const open = invoices.find((i) => i.status === 'open') || null;
    return {
      fee: contractFee(data),
      depositPct: depositPercent(data),
      depositAmount: depositAmount(data),
      paid: paidCents(data, invoices) / 100,
      openInvoice: open && { kind: open.kind, amount: open.amount, number: open.number, hostedUrl: open.hosted_url, pdfUrl: open.pdf_url, sentAt: open.created_at },
      invoices: invoices.map((i) => ({ kind: i.kind, amount: i.amount, status: i.status, number: i.number, hostedUrl: i.hosted_url, pdfUrl: i.pdf_url, sentAt: i.created_at, paidAt: i.paid_at })),
      next: next.kind ? { kind: next.kind, amount: next.amountCents / 100, full: !!next.full } : null,
      stripeReady: !!stripe,
    };
  }

  return { ensureTable, listInvoices, planNext, sendInvoice, sendInvoiceOnSigning, applyInvoiceEvent, refreshPaymentStatus, voidOpenInvoices, summary };
}

// Shared instance wired to the app's database, Stripe account and mailers.
let shared;
function contractBilling() {
  if (!shared) {
    const { sendEmail } = require('./mailer');
    const { getEmailTemplate } = require('./emailTemplate');
    const { notifyAdmins, createNotification } = require('./notifications');
    shared = createContractBilling({
      pool: require('../db/connection'),
      stripe: process.env.STRIPE_SECRET_KEY ? require('stripe')(process.env.STRIPE_SECRET_KEY) : null,
      sendEmail,
      getEmailTemplate,
      notifyAdmins,
      createNotification,
    });
  }
  return shared;
}

module.exports = { createContractBilling, contractBilling, depositPercent, depositAmount, contractFee, parseData };
