const { validateDelivery, sendReviewCopies } = require('../utils/contractDelivery');
const express = require('express');
const router = express.Router();
const pool = require('../db/connection');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { addToCustomersList } = require('../utils/crmHelpers');
const { getEmailTemplate } = require('../utils/emailTemplate');
const { sendEmail } = require('../utils/mailer');
const { createNotification } = require('../utils/notifications');
const { contractBilling } = require('../utils/contractBilling');

// ── Contract file upload setup ──────────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const contractUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}-${safe}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
  fileFilter: (req, file, cb) => {
    const ok = /\.(pdf|doc|docx)$/i.test(file.originalname);
    if (ok) return cb(null, true);
    const err = new Error('Only PDF, DOC, or DOCX files are supported');
    err.status = 400;
    cb(err);
  },
});

async function syncSalesContract(id) {
  try { await require('../utils/sales').createSalesService(pool).syncContract(id); }
  catch (error) { console.error('Failed to synchronize signed contract with sales pipeline:', error.message); }
}


const ensureTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS contracts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      client_user_id INT,
      client_email VARCHAR(255),
      title VARCHAR(255) NOT NULL,
      contract_data JSON NOT NULL,
      status ENUM('draft', 'sent', 'signed', 'canceled') DEFAULT 'sent',
      created_by INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      client_signature VARCHAR(255),
      client_signed_at TIMESTAMP NULL,
      FOREIGN KEY (client_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    )
  `);
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN client_user_id INT');
  } catch (e) {}
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN client_email VARCHAR(255)');
  } catch (e) {}
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN contract_data JSON');
  } catch (e) {}
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN created_by INT');
  } catch (e) {}
  try {
    await pool.query('ALTER TABLE contracts MODIFY COLUMN content TEXT NULL');
  } catch (e) {}
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN client_signature VARCHAR(255)');
  } catch (e) {} // Ignore if column already exists
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN client_signed_at TIMESTAMP NULL');
  } catch (e) {} // Ignore if column already exists
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN signer_ip VARCHAR(64)');
  } catch (e) {}
  try {
    await pool.query('ALTER TABLE contracts ADD COLUMN signer_user_agent VARCHAR(500)');
  } catch (e) {}
  try {
    await pool.query("ALTER TABLE contracts ADD COLUMN payment_status ENUM('unpaid','partial','paid') DEFAULT 'unpaid'");
  } catch (e) {}
  await contractBilling().ensureTable();
};

// @route POST /api/contracts — admin saves a contract and associates it with a client
router.post('/', authenticateToken, requireAdmin, validateDelivery, async (req, res) => {
  const { title, clientEmail, contractData, status } = req.body;
  if (!title || !contractData) {
    return res.status(400).json({ error: 'Title and contract data are required' });
  }

  try {
    await ensureTable();

    // Look up client user by email
    let clientUserId = null;
    if (clientEmail) {
      const [users] = await pool.query('SELECT id FROM users WHERE email = ?', [clientEmail]);
      if (users.length > 0) clientUserId = users[0].id;
    }

    const contractStatus = status || 'sent';
    const [result] = await pool.query(
      'INSERT INTO contracts (title, client_email, client_user_id, contract_data, created_by, status) VALUES (?, ?, ?, ?, ?, ?)',
      [title, clientEmail || null, clientUserId, JSON.stringify(contractData), req.user.id, contractStatus]
    );
    if (contractStatus === 'signed') await syncSalesContract(result.insertId);

    // Send email notification to client and copy to admin
    const failedRecipients = [];
    if (contractStatus !== 'draft' && clientEmail && clientEmail.includes('@')) {
      try {
        const clientInfo = contractData.clientInfo || contractData.partnerInfo || {};
        const project = contractData.project || {};
        const repName = clientInfo.repName || 'Representative';
        const companyName = clientInfo.companyName || 'Client';
        const isNda = contractData.agreementType === 'mutual-nda';

        const emailBody = `
          <p>Hi ${repName},</p>
          <p>A new ${isNda ? 'Mutual Non-Disclosure Agreement' : 'Services Agreement'} (<strong>${title}</strong>) has been prepared and sent to you by <strong>EVOBRAND Concepts LLC</strong>.</p>
          <p><strong>Agreement Summary:</strong></p>
          <ul>
            <li><strong>Client Company:</strong> ${companyName}</li>
            ${isNda ? `<li><strong>Purpose:</strong> ${contractData.nda?.purpose || 'Potential business relationship'}</li><li><strong>Governing State:</strong> ${contractData.nda?.state || 'Texas'}</li>` : `<li><strong>Estimated Completion:</strong> ${project.completion || 'N/A'}</li><li><strong>Governing State:</strong> ${project.state || 'N/A'}</li>`}
          </ul>
          <p>Please log in to your EVOBRAND Client Portal to review and sign the agreement electronically:</p>
          <p><a href="https://evobrandconcepts.com/login" style="color: #22c8e5; font-weight: bold; text-decoration: none;">Go to Client Portal</a></p>
          <p>If you don't have an active password yet, you can set one using the <strong>Forgot Password</strong> link on the login page.</p>
        `;

        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: [clientEmail, 'ks@evobrand.net'],
          subject: `New Contract Prepared: ${title}`,
          html: getEmailTemplate(`New Agreement Prepared`, emailBody)
        });
      } catch (emailErr) {
        failedRecipients.push(clientEmail);
        console.error('Failed to send contract notification email:', emailErr);
      }
    }

    failedRecipients.push(...await sendReviewCopies(req, sendEmail));
    res.status(201).json({ failedRecipients, message: 'Contract saved', id: result.insertId });
  } catch (error) {
    console.error('Save contract error:', error);
    res.status(500).json({ error: 'Server error saving contract' });
  }
});

// @route PUT /api/contracts/:id — admin updates a contract and resends notification
router.put('/:id', authenticateToken, requireAdmin, validateDelivery, async (req, res) => {
  const { title, clientEmail, contractData, status } = req.body;
  if (!title || !contractData) {
    return res.status(400).json({ error: 'Title and contract data are required' });
  }

  try {
    await ensureTable();

    const [existing] = await pool.query('SELECT status FROM contracts WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ error: 'Contract not found' });
    if (existing[0].status === 'signed') {
      return res.status(409).json({ error: 'Signed agreements are locked and cannot be edited. Create a new agreement instead.' });
    }

    // Look up client user by email
    let clientUserId = null;
    if (clientEmail) {
      const [users] = await pool.query('SELECT id FROM users WHERE email = ?', [clientEmail]);
      if (users.length > 0) clientUserId = users[0].id;
    }

    // Update contract in database
    const contractStatus = status || 'sent';
    await pool.query(
      'UPDATE contracts SET title = ?, client_email = ?, client_user_id = ?, contract_data = ?, status = ? WHERE id = ?',
      [title, clientEmail || null, clientUserId, JSON.stringify(contractData), contractStatus, req.params.id]
    );
    if (contractStatus === 'signed') await syncSalesContract(req.params.id);

    // Send email notification to the updated client email and copy to admin
    const failedRecipients = [];
    if (contractStatus !== 'draft' && clientEmail && clientEmail.includes('@')) {
      try {
        const clientInfo = contractData.clientInfo || {};
        const project = contractData.project || {};
        const repName = clientInfo.repName || 'Representative';
        const companyName = clientInfo.companyName || 'Client';

        const emailBody = `
          <p>Hi ${repName},</p>
          <p>The Services Agreement (<strong>${title}</strong>) has been updated and resent to you by <strong>EVOBRAND Concepts LLC</strong>.</p>
          <p><strong>Agreement Summary:</strong></p>
          <ul>
            <li><strong>Client Company:</strong> ${companyName}</li>
            <li><strong>Estimated Completion:</strong> ${project.completion || 'N/A'}</li>
            <li><strong>Governing State:</strong> ${project.state || 'N/A'}</li>
          </ul>
          <p>Please log in to your EVOBRAND Client Portal to review and sign the updated agreement electronically:</p>
          <p><a href="https://evobrandconcepts.com/login" style="color: #22c8e5; font-weight: bold; text-decoration: none;">Go to Client Portal</a></p>
          <p>If you don't have an active password yet, you can set one using the <strong>Forgot Password</strong> link on the login page.</p>
        `;

        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: [clientEmail, 'ks@evobrand.net'],
          subject: `Updated Contract Prepared: ${title}`,
          html: getEmailTemplate(`Agreement Updated`, emailBody)
        });
      } catch (emailErr) {
        failedRecipients.push(clientEmail);
        console.error('Failed to send updated contract notification email:', emailErr);
      }
    }

    failedRecipients.push(...await sendReviewCopies(req, sendEmail));
    res.json({ failedRecipients, message: 'Contract updated and resent successfully' });
  } catch (error) {
    console.error('Update contract error:', error);
    res.status(500).json({ error: 'Server error updating contract' });
  }
});

// @route POST /api/contracts/upload — admin uploads a contract file (PDF/DOC/DOCX)
// and sends it to a client to review, approve, and pay
router.post('/upload', authenticateToken, requireAdmin, contractUpload.single('file'), validateDelivery, async (req, res) => {
  const { title, clientEmail, fee, status } = req.body;
  if (!title || !clientEmail) {
    return res.status(400).json({ error: 'Title and client email are required' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'A contract file is required' });
  }

  try {
    await ensureTable();

    let clientUserId = null;
    const [users] = await pool.query('SELECT id FROM users WHERE email = ?', [clientEmail]);
    if (users.length > 0) clientUserId = users[0].id;

    const feeAmount = fee ? Number(fee) : 0;
    const contractData = {
      agreementType: 'uploaded',
      delivery: req.delivery,
      fileUrl: `/uploads/${req.file.filename}`,
      fileName: req.file.originalname,
      project: { fee: isNaN(feeAmount) ? 0 : feeAmount },
    };

    const contractStatus = status || 'sent';
    const [result] = await pool.query(
      'INSERT INTO contracts (title, client_email, client_user_id, contract_data, created_by, status) VALUES (?, ?, ?, ?, ?, ?)',
      [title, clientEmail, clientUserId, JSON.stringify(contractData), req.user.id, contractStatus]
    );
    if (contractStatus === 'signed') await syncSalesContract(result.insertId);

    const failedRecipients = [];
    if (contractStatus !== 'draft' && clientEmail.includes('@')) {
      try {
        const emailBody = `
          <p>Hi,</p>
          <p>A contract document (<strong>${title}</strong>) has been uploaded and sent to you by <strong>EVOBRAND Concepts LLC</strong> for review and approval.</p>
          ${feeAmount > 0 ? `<p><strong>Amount Due:</strong> $${feeAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>` : ''}
          <p>Please log in to your EVOBRAND Client Portal to review, approve, and ${feeAmount > 0 ? 'pay for' : 'sign'} the agreement:</p>
          <p><a href="https://evobrandconcepts.com/login" style="color: #22c8e5; font-weight: bold; text-decoration: none;">Go to Client Portal</a></p>
          <p>If you don't have an active password yet, you can set one using the <strong>Forgot Password</strong> link on the login page.</p>
        `;

        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: [clientEmail, 'ks@evobrand.net'],
          subject: `New Contract Uploaded: ${title}`,
          html: getEmailTemplate(`New Contract Uploaded`, emailBody)
        });
      } catch (emailErr) {
        failedRecipients.push(clientEmail);
        console.error('Failed to send uploaded contract notification email:', emailErr);
      }
    }

    failedRecipients.push(...await sendReviewCopies(req, sendEmail));
    res.status(201).json({ failedRecipients, message: 'Contract uploaded', id: result.insertId });
  } catch (error) {
    console.error('Upload contract error:', error);
    res.status(500).json({ error: error.message || 'Server error uploading contract' });
  }
});

const LIST_COLS = 'id, title, client_email, status, payment_status, contract_data, created_at';
// Trim contract_data down to the receipt and billing flags the list needs.
// invoices: this contract's contract_invoices rows.
function listRow(r, invoices = [], isAdmin = false) {
  let d = r.contract_data;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
  const { contract_data, ...rest } = r;
  const open = invoices.find(i => i.status === 'open');
  const row = {
    ...rest,
    deposit_received: !!d?.deposit || invoices.some(i => i.kind === 'deposit' && i.status === 'paid'),
    signed_offline: !!d?.offlineSignature,
    has_invoices: invoices.some(i => i.status !== 'void'),
    open_invoice: open ? { kind: open.kind, amount: open.amount_cents / 100, number: open.number, hostedUrl: open.hosted_url } : null,
  };
  if (isAdmin) row.billing_email = d?.delivery?.billingEmail || r.client_email;
  if (isAdmin && r.status === 'signed') {
    const next = contractBilling().planNext(r, invoices);
    row.next_invoice = next.kind ? { kind: next.kind, amount: next.amountCents / 100, full: !!next.full } : null;
  }
  return row;
}

async function invoicesByContract(ids) {
  const map = new Map();
  if (!ids.length) return map;
  const [rows] = await pool.query(
    'SELECT contract_id, kind, amount_cents, status, number, hosted_url FROM contract_invoices WHERE contract_id IN (?) ORDER BY id',
    [ids]
  );
  for (const r of rows) {
    if (!map.has(r.contract_id)) map.set(r.contract_id, []);
    map.get(r.contract_id).push(r);
  }
  return map;
}

// @route POST /api/contracts/import — admin uploads a contract document and
// gets Contract Builder data back (nothing is saved) so it can be re-issued in
// the EVOBRAND format with an electronic signature.
const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/\.(pdf|doc|docx)$/i.test(file.originalname)) return cb(null, true);
    const err = new Error('Only PDF, DOC, or DOCX files are supported');
    err.status = 400;
    cb(err);
  },
});
router.post('/import', authenticateToken, requireAdmin, (req, res, next) => {
  importUpload.single('file')(req, res, (err) => {
    if (err) return res.status(err.status || 400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'A contract file is required' });
  try {
    const { importContract } = require('../utils/contractImport');
    const result = await importContract(req.file.buffer, req.file.originalname);
    res.json({ ...result, fileName: req.file.originalname });
  } catch (error) {
    console.error('Contract import error:', error);
    res.status(error.status || 500).json({ error: error.message || 'Could not read this contract' });
  }
});

// @route GET /api/contracts — admin: all contracts; client: their own
router.get('/', authenticateToken, async (req, res) => {
  try {
    await ensureTable();

    let rows;
    if (req.user.is_admin) {
      [rows] = await pool.query(
        `SELECT ${LIST_COLS} FROM contracts ORDER BY created_at DESC`
      );
    } else {
      [rows] = await pool.query(
        `SELECT ${LIST_COLS} FROM contracts WHERE (client_user_id = ? OR client_email = ?) AND status != 'draft' ORDER BY created_at DESC`,
        [req.user.id, req.user.email]
      );
    }

    const invoices = await invoicesByContract(rows.map(r => r.id));
    res.json({ contracts: rows.map(r => listRow(r, invoices.get(r.id) || [], !!req.user.is_admin)) });
  } catch (error) {
    console.error('List contracts error:', error);
    res.status(500).json({ error: 'Server error fetching contracts' });
  }
});

// @route GET /api/contracts/:id — get one contract with full data
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    await ensureTable();

    const [rows] = await pool.query('SELECT * FROM contracts WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });

    const contract = rows[0];
    if (!req.user.is_admin && contract.client_user_id !== req.user.id && contract.client_email !== req.user.email) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!req.user.is_admin) {
      const data = typeof contract.contract_data === 'string' ? JSON.parse(contract.contract_data) : contract.contract_data;
      if (data) delete data.delivery;
      contract.contract_data = data;
    }
    res.json({ contract });
  } catch (error) {
    console.error('Get contract error:', error);
    res.status(500).json({ error: 'Server error fetching contract' });
  }
});

// @route PUT /api/contracts/:id/status — admin updates status
router.put('/:id/status', authenticateToken, requireAdmin, async (req, res) => {
  const { status } = req.body;
  if (!['draft', 'sent', 'signed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  try {
    await pool.query('UPDATE contracts SET status = ? WHERE id = ?', [status, req.params.id]);
    if (status === 'signed') await syncSalesContract(req.params.id);
    res.json({ message: 'Status updated' });
  } catch (error) {
    res.status(500).json({ error: 'Server error updating status' });
  }
});

// @route POST /api/contracts/:id/mark-signed — admin records a contract signed
// outside the portal (wet ink or scanned copy), optionally with the signed
// file and a deposit received, then lets the client know.
router.post('/:id/mark-signed', authenticateToken, requireAdmin, contractUpload.single('signedCopy'), async (req, res) => {
  const signerName = String(req.body.signerName || '').trim();
  if (!signerName) return res.status(400).json({ error: 'Signer name is required' });

  const dateOnly = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
  const signedDate = dateOnly(req.body.signedDate) || new Date().toISOString().slice(0, 10);
  const depositReceived = req.body.depositReceived === 'true' || req.body.depositReceived === true;
  const depositAmount = Number(req.body.depositAmount);
  const depositMethod = String(req.body.depositMethod || '').trim().slice(0, 60);
  const depositDate = dateOnly(req.body.depositDate) || signedDate;
  const notifyClient = req.body.notifyClient !== 'false';
  const sendInvoice = req.body.sendInvoice !== 'false';

  try {
    await ensureTable();
    const [rows] = await pool.query('SELECT * FROM contracts WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });
    const contract = rows[0];

    let data = contract.contract_data;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = {}; } }
    data = data || {};

    const prior = data.offlineSignature || {};
    data.offlineSignature = {
      signerName,
      signedAt: signedDate,
      fileUrl: req.file ? `/uploads/${req.file.filename}` : prior.fileUrl || null,
      fileName: req.file ? req.file.originalname : prior.fileName || null,
      recordedAt: new Date().toISOString(),
    };
    if (depositReceived) {
      data.deposit = {
        amount: isNaN(depositAmount) || depositAmount <= 0 ? null : depositAmount,
        method: depositMethod || null,
        receivedAt: depositDate,
      };
    }

    // A recorded deposit smaller than the fee leaves a balance to invoice later.
    const fee = Number(data.project?.fee) || 0;
    const depositStatus = data.deposit?.amount && fee && data.deposit.amount < fee ? 'partial' : 'paid';
    await pool.query(
      `UPDATE contracts SET status = 'signed', client_signature = ?, client_signed_at = ?, contract_data = ?${depositReceived ? `, payment_status = '${depositStatus}'` : ''} WHERE id = ?`,
      [signerName, `${signedDate} 12:00:00`, JSON.stringify(data), req.params.id]
    );
    await syncSalesContract(req.params.id);

    // No deposit in hand: bill what is due at signing, as the portal does.
    const invoice = !depositReceived && sendInvoice && contract.status !== 'signed'
      ? await contractBilling().sendInvoiceOnSigning(req.params.id)
      : null;

    if (contract.client_email) {
      const parts = signerName.split(' ');
      await addToCustomersList(contract.client_email, { firstName: parts[0], lastName: parts.slice(1).join(' ') || null });
    }

    if (notifyClient) {
      const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const dep = data.deposit && depositReceived ? data.deposit : null;
      const depText = dep
        ? `${dep.amount ? `$${dep.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ` : ''}deposit${dep.method ? ` by ${dep.method}` : ''} on ${fmtDate(dep.receivedAt)}`
        : '';

      let clientUserId = contract.client_user_id;
      if (!clientUserId && contract.client_email) {
        const [u] = await pool.query('SELECT id FROM users WHERE email = ?', [contract.client_email]);
        if (u.length) clientUserId = u[0].id;
      }
      await createNotification(
        clientUserId,
        'Signed contract received',
        `We received your signed copy of "${contract.title}"${depText ? ` and your ${depText}` : ''}.`,
        '/client-portal',
        'contract'
      );

      if (contract.client_email && contract.client_email.includes('@')) {
        try {
          const body = `
            <p>Hi${parts0(signerName)},</p>
            <p>Thank you. We've received your signed copy of <strong>${contract.title}</strong>, dated ${fmtDate(signedDate)}.</p>
            ${dep ? `<p>We've also received your ${depText}.</p>` : ''}
            <p>${data.offlineSignature.fileUrl ? 'The signed document is saved in your EVOBRAND Client Portal, where you can view or download it any time.' : 'The contract now shows as signed in your EVOBRAND Client Portal.'}</p>
            <p><a href="https://evobrandconcepts.com/login" style="color: #22c8e5; font-weight: bold; text-decoration: none;">Go to Client Portal</a></p>
          `;
          await sendEmail({
            from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
            to: [contract.client_email, 'ks@evobrand.net'],
            subject: `Signed Contract Received: ${contract.title}`,
            html: getEmailTemplate('Signed Contract Received', body),
          });
        } catch (emailErr) {
          console.error('Failed to send signed-contract receipt email:', emailErr);
        }
      }
    }

    res.json({ success: true, message: 'Contract marked signed', invoice });
  } catch (error) {
    console.error('Mark signed error:', error);
    res.status(500).json({ error: error.message || 'Server error marking contract signed' });
  }
});

// @route PUT /api/contracts/:id/payment — admin marks a contract paid or unpaid
// (paid by check, Stripe invoice or anything outside portal checkout).
router.put('/:id/payment', authenticateToken, requireAdmin, async (req, res) => {
  const status = req.body?.status;
  if (!['paid', 'unpaid'].includes(status)) return res.status(400).json({ error: 'status must be "paid" or "unpaid"' });
  try {
    await ensureTable();
    const [rows] = await pool.query('SELECT id, title, client_user_id, client_email, payment_status FROM contracts WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });
    const contract = rows[0];
    await pool.query('UPDATE contracts SET payment_status = ? WHERE id = ?', [status, req.params.id]);
    // Paid some other way: void open Stripe invoices so the reminders stop.
    if (status === 'paid') await contractBilling().voidOpenInvoices(req.params.id);

    if (status === 'paid' && contract.payment_status !== 'paid' && req.body?.notifyClient !== false) {
      let clientUserId = contract.client_user_id;
      if (!clientUserId && contract.client_email) {
        const [u] = await pool.query('SELECT id FROM users WHERE email = ?', [contract.client_email]);
        if (u.length) clientUserId = u[0].id;
      }
      await createNotification(clientUserId, 'Payment received', `Thank you. Your payment for "${contract.title}" has been received.`, '/client-portal', 'contract');
    }
    res.json({ success: true, payment_status: status });
  } catch (error) {
    console.error('Update contract payment error:', error);
    res.status(500).json({ error: 'Server error updating payment status' });
  }
});

function parts0(name) {
  const first = String(name || '').trim().split(' ')[0];
  return first ? ` ${first}` : '';
}

// @route POST /api/contracts/:id/sign — client signs contract
router.post('/:id/sign', authenticateToken, async (req, res) => {
  const { signature, acceptedElectronic = false } = req.body;
  if (!signature || signature.trim().length === 0) {
    return res.status(400).json({ error: 'Signature is required' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM contracts WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });
    
    const contract = rows[0];
    if (contract.client_user_id !== req.user.id && contract.client_email !== req.user.email) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (contract.status === 'signed') {
      return res.status(400).json({ error: 'Contract is already signed' });
    }

    const contractData = typeof contract.contract_data === 'string' ? JSON.parse(contract.contract_data) : contract.contract_data;
    if (contractData?.agreementType === 'mutual-nda' && acceptedElectronic !== true) {
      return res.status(400).json({ error: 'Electronic signature consent is required' });
    }

    await pool.query(
      'UPDATE contracts SET status = "signed", client_signature = ?, client_signed_at = NOW(), signer_ip = ?, signer_user_agent = ? WHERE id = ?',
      [signature.trim(), req.ip || null, String(req.get('user-agent') || '').slice(0, 500), req.params.id]
    );
    await syncSalesContract(req.params.id);

    // Stripe emails the invoice for what is due at signing right away.
    await ensureTable();
    const invoice = await contractBilling().sendInvoiceOnSigning(req.params.id);

    // Auto-add signer to Customers CRM list
    const nameParts = (req.user.name || '').split(' ');
    await addToCustomersList(req.user.email, { firstName: nameParts[0], lastName: nameParts.slice(1).join(' ') || null });

    try {
        await sendEmail({
          from: `"EVOBRAND" <${process.env.RESEND_FROM_EMAIL || 'info@evobrand.net'}>`,
          to: ['info@evobrand.net', 'ksolomon68@gmail.com'],
          subject: `Contract Signed: ${contract.title}`,
          html: `
            <div style="font-family: sans-serif; color: #333;">
              <h2>Contract Signed</h2>
              <p><strong>${req.user.name || req.user.email || 'A client'}</strong> has successfully signed the contract: <strong>${contract.title}</strong>.</p>
              <p><strong>Signature string:</strong> ${signature.trim()}</p>
              <p>Log in to your admin dashboard to view the signed contract.</p>
            </div>
          `
        });
    } catch (emailErr) {
      console.error('Failed to send contract signed email:', emailErr);
    }

    res.json({ success: true, message: 'Contract signed successfully', invoice });
  } catch (error) {
    console.error('Sign contract error:', error);
    res.status(500).json({ error: 'Server error signing contract' });
  }
});

// @route GET /api/contracts/:id/billing — fee, deposit, payments and invoices
router.get('/:id/billing', authenticateToken, async (req, res) => {
  try {
    await ensureTable();
    const [rows] = await pool.query('SELECT * FROM contracts WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });
    const contract = rows[0];
    if (!req.user.is_admin && contract.client_user_id !== req.user.id && contract.client_email !== req.user.email) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const billing = await contractBilling().summary(contract);
    if (!req.user.is_admin) delete billing.next;
    res.json({ billing });
  } catch (error) {
    console.error('Contract billing error:', error);
    res.status(500).json({ error: 'Server error loading billing' });
  }
});

// @route POST /api/contracts/:id/invoices — admin sends the next invoice
// (the deposit if it never went out, otherwise the final balance).
router.post('/:id/invoices', authenticateToken, requireAdmin, async (req, res) => {
  try {
    await ensureTable();
    const out = await contractBilling().sendInvoice(req.params.id, { kind: req.body?.kind });
    if (!out.sent) return res.status(409).json({ error: out.reason });
    res.status(201).json(out);
  } catch (error) {
    console.error('Send contract invoice error:', error);
    res.status(502).json({ error: `Stripe could not send the invoice: ${error.message}` });
  }
});

// @route DELETE /api/contracts/:id — admin deletes a contract
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id FROM contracts WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Contract not found' });

    // Unlink any project schedule pointing at this contract so it doesn't
    // dangle — client_projects.contract_id has no DB-level FK to enforce this.
    try {
      await pool.query('UPDATE client_projects SET contract_id = NULL WHERE contract_id = ?', [req.params.id]);
    } catch (e) {} // Ignore if client_projects table doesn't exist yet

    await pool.query('DELETE FROM contracts WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete contract error:', error);
    res.status(500).json({ error: 'Server error deleting contract' });
  }
});

module.exports = router;
