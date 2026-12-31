const express = require('express');
const router = express.Router();
const pool = require('../db/connection');
const path = require('path');
const fs = require('fs');
const { addToCustomersList } = require('../utils/crmHelpers');
const multer = require('multer');
const { getEmailTemplate } = require('../utils/emailTemplate');
const { Resend } = require('resend');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { createNotification, notifyAdmins } = require('../utils/notifications');
const { sendEmail } = require('../utils/mailer');

const invoices = require('../utils/ticketInvoices').ticketInvoices({ pool, sendEmail, notifyAdmins });
setInterval(() => invoices.retry().catch(err => console.error('Ticket invoice retry failed:', err)), 60000).unref();

async function updateTicket(req, res, admin, changes) {
  const { ticket, queued, error } = await invoices.update(req.params.id, { admin, id: req.user.id }, changes);
  if (error) {
    res.status(error).json({ error: error === 403 ? 'Access denied' : 'Ticket not found' });
    return null;
  }
  if (queued) {
    await invoices.deliver(ticket.id).catch(err => console.error('Ticket invoice dispatch failed:', err));
    await createNotification(ticket.user_id, 'Support invoice ready', `Payment is due for support ticket #${ticket.id}. Open the ticket to pay invoice SUP-${ticket.id}.`, '/client-portal#my-tickets', 'invoice');
  }
  return { currentTicket: ticket, queued };
}

// ── File upload setup ─────────────────────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|pdf|doc|docx|txt|zip|mp4|mov|webm/;
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    allowed.test(ext) ? cb(null, true) : cb(new Error('File type not allowed'));
  },
});

// Auto-migrate: add missing columns on startup
pool.query("ALTER TABLE support_tickets ADD COLUMN attachment_url VARCHAR(500)").catch(() => {});
pool.query("ALTER TABLE ticket_replies ADD COLUMN attachment_url VARCHAR(500)").catch(() => {});
// Stored as a promise so handlers can await it before querying support_plan
const ensureSupportPlan = pool.query(
  "ALTER TABLE users ADD COLUMN support_plan ENUM('basic','pro','elite') DEFAULT NULL"
).catch(() => {});



// Ticket notification emails ("New Ticket", "New Reply", etc.) go here.
// Must match the admin identity used elsewhere in the app (auth.js,
// isAdminUser below) — previously these were hardcoded to a different,
// unmonitored address, so ticket notifications were silently going nowhere.
const ADMIN_NOTIFY_EMAIL = process.env.ADMIN_EMAIL || 'ks@evobrand.net';

// Included support tickets per calendar month, by plan. null = unlimited.
// Mirrors the plan copy on apps/web/src/pages/MaintenancePlansPage.jsx —
// Basic includes 2/mo (extra billed at $85/hr); Pro and Elite are unlimited
// (Elite is "fair-use," which is a judgment call, not an algorithmic cap).
const PLAN_TICKET_QUOTAS = { basic: 2, pro: null, elite: null };

// Tickets created since the start of the current calendar month that were
// covered by the client's plan. Computed entirely in SQL (not pulled into
// JS as a date) since the pool runs with dateStrings: true.
async function getTicketsUsedThisMonth(userId) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS used FROM support_tickets
     WHERE user_id = ? AND plan_covered = 1
       AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')`,
    [userId]
  );
  return parseInt(row.used, 10);
}

function planUsageFor(plan, used) {
  if (!plan) return { plan: null, quota: null, used: 0, remaining: null, unlimited: false };
  const quota = PLAN_TICKET_QUOTAS[plan];
  const unlimited = quota === null;
  return { plan, quota, used, remaining: unlimited ? null : Math.max(0, quota - used), unlimited };
}

// Helper: check if requester is admin from DB (not token, which may be stale)
async function isAdminUser(userId) {
  const adminEmail = process.env.ADMIN_EMAIL || 'ks@evobrand.net';
  const [rows] = await pool.query('SELECT is_admin, email FROM users WHERE id = ?', [userId]);
  if (!rows[0]) return false;
  // Accept if DB flag is set OR if it's the designated admin email
  if (rows[0].email === adminEmail) {
    // Ensure DB is kept in sync
    await pool.query('UPDATE users SET is_admin = 1 WHERE id = ?', [userId]).catch(() => {});
    return true;
  }
  return rows[0].is_admin == 1 || rows[0].is_admin === true;
}

