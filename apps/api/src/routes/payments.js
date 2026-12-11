const express = require('express');
const router = express.Router();
const pool = require('../db/connection');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { notifyAdmins, createNotification } = require('../utils/notifications');
const { contractBilling } = require('../utils/contractBilling');

const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const ADMIN_NOTIFY_EMAIL = process.env.ADMIN_EMAIL || 'ks@evobrand.net';

// Ensure payment_status columns exist on contracts and support_tickets
const ensurePaymentColumns = async () => {
  try {
    await pool.query(
      "ALTER TABLE contracts ADD COLUMN payment_status ENUM('unpaid','partial','paid') DEFAULT 'unpaid'"
    );
  } catch (e) {} // already exists
  try {
    await pool.query(
      "ALTER TABLE contracts ADD COLUMN stripe_session_id VARCHAR(255)"
    );
  } catch (e) {}
  try {
    await pool.query(
      "ALTER TABLE support_tickets ADD COLUMN stripe_session_id VARCHAR(255)"
    );
  } catch (e) {}
};

ensurePaymentColumns();

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/payments/create-checkout-session
// Body: { type: 'contract' | 'ticket', id: number, amount: number, description: string }
// Returns: { url } — the Stripe Checkout hosted page URL
// ─────────────────────────────────────────────────────────────────────────────
router.post('/create-checkout-session', authenticateToken, async (req, res) => {
  const { type, id, amount, description } = req.body;

  if (!type || !id || !amount || amount <= 0) {
    return res.status(400).json({ error: 'type, id, and a positive amount are required' });
  }

  if (!['contract', 'ticket'].includes(type)) {
    return res.status(400).json({ error: 'type must be "contract" or "ticket"' });
  }

  const amountCents = Math.round(parseFloat(amount) * 100);
  if (isNaN(amountCents) || amountCents < 50) {
    return res.status(400).json({ error: 'Amount must be at least $0.50' });
  }

  // Verify ownership
  try {
    if (type === 'contract') {
      const [rows] = await pool.query('SELECT * FROM contracts WHERE id = ?', [id]);
      if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });
      const contract = rows[0];
      if (contract.client_user_id !== req.user.id && contract.client_email !== req.user.email) {
        return res.status(403).json({ error: 'Access denied' });
      }
    } else {
      const [rows] = await pool.query('SELECT * FROM support_tickets WHERE id = ?', [id]);
      if (rows.length === 0) return res.status(404).json({ error: 'Ticket not found' });
      const ticket = rows[0];
      if (ticket.user_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }
  } catch (err) {
    console.error('Payment auth check error:', err);
    return res.status(500).json({ error: 'Server error verifying access' });
  }

  const origin = process.env.APP_URL || 'https://evobrandconcepts.com';
  const successUrl = `${origin}/client-portal?payment=success&type=${type}&id=${id}&sessionId={CHECKOUT_SESSION_ID}`;
  const cancelUrl  = `${origin}/client-portal?payment=cancelled`;

  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: req.user.email,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: description || (type === 'contract' ? `Contract #${id}` : `Support Ticket #${id}`),
              description: `EVOBRAND Concepts LLC — ${type === 'contract' ? 'Contract' : 'Ticket'} payment`,
              images: [`${origin}/logo.png`],
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      metadata: { type, id: String(id), userId: String(req.user.id) },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    // Store session id so we can verify it later
    if (type === 'contract') {
      await pool.query('UPDATE contracts SET stripe_session_id = ? WHERE id = ?', [session.id, id]);
    } else {
      await pool.query('UPDATE support_tickets SET stripe_session_id = ? WHERE id = ?', [session.id, id]);
    }

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error('Stripe session error:', err);
    res.status(500).json({ error: 'Failed to create payment session', details: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/payments/verify-session?sessionId=cs_xxx&type=contract&id=1
// Called after Stripe redirects back — marks the record as paid if session succeeded
// ─────────────────────────────────────────────────────────────────────────────
router.get('/verify-session', authenticateToken, async (req, res) => {
  const { sessionId, type, id } = req.query;

  if (!sessionId || !type || !id) {
    return res.status(400).json({ error: 'sessionId, type, and id are required' });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return res.status(402).json({ error: 'Payment not completed', status: session.payment_status });
    }
    if (session.metadata?.type !== type || session.metadata?.id !== String(id)) {
      return res.status(400).json({ error: 'Session does not match this record' });
    }

    await applyPaidSession(session);
    res.json({ success: true, paymentStatus: session.payment_status });
  } catch (err) {
    console.error('Stripe verify error:', err);
    res.status(500).json({ error: 'Failed to verify payment', details: err.message });
  }
});

// Marks the contract or ticket named in a paid Checkout session's metadata as
// paid. Safe to call repeatedly: alerts only fire the first time a record
// flips to paid. Returns { type, id } when something changed, else null.
async function applyPaidSession(session) {
  const type = session?.metadata?.type;
  const id = Number(session?.metadata?.id);
  if (session?.payment_status !== 'paid' || !id || !['contract', 'ticket'].includes(type)) return null;
  const amountPaid = typeof session.amount_total === 'number' ? (session.amount_total / 100).toFixed(2) : '';
  const from = `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`;

  if (type === 'contract') {
    const [result] = await pool.query(
      "UPDATE contracts SET payment_status = 'paid', stripe_session_id = ? WHERE id = ? AND (payment_status IS NULL OR payment_status <> 'paid')",
      [session.id, id]
    );
    if (!result.affectedRows) return null;
    // Paid by card checkout: close any invoice still open for the contract.
    await contractBilling().voidOpenInvoices(id).catch(err => console.error('Void open invoices failed:', err));
    const [rows] = await pool.query('SELECT title, client_email, client_user_id FROM contracts WHERE id = ?', [id]);
    const c = rows[0] || {};
    const title = c.title || `Contract #${id}`;
    await notifyAdmins('Contract Payment Received', `${c.client_email || 'A client'} paid $${amountPaid} for "${title}" via Stripe.`, '/client-portal', 'contract');
    if (c.client_user_id) {
      await createNotification(c.client_user_id, 'Payment received', `Thank you. Your $${amountPaid} payment for "${title}" has been received.`, '/client-portal', 'contract');
    }
    sendEmail({
      from,
      to: ADMIN_NOTIFY_EMAIL,
      subject: `Payment Received: ${title}`,
      html: getEmailTemplate('Payment Received', `<p><strong>${c.client_email || 'A client'}</strong> paid <strong>$${amountPaid}</strong> for <strong>${title}</strong> via Stripe.</p>
           <p>The contract has been marked as <strong>Paid</strong> in the client portal.</p>`)
    }).catch(err => console.error('Contract payment admin email failed:', err));
    return { type, id };
  }

  const [result] = await pool.query(
    'UPDATE support_tickets SET is_paid = 1, stripe_session_id = ? WHERE id = ? AND (is_paid IS NULL OR is_paid = 0)',
    [session.id, id]
  );
  if (!result.affectedRows) return null;
  const [rows] = await pool.query(
    'SELECT t.subject, u.name AS user_name, u.email AS user_email FROM support_tickets t LEFT JOIN users u ON t.user_id = u.id WHERE t.id = ?',
    [id]
  );
  const ticket = rows[0] || {};
  await notifyAdmins(
    'Ticket Payment Received',
    `${ticket.user_name || ticket.user_email || 'A client'} paid $${amountPaid} for ticket #${id}: ${ticket.subject || ''}`,
    '/client-portal',
    'ticket'
  );
  sendEmail({
    from,
    to: ADMIN_NOTIFY_EMAIL,
    subject: `Payment Received: Ticket #${id}`,
    html: getEmailTemplate('Payment Received', `<p><strong>${ticket.user_name || ticket.user_email || 'A client'}</strong> just paid <strong>$${amountPaid}</strong> for ticket #${id}: ${ticket.subject || ''}.</p>
         <p>The ticket has been marked as <strong>Paid</strong> in the client portal.</p>`)
  }).catch(err => console.error('Ticket payment admin email failed:', err));
  return { type, id };
}

// POST /api/payments/sync — admin: look through recent completed Checkout
// sessions and record any portal payment that never got marked paid (the
// client closed the tab before returning, paid an older link, etc.).
router.post('/sync', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const updated = [];
    let startingAfter;
    for (let page = 0; page < 3; page++) {
      const list = await stripe.checkout.sessions.list({ status: 'complete', limit: 100, ...(startingAfter ? { starting_after: startingAfter } : {}) });
      for (const session of list.data) {
        const changed = await applyPaidSession(session);
        if (changed) updated.push(changed);
      }
      if (!list.has_more || !list.data.length) break;
      startingAfter = list.data[list.data.length - 1].id;
    }
    // Contract invoices paid while the webhook was missing or failing.
    const paidInvoices = await stripe.invoices.list({ status: 'paid', limit: 100 });
    for (const inv of paidInvoices.data) {
      const changed = await contractBilling().applyInvoiceEvent('invoice.paid', inv);
      if (changed) updated.push({ type: 'contract', id: changed.contractId });
    }
    res.json({ success: true, updated });
  } catch (err) {
    console.error('Stripe sync error:', err);
    res.status(500).json({ error: 'Failed to sync with Stripe', details: err.message });
  }
});

