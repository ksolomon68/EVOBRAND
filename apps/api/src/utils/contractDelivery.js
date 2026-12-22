const fs = require('node:fs/promises');

const checkInstructions = 'Pay by check: Make checks payable to EVOBRAND Concepts LLC and mail to 144 Howe Circle, Italy, TX 76651. Include the invoice number on the memo line.';

function address(value, label) {
  const email = typeof value === 'string' ? value.trim() : '';
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) {
    throw new Error('Enter a valid ' + label + ' email address.');
  }
  return email;
}

function validateDelivery(req, res, next) {
  try {
    const body = req.body;
    const primary = body.clientEmail || body.status !== 'draft' ? address(body.clientEmail, 'signer') : '';
    const billingEmail = body.billingEmail ? address(body.billingEmail, 'billing') : '';
    const seen = new Set([primary.toLowerCase()]);
    const copies = [];
    for (const item of (body.reviewEmails || '').split(/[,;\n]/)) {
      if (!item.trim()) continue;
      const email = address(item, 'reviewer');
      if (!seen.has(email.toLowerCase())) copies.push(email);
      seen.add(email.toLowerCase());
    }
    if (copies.length > 20) throw new Error('Enter up to 20 review addresses.');
    if (copies.length && body.status !== 'draft' && !req.file &&
        (typeof body.reviewText !== 'string' || !body.reviewText.trim())) {
      throw new Error('The review copy is empty. Refresh the preview before sending.');
    }
    body.clientEmail = primary;
    req.delivery = { billingEmail, copies };
    if (body.contractData) body.contractData.delivery = req.delivery;
  } catch (error) {
    if (req.file) fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ error: error.message });
  }
  next();
}

// Deliver separate copies. Neither the signer invitation nor the list of
// other recipients belongs in the review message.
async function sendReviewCopies(req, sendEmail) {
  const { title, status, reviewText } = req.body;
  const { copies } = req.delivery;
  if (status === 'draft' || !copies.length) return [];
  const failed = [];
  const intro = 'EVOBRAND Concepts LLC sent you this agreement for review only. Only the designated signer can sign in the portal.';
  let attachments;
  if (req.file) {
    try {
      attachments = [{ filename: req.file.originalname, content: await fs.readFile(req.file.path) }];
    } catch {
      return copies;
    }
  }
  const text = intro + '\n\n' + (attachments ? 'The agreement is attached.' : reviewText);
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  for (const to of copies) {
    try {
      await sendEmail({ to, subject: 'Review copy of ' + title, text,
        html: '<div style="white-space:pre-wrap">' + escaped + '</div>', attachments });
    } catch {
      failed.push(to);
    }
  }
  return failed;
}

module.exports = { validateDelivery, sendReviewCopies, checkInstructions };