// @route GET /api/support/tickets
// @desc  Get all tickets (Admins see all, users see their own)
router.get('/tickets', authenticateToken, async (req, res) => {
  try {
    const admin = await isAdminUser(req.user.id);
    let query = `
      SELECT t.*, u.name as user_name, u.email as user_email
      FROM support_tickets t
      LEFT JOIN users u ON t.user_id = u.id
    `;
    const params = [];

    if (!admin) {
      query += ' WHERE t.user_id = ?';
      params.push(req.user.id);
    }
    
    query += ' ORDER BY t.updated_at DESC';

    const [tickets] = await pool.query(query, params);
    res.status(200).json({ tickets });
  } catch (error) {
    console.error('Fetch tickets error:', error);
    res.status(500).json({ error: 'Server error fetching tickets' });
  }
});

// @route GET /api/support/plan-usage
// @desc  How many plan-covered tickets the logged-in user has used this
//        calendar month, and how many (if any) they have left
router.get('/plan-usage', authenticateToken, async (req, res) => {
  try {
    await ensureSupportPlan;
    const [[user]] = await pool.query('SELECT support_plan FROM users WHERE id = ?', [req.user.id]);
    const used = await getTicketsUsedThisMonth(req.user.id);
    res.status(200).json(planUsageFor(user?.support_plan || null, used));
  } catch (error) {
    console.error('Fetch plan usage error:', error);
    res.status(500).json({ error: 'Server error fetching plan usage' });
  }
});