// Stripe webhook, mounted in index.js with a raw body before express.json.
// In Stripe, send checkout.session.completed,
// checkout.session.async_payment_succeeded, invoice.paid, invoice.voided and
// invoice.marked_uncollectible to /api/payments/webhook and set
// STRIPE_WEBHOOK_SECRET to that endpoint's signing secret.
async function webhookHandler(req, res) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return res.status(503).send('Webhook secret not configured');
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), secret);
  } catch (err) {
    console.error('Stripe webhook signature error:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  try {
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
      await applyPaidSession(event.data.object);
    } else if (['invoice.paid', 'invoice.voided', 'invoice.marked_uncollectible'].includes(event.type)) {
      await contractBilling().applyInvoiceEvent(event.type, event.data.object);
    }
    res.json({ received: true });
  } catch (err) {
    console.error('Stripe webhook handling error:', err);
    res.status(500).send('Webhook handler failed');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/payments/publishable-key
// Safe endpoint for the frontend to fetch the publishable key
// ─────────────────────────────────────────────────────────────────────────────
router.get('/publishable-key', (req, res) => {
  res.json({ publishableKey: process.env.STRIPE_PUBLISHABLE_KEY });
});

// Predefined plans map
const PUBLIC_PLANS = {
  'ai-starter': { name: 'AI Applications - Starter Plan', price: 5000, type: 'one-time' },
  'ai-professional': { name: 'AI Applications - Professional Plan', price: 15000, type: 'one-time' },
  'visual-starter': { name: 'AI Visual Content - Starter Plan', price: 2000, type: 'one-time' },
  'visual-professional': { name: 'AI Visual Content - Professional Plan', price: 5000, type: 'one-time' },
  'document-starter': { name: 'Document Generation - Starter Plan', price: 3000, type: 'one-time' },
  'document-professional': { name: 'Document Generation - Professional Plan', price: 8000, type: 'one-time' },
  'video-starter': { name: 'AI Video Production - Starter Plan', price: 4000, type: 'one-time' },
  'video-professional': { name: 'AI Video Production - Professional Plan', price: 10000, type: 'one-time' },
  'wordpress-starter': { name: 'WordPress Development - Starter Plan', price: 3000, type: 'one-time' },
  'wordpress-professional': { name: 'WordPress Development - Professional Plan', price: 8000, type: 'one-time' },
  'accessibility-audit': { name: 'WCAG Accessibility - Audit Only', price: 2500, type: 'one-time' },
  'accessibility-remediation': { name: 'WCAG Accessibility - Remediation', price: 7500, type: 'one-time' },
  'maintenance-basic': { name: 'WordPress Maintenance - Basic Plan', price: 129, type: 'recurring' },
  'maintenance-pro': { name: 'WordPress Maintenance - Pro Plan', price: 299, type: 'recurring' },
  'maintenance-elite': { name: 'WordPress Maintenance - Elite Plan', price: 749, type: 'recurring' }
};

const { sendEmail } = require('../utils/mailer');
const { getEmailTemplate } = require('../utils/emailTemplate');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// Annual billing pays 10 months' rate for 12 months of service (2 months
// free) — matches the discount shown on the public maintenance-plans page.
const ANNUAL_MONTHS_CHARGED = 10;

router.post('/public-checkout', async (req, res) => {
  const { planId, email, name, interval } = req.body;

  if (!planId || !email || !name) {
    return res.status(400).json({ error: 'planId, email, and name are required' });
  }

  const plan = PUBLIC_PLANS[planId];
  if (!plan) {
    return res.status(400).json({ error: 'Invalid plan selected' });
  }

  // The client only requests month vs. year — price is always computed here
  // from PUBLIC_PLANS, never taken from the request body.
  const billingInterval = plan.type === 'recurring' && interval === 'year' ? 'year' : 'month';
  const isAnnual = plan.type === 'recurring' && billingInterval === 'year';
  const amountCents = isAnnual ? plan.price * ANNUAL_MONTHS_CHARGED * 100 : plan.price * 100;
  const displayName = isAnnual ? `${plan.name} (Annual)` : plan.name;
  const origin = process.env.APP_URL || 'https://evobrandconcepts.com';

  // URL to redirect client on success
  const successUrl = `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}&planId=${planId}&email=${encodeURIComponent(email)}&name=${encodeURIComponent(name)}`;
  const cancelUrl = `${origin}/services`;

  try {
    const sessionData = {
      payment_method_types: ['card'],
      customer_email: email,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: displayName,
              description: `EVOBRAND Concepts LLC — ${displayName} Purchase`,
              images: [`${origin}/logo.png`],
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        planId,
        clientName: name,
        clientEmail: email,
        isPublic: 'true',
        billingInterval,
      }
    };

    if (plan.type === 'recurring') {
      sessionData.mode = 'subscription';
      sessionData.line_items[0].price_data.recurring = { interval: billingInterval };
    } else {
      sessionData.mode = 'payment';
    }

    const session = await stripe.checkout.sessions.create(sessionData);
    res.json({ url: session.url });
  } catch (err) {
    console.error('Stripe public session error:', err);
    res.status(500).json({ error: 'Failed to create payment session', details: err.message });
  }
});

