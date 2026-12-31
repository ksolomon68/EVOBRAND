const { getEmailTemplate } = require('./emailTemplate');

function billable(ticket) {
  return ticket.status === 'closed' && Number(ticket.quoted_price) > 0 &&
    !Number(ticket.is_paid) && !Number(ticket.plan_covered) &&
    ticket.ticket_type !== 'plan_covered' && ticket.user_email;
}

function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function invoiceEmail(ticket) {
  const site = (process.env.APP_URL || 'https://evobrand.net').replace(/\/+$/, '');
  const number = 'SUP-' + ticket.id;
  const amount = Number(ticket.amount).toFixed(2);
  const subject = `EVOBRAND invoice ${number} — $${amount} USD`;
  const html = getEmailTemplate(`Invoice ${number}`, `
    <p>Hi ${escapeHtml(ticket.user_name || 'there')},</p>
    <p>Your support ticket #${ticket.id} has been closed.</p>
    <p>Issued ${ticket.issued}<br>Bill to: ${escapeHtml(ticket.user_email)}</p>
    <p>Support services — ${escapeHtml(ticket.subject)}</p>
    <p><strong>Amount due: $${amount} USD</strong></p>
    <p><a href="${site}/client-portal#my-tickets">Open support tickets</a>, select ticket
    #${ticket.id}, then choose <strong>Pay Now</strong> to pay securely.</p>`, null, site);
  return { to: ticket.user_email, subject, html };
}

function ticketInvoices({ pool, sendEmail, notifyAdmins }) {
  // Lock before checking the transition. Both close routes share one invoice
  // per ticket, including after a reply reopens the same unpaid work.
  async function update(ticketId, actor, changes) {
    const db = await pool.getConnection();
    try {
      await db.beginTransaction();
      const [[ticket]] = await db.query(
        `SELECT t.*, u.email AS user_email, u.name AS user_name FROM support_tickets t
         LEFT JOIN users u ON t.user_id = u.id WHERE t.id = ? FOR UPDATE`, [ticketId]);
      if (!ticket || (!actor.admin && ticket.user_id !== actor.id)) {
        await db.rollback();
        return { error: ticket ? 403 : 404 };
      }
      const { status, priority, quoted_price, is_paid, ticket_type } = changes;
      await db.query(
        `UPDATE support_tickets SET status = COALESCE(?, status), priority = COALESCE(?, priority),
          quoted_price = COALESCE(?, quoted_price), is_paid = COALESCE(?, is_paid),
          ticket_type = COALESCE(?, ticket_type) WHERE id = ?`,
        [status, priority, quoted_price, is_paid, ticket_type, ticket.id].map(v => v ?? null));
      let queued = false;
      if (status === 'closed' && ticket.status !== 'closed') {
        const [[saved]] = await db.query('SELECT * FROM support_tickets WHERE id = ?', [ticket.id]);
        if (billable({ ...saved, user_email: ticket.user_email })) {
          const [[existing]] = await db.query('SELECT ticket_id FROM ticket_invoices WHERE ticket_id = ?', [ticket.id]);
          if (!existing) {
            await db.query('INSERT INTO ticket_invoices (ticket_id, amount) VALUES (?, ?)', [ticket.id, saved.quoted_price]);
            queued = true;
          }
        }
      }
      await db.commit();
      return { ticket, queued };
    } catch (err) {
      await db.rollback();
      throw err;
    } finally {
      db.release();
    }
  }

  async function deliver(id) {
    // A lease prevents the retry worker and the request from sending together.
    const [claim] = await pool.query(
      `UPDATE ticket_invoices SET attempts = attempts + 1, next_attempt = DATE_ADD(NOW(), INTERVAL 5 MINUTE)
       WHERE ticket_id = ? AND sent_at IS NULL AND attempts < 5 AND next_attempt <= NOW()`, [id]);
    if (!claim.affectedRows) return;
    const [[row]] = await pool.query(
      `SELECT t.*, u.name AS user_name, u.email AS user_email, i.amount, i.attempts, DATE(i.created_at) AS issued
       FROM ticket_invoices i JOIN support_tickets t ON t.id = i.ticket_id
       LEFT JOIN users u ON u.id = t.user_id WHERE i.ticket_id = ?`, [id]);
    if (!row) return;
    if (!billable(row) || Number(row.amount) !== Number(row.quoted_price)) {
      await pool.query('DELETE FROM ticket_invoices WHERE ticket_id = ? AND sent_at IS NULL', [id]);
      return;
    }
    try {
      await sendEmail(invoiceEmail(row));
    } catch (err) {
      console.error('Ticket invoice delivery failed', id, err.message);
      if (row.attempts === 5) {
        await notifyAdmins('Ticket invoice delivery failed', `Review ticket #${id}. Its invoice could not be emailed after five attempts.`, '/client-portal#admin', 'invoice');
      }
      return;
    }
    await pool.query('UPDATE ticket_invoices SET sent_at = NOW() WHERE ticket_id = ?', [id]);
  }

  async function retry() {
    const [rows] = await pool.query(
      'SELECT ticket_id FROM ticket_invoices WHERE sent_at IS NULL AND attempts < 5 AND next_attempt <= NOW() ORDER BY next_attempt LIMIT 20');
    for (const row of rows) await deliver(row.ticket_id);
  }

  return { update, deliver, retry };
}

module.exports = { ticketInvoices };