// @route GET /api/support/tickets/:id
// @desc  Get a single ticket with replies
router.get('/tickets/:id', authenticateToken, async (req, res) => {
  try {
    const ticketId = req.params.id;

    // Fetch ticket
    let query = `
      SELECT t.*, u.name as user_name, u.email as user_email, u.id as user_id, u.support_plan as user_support_plan
      FROM support_tickets t
      LEFT JOIN users u ON t.user_id = u.id
      WHERE t.id = ?
    `;
    const [tickets] = await pool.query(query, [ticketId]);

    if (tickets.length === 0) return res.status(404).json({ error: 'Ticket not found' });
    const ticket = tickets[0];

    // Check permission
    const admin = await isAdminUser(req.user.id);
    if (!admin && ticket.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Fetch replies
    const [replies] = await pool.query(`
      SELECT r.*, u.name as sender_name, u.is_admin as sender_is_admin
      FROM ticket_replies r
      LEFT JOIN users u ON r.sender_id = u.id
      WHERE r.ticket_id = ?
      ORDER BY r.created_at ASC
    `, [ticketId]);

    res.status(200).json({ ticket, replies });
  } catch (error) {
    console.error('Fetch ticket error:', error);
    res.status(500).json({ error: 'Server error fetching ticket' });
  }
});

// @route POST /api/support/ticket
// @desc  Create a new support ticket — accepts multipart/form-data for file uploads
router.post('/ticket', upload.single('file'), async (req, res) => {
  const { email, name, subject, message, priority, service, ticket_type } = req.body;

  if (!email || !subject || !message) {
    return res.status(400).json({ error: 'Email, subject, and message are required' });
  }

  try {
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      let [users] = await connection.query('SELECT id, support_plan FROM users WHERE email = ?', [email]);
      let userId;
      let supportPlan = null;

      if (users.length === 0) {
        const [insertResult] = await connection.query(
          'INSERT INTO users (email, name) VALUES (?, ?)',
          [email, name || '']
        );
        userId = insertResult.insertId;
      } else {
        userId = users[0].id;
        supportPlan = users[0].support_plan;
      }

      // Whether this ticket is free is decided here from the user's actual
      // plan and this month's usage — never trusted from the client, which
      // previously just sent a self-reported has_plan flag with no
      // server-side check against the account's real plan or ticket count.
      let effectiveTicketType = ticket_type || 'standard';
      let planCovered = false;
      let overQuota = false;
      if (supportPlan) {
        const quota = PLAN_TICKET_QUOTAS[supportPlan];
        if (quota === null) {
          planCovered = true;
          effectiveTicketType = 'plan_covered';
        } else {
          const [[{ used }]] = await connection.query(
            `SELECT COUNT(*) AS used FROM support_tickets
             WHERE user_id = ? AND plan_covered = 1
               AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')`,
            [userId]
          );
          if (used < quota) {
            planCovered = true;
            effectiveTicketType = 'plan_covered';
          } else {
            planCovered = false;
            overQuota = true;
            effectiveTicketType = 'plan_overage';
          }
        }
      }

      // Build attachment URL if a file was uploaded
      let attachmentUrl = null;
      if (req.file) {
        attachmentUrl = `/uploads/${req.file.filename}`;
      }

      const [ticketResult] = await connection.query(
        'INSERT INTO support_tickets (user_id, subject, message, priority, service, attachment_url, ticket_type, plan_covered) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [userId, subject, message, priority || 'normal', service || 'General', attachmentUrl, effectiveTicketType, planCovered ? 1 : 0]
      );

      await connection.commit();
      const ticketId = ticketResult.insertId;

      // Auto-add ticket submitter to Customers CRM list
      const nameParts = (name || '').split(' ');
      await addToCustomersList(email, { firstName: nameParts[0], lastName: nameParts.slice(1).join(' ') || null });

      // Send Email Notifications — admin and client emails are independent
      // sends (each with its own .catch) so a failure on one never blocks
      // or skips the other.
      const attachmentNote = attachmentUrl
        ? `<p><strong>Attachment:</strong> <a href="https://evobrandconcepts.com/api${attachmentUrl}">${req.file.originalname}</a></p>`
        : '';
      const overQuotaNote = overQuota
        ? `<p style="color:#b45309;"><strong>⚠️ Plan limit reached</strong> — this client's ${supportPlan} plan includes ${PLAN_TICKET_QUOTAS[supportPlan]} tickets/month and that's already used up this cycle. This ticket is billable — set a quoted price (Basic overage rate: $85/hr).</p>`
        : '';
      sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: ADMIN_NOTIFY_EMAIL,
        subject: `${overQuota ? '[Billable] ' : ''}New Ticket: ${subject}`,
          html: getEmailTemplate(`New Ticket: ${subject}`, `<p><strong>New Support Ticket from ${name || email}</strong></p>
               <p><strong>Priority:</strong> ${priority || 'normal'}</p>
               <p><strong>Service:</strong> ${service || 'General'}</p>
               ${overQuotaNote}
               <p><strong>Message:</strong><br/>${message}</p>${attachmentNote}`)
      }).catch(err => console.error('New-ticket admin email failed:', err));

      sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: email,
        subject: `Ticket Received: ${subject}`,
          html: getEmailTemplate(`Ticket Received: ${subject}`, `<p>Hi ${name || ''},</p>
               <p>We have successfully received your support ticket. Our team will review it and get back to you shortly.</p>
               ${overQuota ? `<p><strong>Note:</strong> you've used all ${PLAN_TICKET_QUOTAS[supportPlan]} of your included tickets for this month, so this one will be billed at the plan's overage rate rather than covered for free.</p>` : ''}
               <p><strong>Your Message:</strong><br/>${message}</p>`)
      }).catch(err => console.error('New-ticket client confirmation email failed:', err));

      // Notify admins via in-app notifications
      await notifyAdmins(
        overQuota ? 'New Support Ticket (Billable — over plan limit)' : 'New Support Ticket',
        `${name || email} has opened a new ticket: ${subject}`,
        '/client-portal',
        'ticket'
      );

      res.status(201).json({ message: 'Support ticket created successfully', ticketId, planCovered, overQuota });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Support ticket error:', error);
    res.status(500).json({ error: 'Server error while creating ticket' });
  }
});