router.post('/verify-public-session', async (req, res) => {
  const { sessionId, planId, email, name } = req.body;

  if (!sessionId || !planId || !email || !name) {
    return res.status(400).json({ error: 'sessionId, planId, email, and name are required' });
  }

  const plan = PUBLIC_PLANS[planId];
  if (!plan) {
    return res.status(400).json({ error: 'Invalid plan' });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return res.status(402).json({ error: 'Payment not completed', status: session.payment_status });
    }

    // Read back what was actually charged/billed from the session itself
    // (set server-side at checkout creation) rather than re-deriving it from
    // the flat PUBLIC_PLANS price, which would misreport annual purchases.
    const billingInterval = session.metadata?.billingInterval === 'year' ? 'year' : 'month';
    const paidAmount = typeof session.amount_total === 'number' ? session.amount_total / 100 : plan.price;
    const billingSuffix = plan.type === 'recurring' ? (billingInterval === 'year' ? '/yr' : '/mo') : '';

    // 1. Find or create user
    let user;
    const [existing] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    
    let isNewUser = false;
    let rawPassword = '';
    
    if (existing.length > 0) {
      user = existing[0];
      // If it's a recurring maintenance plan, update their support plan
      if (plan.type === 'recurring') {
        const supportPlanType = planId.replace('maintenance-', ''); // 'basic', 'pro', or 'elite'
        await pool.query('UPDATE users SET support_plan = ? WHERE id = ?', [supportPlanType, user.id]);
      }
    } else {
      isNewUser = true;
      rawPassword = crypto.randomBytes(8).toString('hex');
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(rawPassword, salt);
      
      const supportPlanType = plan.type === 'recurring' ? planId.replace('maintenance-', '') : null;
      
      const [insertResult] = await pool.query(
        'INSERT INTO users (email, name, password_hash, support_plan, is_admin) VALUES (?, ?, ?, ?, FALSE)',
        [email, name, passwordHash, supportPlanType]
      );
      
      user = {
        id: insertResult.insertId,
        email,
        name,
        support_plan: supportPlanType
      };
    }

    // 2. Create support ticket as order record
    const ticketSubject = `Order Confirmed: ${plan.name}`;
    const ticketMessage = `Thank you for your purchase!\n\nOrder Details:\n- Item: ${plan.name}\n- Price: $${paidAmount}${billingSuffix}\n- Status: Paid (Stripe Session: ${sessionId})\n\nOur team has been notified and will be in touch shortly to get started.`;

    const [ticketResult] = await pool.query(
      'INSERT INTO support_tickets (user_id, subject, message, status, priority, quoted_price, is_paid, stripe_session_id, ticket_type) VALUES (?, ?, ?, "open", "normal", ?, TRUE, ?, "order")',
      [user.id, ticketSubject, ticketMessage, paidAmount, sessionId]
    );

    // 3. Send welcome / purchase confirmation emails
    // To Client
    try {
      let emailBody = `<p>Hi ${name},</p>
        <p>Thank you for purchasing the <strong>${plan.name}</strong>!</p>
        <p>Your payment of <strong>$${paidAmount}${billingSuffix}</strong> was processed successfully.</p>`;
        
      if (isNewUser) {
        emailBody += `<p>An account has been created for you in the EVOBRAND Client Portal.</p>
          <p>We have also provisioned your assigned service plan.</p>
          <p>To access your account, submit tickets, and manage contracts, please visit the portal and use the <strong>Forgot Password</strong> link to set your secure password.</p>
          <p><a href="https://evobrandconcepts.com/login" style="color: #22c8e5; font-weight: bold; text-decoration: none;">Go to Client Portal</a></p>`;
      } else {
        emailBody += `<p>You can track the progress of your order in the Client Portal under your support tickets.</p>
          <p><a href="https://evobrandconcepts.com/client-portal" style="color: #22c8e5; font-weight: bold; text-decoration: none;">Go to Client Portal</a></p>`;
      }

      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: email,
        subject: `Your EVOBRAND Order Confirmation`,
        html: getEmailTemplate(`Order Confirmed - ${plan.name}`, emailBody)
      });
    } catch (emailErr) {
      console.error('Client order confirmation email failed:', emailErr);
    }

    // To Admin
    try {
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: 'info@evobrand.net',
        subject: `New Public Sale: ${plan.name}`,
        html: getEmailTemplate(`New Order Received`, 
          `<p>A new purchase has been completed via the public checkout.</p>
           <p><strong>Customer Details:</strong></p>
           <ul>
             <li>Name: ${name}</li>
             <li>Email: ${email}</li>
             <li>Status: ${isNewUser ? 'New Account Created' : 'Existing User'}</li>
           </ul>
           <p><strong>Order Details:</strong></p>
           <ul>
             <li>Item: ${plan.name}</li>
             <li>Amount: $${paidAmount}${billingSuffix}</li>
             <li>Stripe Session: ${sessionId}</li>
           </ul>
           <p>A support ticket/order tracking ticket has been created inside the client portal.</p>`)
      });
    } catch (emailErr) {
      console.error('Admin notification email failed:', emailErr);
    }

    res.json({ success: true, isNewUser });
  } catch (err) {
    console.error('Public verify session error:', err);
    res.status(500).json({ error: 'Failed to verify session', details: err.message });
  }
});

module.exports = router;
module.exports.webhookHandler = webhookHandler;

