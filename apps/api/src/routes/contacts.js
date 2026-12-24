const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const pool = require('../db/connection');
const { sendEmail } = require('../utils/mailer');
const { getEmailTemplate } = require('../utils/emailTemplate');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { notifyAdmins } = require('../utils/notifications');


// ── Logo upload setup (for "Custom AI Applications" demo portal requests) ──
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `logo-${Date.now()}-${safe}`);
  },
});
const uploadLogo = multer({
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|svg|webp/;
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    allowed.test(ext) ? cb(null, true) : cb(new Error('Logo must be an image file (jpg, png, gif, svg, or webp)'));
  },
});

// ─── Spam mitigation ───────────────────────────────────────────────────────
// In-memory per-IP sliding window. Good enough for a single Node process;
// resets on deploy/restart, which is an acceptable tradeoff for a public
// form endpoint that doesn't warrant a new dependency or a DB table.
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const submitTimestamps = new Map(); // ip -> timestamps[]

function isRateLimited(ip) {
  const now = Date.now();
  const hits = (submitTimestamps.get(ip) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  hits.push(now);
  submitTimestamps.set(ip, hits);
  if (submitTimestamps.size > 5000) submitTimestamps.clear(); // crude unbounded-growth guard
  return hits.length > RATE_LIMIT_MAX;
}

const ensureTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS contact_submissions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      service VARCHAR(255),
      message TEXT NOT NULL,
      requirements TEXT,
      logo_url VARCHAR(500),
      status ENUM('new', 'read', 'archived') DEFAULT 'new',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  // Auto-migrate: add columns for pre-existing tables that predate the
  // demo-portal request fields.
  await pool.query('ALTER TABLE contact_submissions ADD COLUMN requirements TEXT').catch(() => {});
  await pool.query('ALTER TABLE contact_submissions ADD COLUMN logo_url VARCHAR(500)').catch(() => {});
};

// @route POST /api/contacts/submit
// @desc  Submit a public contact form. Accepts multipart/form-data so a
//        "Custom AI Applications" inquiry can attach a logo for the free
//        demo portal request; multer passes plain JSON/text-only submissions
//        straight through when there's no file to parse.
router.post('/submit', uploadLogo.single('logo'), async (req, res) => {
  const { name, email, subject, message, requirements, subscribeNewsletter, website } = req.body;

  // Honeypot: a field named to tempt bots that real visitors never see or
  // fill in (hidden off-screen in the form). Pretend success so bots don't
  // learn to avoid it, but skip the DB insert and emails entirely.
  if (website) {
    return res.status(201).json({ success: true, message: 'Contact form submitted successfully' });
  }

  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required' });
  }

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || '';
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many submissions. Please try again later.' });
  }

  try {
    await ensureTable();

    const logoUrl = req.file ? `/uploads/${req.file.filename}` : null;

    // 1. Insert into contact_submissions
    const [result] = await pool.query(
      'INSERT INTO contact_submissions (name, email, service, message, requirements, logo_url) VALUES (?, ?, ?, ?, ?, ?)',
      [name, email, subject || 'General Inquiry', message, requirements || null, logoUrl]
    );

    try {
      await require('../utils/sales').createSalesService(pool).captureLead({ email, name }, 'inquiry');
    } catch (error) { console.error('Failed to capture inquiry in sales pipeline:', error.message); }

    // 2. Handle Newsletter Opt-in
    if (subscribeNewsletter) {
      try {
        const nameParts = (name || '').split(' ');
        const first_name = nameParts[0] || '';
        const last_name = nameParts.slice(1).join(' ') || '';
        await pool.query(
          'INSERT INTO crm_contacts (email, first_name, last_name, list_id, status) VALUES (?, ?, ?, ?, "subscribed") ON DUPLICATE KEY UPDATE status = "subscribed"',
          [email, first_name, last_name, 1]
        );
        // Opting in again clears any earlier unsubscribe
        await pool.query('UPDATE newsletter_subscribers SET is_active = TRUE WHERE email = ?', [email]);
      } catch (crmErr) {
        console.error('Failed to add to CRM:', crmErr);
      }
    }

    // 3. Send Email Notifications
    try {
      const requirementsNote = requirements
        ? `<p><strong>Project Requirements:</strong><br/>${String(requirements).replace(/\n/g, '<br/>')}</p>`
        : '';
      const logoNote = logoUrl
        ? `<p><strong>Logo:</strong> <a href="https://evobrandconcepts.com/api${logoUrl}">${req.file.originalname}</a></p>`
        : '';
      // To Admin
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: ['info@evobrand.net', 'ksolomon68@gmail.com'],
        subject: `New Contact Form: ${subject || 'General Inquiry'}`,
        html: getEmailTemplate(`New Contact Form: ${subject || 'General Inquiry'}`, `
          <p><strong>Name:</strong> ${name}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Message:</strong><br/>${message.replace(/\\n/g, '<br/>')}</p>
          ${requirementsNote}
          ${logoNote}
        `)
      });
      // To User
      await sendEmail({
        from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
        to: email,
        subject: `We received your message`,
        html: getEmailTemplate(`We received your message`, `
          <p>Hi ${name},</p>
          <p>Thank you for reaching out to EVOBRAND. We have successfully received your message regarding <strong>${subject || 'General Inquiry'}</strong>.</p>
          <p>Our team will review your inquiry and get back to you within 1 business day.</p>
        `)
      });
    } catch (emailErr) {
      console.error('Email notification failed:', emailErr);
    }

    // 4. In-App Notification to Admins
    await notifyAdmins(
      'New Contact Form',
      `${name} submitted a new inquiry.`,
      '/admin',
      'user'
    ).catch(() => {});

    res.status(201).json({ success: true, message: 'Contact form submitted successfully' });
  } catch (error) {
    console.error('Contact submission error:', error);
    res.status(500).json({ error: 'Server error while submitting form' });
  }
});

// @route GET /api/contacts
// @desc  Get all contact form submissions (Admins only)
router.get('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    await ensureTable();
    const [rows] = await pool.query('SELECT * FROM contact_submissions ORDER BY created_at DESC');
    res.json(rows);
  } catch (error) {
    console.error('Fetch contacts error:', error);
    res.status(500).json({ error: 'Failed to fetch contact submissions' });
  }
});

// @route PUT /api/contacts/:id/status
// @desc  Update status of a contact submission
router.put('/:id/status', authenticateToken, requireAdmin, async (req, res) => {
  const { status } = req.body;
  if (!['new', 'read', 'archived'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  
  try {
    await pool.query('UPDATE contact_submissions SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true });
  } catch (error) {
    console.error('Update contact status error:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

module.exports = router;