// @route POST /api/support/tickets/:id/reply
// @desc  Add a reply to a ticket — accepts multipart/form-data so a
//        screenshot or document can be attached, same as the original ticket
router.post('/tickets/:id/reply', authenticateToken, upload.single('file'), async (req, res) => {
  const { message } = req.body;
  const ticketId = req.params.id;

  if (!message) return res.status(400).json({ error: 'Message is required' });

  try {
    // Verify access
    const [tickets] = await pool.query('SELECT t.*, u.email as user_email, u.name as user_name FROM support_tickets t LEFT JOIN users u ON t.user_id = u.id WHERE t.id = ?', [ticketId]);
    if (tickets.length === 0) return res.status(404).json({ error: 'Ticket not found' });

    const currentTicket = tickets[0];
    const admin = await isAdminUser(req.user.id);
    if (!admin && currentTicket.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : null;

    // Insert reply
    await pool.query(
      'INSERT INTO ticket_replies (ticket_id, sender_id, message, attachment_url) VALUES (?, ?, ?, ?)',
      [ticketId, req.user.id, message, attachmentUrl]
    );

    const attachmentNote = attachmentUrl
      ? `<p><strong>Attachment:</strong> <a href="https://evobrandconcepts.com/api${attachmentUrl}">${req.file.originalname}</a></p>`
      : '';

    // Update ticket updated_at and status if replied by user
    if (!admin) {
      await pool.query('UPDATE support_tickets SET status = "open", updated_at = NOW() WHERE id = ?', [ticketId]);
      await notifyAdmins('New Ticket Reply', `Client replied to ticket #${ticketId}`, '/client-portal', 'ticket');

      // Email Admin
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: ADMIN_NOTIFY_EMAIL,
        subject: `New Reply: Ticket #${ticketId}`,
            html: getEmailTemplate(`New Reply: Ticket #${ticketId}`, `<p>The client has replied to ticket #${ticketId} ("${currentTicket.subject}"). The status is now <strong>OPEN</strong>.</p>
               <p><strong>Message:</strong><br/>${message}</p>${attachmentNote}`)
      }).catch(err => console.error('Admin email fail:', err));

    } else {
      await pool.query('UPDATE support_tickets SET status = "in_progress", updated_at = NOW() WHERE id = ?', [ticketId]);
      await createNotification(currentTicket.user_id, 'New Reply', `You received a reply on your ticket`, '/client-portal', 'ticket');

      // Email User
      if (currentTicket.user_email) {
        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: currentTicket.user_email,
          subject: `New Reply on Ticket: ${currentTicket.subject}`,
            html: getEmailTemplate(`New Reply on Ticket: ${currentTicket.subject}`, `<p>Hi ${currentTicket.user_name || ''},</p>
                 <p>An admin has replied to your ticket "<strong>${currentTicket.subject}</strong>". The status is now <strong>IN PROGRESS</strong>.</p>
                 <p><strong>Reply:</strong><br/>${message}</p>${attachmentNote}`)
        }).catch(err => console.error('Status email fail:', err));
      }
    }

    res.status(201).json({ message: 'Reply added successfully', attachmentUrl });
  } catch (error) {
    console.error('Reply error:', error);
    res.status(500).json({ error: 'Server error adding reply' });
  }
});

// @route PUT /api/support/tickets/:id
// @desc  Admin update ticket type, status, priority, price
router.put('/tickets/:id', authenticateToken, async (req, res) => {
  const { status, priority, quoted_price, is_paid, ticket_type } = req.body;
  const ticketId = req.params.id;

  try {
    const admin = await isAdminUser(req.user.id);
    if (!admin) return res.status(403).json({ error: 'Admin access required' });

    const ticketTypes = ['simple_update', 'standard', 'urgent', 'custom_dev', 'plan_covered', 'plan_overage'];
    if (ticket_type !== undefined && !ticketTypes.includes(ticket_type)) {
      return res.status(400).json({ error: 'Invalid ticket type' });
    }

    const result = await updateTicket(req, res, admin, { status, priority, quoted_price, is_paid, ticket_type });
    if (!result) return;
    const { currentTicket, queued } = result;

    // Notifications
    if (!queued && (quoted_price !== undefined || is_paid !== undefined)) {
      if (currentTicket.user_id) {
        await createNotification(
          currentTicket.user_id, 
          'Ticket Invoice Updated', 
          `The pricing or invoice status for your ticket #${ticketId} has been updated.`, 
          '/client-portal', 
          'invoice'
        );
      }
    }

    // Status email updates
    if (status && status !== currentTicket.status) {
      const formattedStatus = status.replace('_', ' ').toUpperCase();
      
      // Email User
      if (!queued && currentTicket.user_email) {
        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: currentTicket.user_email,
          subject: `Ticket Status Updated: ${currentTicket.subject}`,
            html: getEmailTemplate(`Ticket Status Updated: ${currentTicket.subject}`, `<p>Hi ${currentTicket.user_name || ''},</p>
                 <p>The status of your ticket "<strong>${currentTicket.subject}</strong>" has been updated to <strong>${formattedStatus}</strong>.</p>
                 <p>Log in to your Client Portal for more details.</p>`)
        }).catch(err => console.error('Status email fail:', err));
      }
      
      // Email Admin
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: ADMIN_NOTIFY_EMAIL,
        subject: `Ticket Status Changed: #${ticketId}`,
            html: getEmailTemplate(`Ticket Status Changed: #${ticketId}`, `<p>Ticket #${ticketId} ("${currentTicket.subject}") status changed to <strong>${formattedStatus}</strong> by an admin.</p>`)
      }).catch(err => console.error('Admin email fail:', err));
    }

    res.status(200).json({ message: 'Ticket updated successfully' });
  } catch (error) {
    console.error('Update ticket error:', error);
    res.status(500).json({ error: 'Server error updating ticket' });
  }
});

// @route POST /api/support/tickets/:id/close
// @desc  Client close ticket
router.post('/tickets/:id/close', authenticateToken, async (req, res) => {
  const ticketId = req.params.id;

  try {
    const admin = await isAdminUser(req.user.id);
    const result = await updateTicket(req, res, admin, { status: 'closed' });
    if (!result) return;
    const { currentTicket, queued } = result;

    if (currentTicket.status !== 'closed') {
      // Email User
      if (!queued && currentTicket.user_email) {
        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: currentTicket.user_email,
          subject: `Ticket Closed: ${currentTicket.subject}`,
            html: getEmailTemplate(`Ticket Closed: ${currentTicket.subject}`, `<p>Hi ${currentTicket.user_name || ''},</p>
                 <p>Your ticket "<strong>${currentTicket.subject}</strong>" has been closed.</p>`)
        }).catch(err => console.error('Status email fail:', err));
      }
      
      // Email Admin
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: ADMIN_NOTIFY_EMAIL,
        subject: `Ticket Closed by Client: #${ticketId}`,
            html: getEmailTemplate(`Ticket Closed by Client: #${ticketId}`, `<p>Ticket #${ticketId} ("${currentTicket.subject}") was closed by the client.</p>`)
      }).catch(err => console.error('Admin email fail:', err));
    }

    res.status(200).json({ message: 'Ticket closed successfully' });
  } catch (error) {
    console.error('Close ticket error:', error);
    res.status(500).json({ error: 'Server error closing ticket' });
  }
});

// @route GET /api/support/users
// @desc  Admin: list all users with their support plan
router.get('/users', authenticateToken, async (req, res) => {
  try {
    const admin = await isAdminUser(req.user.id);
    if (!admin) return res.status(403).json({ error: 'Admin access required' });

    // Tickets covered by the client's plan and created since the start of
    // this calendar month — surfaces "used vs. included" on the client's
    // profile in the same query, no N+1 round trips.
    const usageSubquery = `(
      SELECT COUNT(*) FROM support_tickets st
      WHERE st.user_id = u.id AND st.plan_covered = 1
        AND st.created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ) AS tickets_used_this_month`;

    let users;
    try {
      // Primary query — requires support_plan column to exist
      [users] = await pool.query(
        `SELECT u.id, u.name, u.email, u.support_plan, u.created_at, ${usageSubquery}
         FROM users u WHERE u.is_admin = 0 OR u.is_admin IS NULL ORDER BY u.created_at DESC`
      );
    } catch {
      // Column missing: try to add it, then retry. If ALTER is blocked (e.g. no DDL
      // permission on shared hosting), fall back to NULL so the list still loads.
      await pool.query(
        "ALTER TABLE users ADD COLUMN support_plan ENUM('basic','pro','elite') DEFAULT NULL"
      ).catch(() => {});
      try {
        [users] = await pool.query(
          `SELECT u.id, u.name, u.email, u.support_plan, u.created_at, ${usageSubquery}
           FROM users u WHERE u.is_admin = 0 OR u.is_admin IS NULL ORDER BY u.created_at DESC`
        );
      } catch {
        [users] = await pool.query(
          'SELECT id, name, email, NULL as support_plan, created_at, 0 as tickets_used_this_month FROM users WHERE is_admin = 0 OR is_admin IS NULL ORDER BY created_at DESC'
        );
      }
    }

    res.status(200).json({ users });
  } catch (error) {
    console.error('Fetch users error:', error);
    res.status(500).json({ error: error.message || 'Server error' });
  }
});

// @route PUT /api/support/users/:id/plan
// @desc  Admin: set or remove a user's support plan
router.put('/users/:id/plan', authenticateToken, async (req, res) => {
  try {
    const admin = await isAdminUser(req.user.id);
    if (!admin) return res.status(403).json({ error: 'Admin access required' });

    const { plan } = req.body; // 'basic' | 'pro' | 'elite' | null
    const allowedPlans = ['basic', 'pro', 'elite', null, ''];
    if (!allowedPlans.includes(plan)) {
      return res.status(400).json({ error: 'Invalid plan. Use basic, pro, elite, or null.' });
    }

    await ensureSupportPlan;
    await pool.query('UPDATE users SET support_plan = ? WHERE id = ?', [plan || null, req.params.id]);

    // Auto-add to Customers CRM list when a plan is assigned (not when removed)
    if (plan) {
      const [users] = await pool.query('SELECT email, name FROM users WHERE id = ?', [req.params.id]);
      if (users.length) {
        const nameParts = (users[0].name || '').split(' ');
        await addToCustomersList(users[0].email, { firstName: nameParts[0], lastName: nameParts.slice(1).join(' ') || null });
      }
    }

    res.status(200).json({ message: 'Support plan updated' });
  } catch (error) {
    console.error('Update plan error:', error);
    res.status(500).json({ error: error.message || 'Server error updating plan' });
  }
});

// @route POST /api/support/users
// @desc  Admin: create a new user/client and assign a support plan
router.post('/users', authenticateToken, async (req, res) => {
  try {
    const admin = await isAdminUser(req.user.id);
    if (!admin) return res.status(403).json({ error: 'Admin access required' });

    const { name, email, plan } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const allowedPlans = ['basic', 'pro', 'elite', null, ''];
    if (plan && !allowedPlans.includes(plan)) {
      return res.status(400).json({ error: 'Invalid plan.' });
    }

    // Check if user exists
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    // Generate random secure password
    const crypto = require('crypto');
    const bcrypt = require('bcryptjs');
    const randomPassword = crypto.randomBytes(8).toString('hex'); // 16 char string
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(randomPassword, salt);

    // Insert user
    await ensureSupportPlan;
    await pool.query(
      'INSERT INTO users (email, name, password_hash, support_plan, is_admin) VALUES (?, ?, ?, ?, FALSE)',
      [email, name || '', passwordHash, plan || null]
    );

    // Auto-add to Customers CRM list if created with a plan
    if (plan) {
      const nameParts = (name || '').split(' ');
      await addToCustomersList(email, { firstName: nameParts[0], lastName: nameParts.slice(1).join(' ') || null });
    }

    // Send Welcome Email
    try {
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: email,
        subject: `Welcome to EVOBRAND Client Portal`,
        html: getEmailTemplate(`Welcome to EVOBRAND Client Portal`, 
             `<p>Hi ${name || ''},</p>
             <p>An account has been created for you in the EVOBRAND Client Portal.</p>
             <p>We have also provisioned your assigned service plan.</p>
             <p>To access your account and submit tickets, please visit the portal and use the <strong>Forgot Password</strong> link to set your secure password.</p>
             <p><a href="https://evobrandconcepts.com/login" style="color: #22c8e5;">Go to Client Portal</a></p>`)
      });
    } catch (emailErr) {
      console.error('Welcome email failed:', emailErr);
    }

    res.status(201).json({ message: 'Client created successfully' });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ error: error.message || 'Server error creating client' });
  }
});

module.exports = router;

