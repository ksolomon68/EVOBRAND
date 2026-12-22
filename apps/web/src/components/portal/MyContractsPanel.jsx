import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, X, Download, Clock, CheckCircle2, Send, CreditCard, Copy, Trash2, Loader2, ExternalLink, FileCheck2, Upload, Plus, ShieldCheck, Layers } from 'lucide-react';
import PaymentModal from './PaymentModal';
import MutualNdaDocument from '../contracts/MutualNdaDocument';

const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:5000/api'
  : (window.location.origin + '/api');

const GOLD = '#22c8e5';

const statusConfig = {
  sent: { label: 'Awaiting Signature', color: '#facc15', icon: Clock },
  signed: { label: 'Signed', color: '#34d399', icon: CheckCircle2 },
  draft: { label: 'Draft', color: '#8892a4', icon: Send },
};

const paymentStatusConfig = {
  paid:    { label: 'Paid', color: '#34d399' },
  partial: { label: 'Deposit paid', color: '#34d399' },
  unpaid:  { label: 'Unpaid', color: '#facc15' },
};

const money = (n) => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const invoiceWord = (inv) => (inv?.kind === 'deposit' ? 'deposit invoice' : 'invoice');

function CheckPayment({ number }) {
  return (
    <div className="text-sm text-white/80 leading-6">
      Make checks payable to <strong>EVOBRAND Concepts LLC</strong> and mail to
      {' '}144 Howe Circle, Italy, TX 76651. Include {number ? 'invoice ' + number : 'the invoice number'} on the memo line.
    </div>
  );
}

// Shown once right after a client signs, when Stripe has emailed the invoice.
function InvoiceNotice({ notice, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(4,8,15,0.88)' }} role="dialog" aria-modal="true" aria-labelledby="invoice-notice-title">
      <div className="w-full max-w-md rounded-2xl border border-white/10 p-7" style={{ background: 'linear-gradient(135deg, #0a1628 0%, #04080f 70%)' }}>
        <p className="text-emerald-400 text-[0.68rem] uppercase tracking-[0.18em] font-bold mb-2">Signed</p>
        <h2 id="invoice-notice-title" className="text-white font-bold text-xl mb-3">Your {invoiceWord(notice)} is on its way</h2>
        <p className="text-sm text-white/70 mb-6">
          Thank you for signing <strong className="text-white">{notice.title}</strong>. We've emailed your {invoiceWord(notice)}
          {notice.number ? <> ({notice.number})</> : null} for <strong className="text-white">{money(notice.amount)}</strong>.
          Pay online or mail a check.
        </p>
        <div className="mb-5"><CheckPayment number={notice.number} /></div>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl text-sm font-bold text-white/70 hover:bg-white/10">Later</button>
          {notice.hostedUrl && (
            <a href={notice.hostedUrl} target="_blank" rel="noreferrer" onClick={onClose} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm" style={{ background: GOLD, color: '#003258' }}>
              <CreditCard size={14} /> Pay {money(notice.amount)} now
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

const formatDate = (str) => {
  if (!str) return '-';
  return new Date(str).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

const resolveFileUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('http')) return url;
  const base = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000'
    : `${window.location.origin}/api`;
  return `${base}${url}`;
};

const longDate = (d) => {
  if (!d) return '';
  const dt = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d);
  return isNaN(dt) ? '' : dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

// Shown inside any contract view once EVOBRAND has recorded a signed copy
// received outside the portal and/or a deposit.
function ReceiptBanner({ data }) {
  const off = data?.offlineSignature;
  const dep = data?.deposit;
  if (!off && !dep) return null;
  const fileUrl = off?.fileUrl ? resolveFileUrl(off.fileUrl) : '';
  return (
    <div className="mb-4 rounded-2xl p-5 border border-emerald-400/25 bg-[#07111d] no-print">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-emerald-400 text-[0.68rem] uppercase tracking-[0.18em] font-bold">Received by EVOBRAND</p>
          {off && (
            <p className="flex items-start gap-2 text-sm text-white/85">
              <FileCheck2 size={16} className="text-emerald-400 mt-0.5 flex-shrink-0" />
              <span>Signed copy from <strong>{off.signerName}</strong>{off.signedAt && <> dated {longDate(off.signedAt)}</>}.</span>
            </p>
          )}
          {dep && (
            <p className="flex items-start gap-2 text-sm text-white/85">
              <CheckCircle2 size={16} className="text-emerald-400 mt-0.5 flex-shrink-0" />
              <span>
                Deposit received{dep.amount ? <> of <strong>{Number(dep.amount).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}</strong></> : ''}
                {dep.receivedAt && <> on {longDate(dep.receivedAt)}</>}{dep.method && <> by {dep.method}</>}.
              </span>
            </p>
          )}
        </div>
        {fileUrl && (
          <a href={fileUrl} target="_blank" rel="noreferrer" download={off.fileName || undefined} className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm" style={{ background: 'rgba(52,211,153,0.14)', color: '#34d399', border: '1px solid rgba(52,211,153,0.3)' }}>
            <Download size={14} /> Signed copy
          </a>
        )}
      </div>
    </div>
  );
}

function MarkSignedModal({ contract, onClose, onDone }) {
  const today = new Date().toISOString().slice(0, 10);
  const [signerName, setSignerName] = useState('');
  const [signedDate, setSignedDate] = useState(today);
  const [file, setFile] = useState(null);
  const [depositReceived, setDepositReceived] = useState(true);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositMethod, setDepositMethod] = useState('');
  const [depositDate, setDepositDate] = useState(today);
  const [notifyClient, setNotifyClient] = useState(true);
  // Only a contract being signed now bills at signing; one already signed has
  // had its chance (send later invoices from the list).
  const canInvoice = contract.status !== 'signed';
  const [sendInvoice, setSendInvoice] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!signerName.trim()) { setError('Enter the name of the person who signed.'); return; }
    setSaving(true); setError('');
    const fd = new FormData();
    fd.append('signerName', signerName.trim());
    fd.append('signedDate', signedDate);
    if (file) fd.append('signedCopy', file);
    fd.append('depositReceived', String(depositReceived));
    if (depositReceived) {
      fd.append('depositAmount', depositAmount);
      fd.append('depositMethod', depositMethod);
      fd.append('depositDate', depositDate);
    }
    fd.append('notifyClient', String(notifyClient));
    fd.append('sendInvoice', String(canInvoice && !depositReceived && sendInvoice));
    try {
      const res = await fetch(`${API_BASE}/contracts/${contract.id}/mark-signed`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('evobrand_token')}` },
        body: fd,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Could not save');
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const field = 'w-full px-4 py-2.5 rounded-xl text-sm bg-white/5 border border-white/10 text-white focus:outline-none focus:border-[#22c8e5]/50';
  const label = 'block text-xs font-bold uppercase tracking-wider text-white/55 mb-1.5';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.85)' }} role="dialog" aria-modal="true" aria-labelledby="mark-signed-title">
      <form onSubmit={submit} className="relative w-full max-w-lg rounded-2xl p-6 border border-white/10 bg-[#07111d] shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-[#22c8e5] text-[0.68rem] uppercase tracking-[0.18em] font-bold">Mark signed</p>
            <h2 id="mark-signed-title" className="text-white font-bold text-lg">{contract.title}</h2>
            <p className="text-xs text-white/50 mt-1">{contract.client_email}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10"><X size={18} /></button>
        </div>

        <div className="space-y-4">
          <div className="grid sm:grid-cols-[1fr_auto] gap-4">
            <div>
              <label htmlFor="ms-name" className={label}>Signed by</label>
              <input id="ms-name" className={field} value={signerName} onChange={e => setSignerName(e.target.value)} placeholder="Full name on the signature" autoFocus />
            </div>
            <div>
              <label htmlFor="ms-date" className={label}>Date signed</label>
              <input id="ms-date" type="date" className={field} value={signedDate} onChange={e => setSignedDate(e.target.value)} />
            </div>
          </div>

          <div>
            <span className={label}>Signed copy (PDF, DOC or DOCX)</span>
            <label htmlFor="ms-file" className="flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-white/20 text-sm text-white/70 cursor-pointer hover:border-[#22c8e5]/50">
              <Upload size={16} className="text-[#22c8e5]" />
              <span className="truncate">{file ? file.name : 'Choose the scanned document'}</span>
            </label>
            <input id="ms-file" type="file" accept=".pdf,.doc,.docx" className="sr-only" onChange={e => setFile(e.target.files?.[0] || null)} />
          </div>

          <label className="flex items-center gap-3 text-sm text-white/80 cursor-pointer">
            <input type="checkbox" checked={depositReceived} onChange={e => setDepositReceived(e.target.checked)} className="accent-[#22c8e5]" />
            Deposit received
          </label>

          {depositReceived && (
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="ms-amt" className={label}>Amount</label>
                <input id="ms-amt" type="number" min="0" step="0.01" inputMode="decimal" className={field} value={depositAmount} onChange={e => setDepositAmount(e.target.value)} placeholder="0.00" />
              </div>
              <div>
                <label htmlFor="ms-method" className={label}>Method</label>
                <input id="ms-method" className={field} value={depositMethod} onChange={e => setDepositMethod(e.target.value)} placeholder="Check, Zelle…" list="ms-methods" />
                <datalist id="ms-methods"><option value="Check" /><option value="Zelle" /><option value="Cash App" /><option value="Bank transfer" /><option value="Cash" /><option value="Card" /></datalist>
              </div>
              <div>
                <label htmlFor="ms-ddate" className={label}>Received</label>
                <input id="ms-ddate" type="date" className={field} value={depositDate} onChange={e => setDepositDate(e.target.value)} />
              </div>
            </div>
          )}

          {canInvoice && !depositReceived && (
            <label className="flex items-start gap-3 text-sm text-white/80 cursor-pointer">
              <input type="checkbox" checked={sendInvoice} onChange={e => setSendInvoice(e.target.checked)} className="accent-[#22c8e5] mt-1" />
              <span>Email the invoice due at signing to {contract.billing_email || contract.client_email}<span className="block text-xs text-white/45">Stripe sends it with a pay link, using the contract's deposit setting.</span></span>
            </label>
          )}

          <label className="flex items-center gap-3 text-sm text-white/80 cursor-pointer">
            <input type="checkbox" checked={notifyClient} onChange={e => setNotifyClient(e.target.checked)} className="accent-[#22c8e5]" />
            Email and notify the client
          </label>

          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl text-sm font-bold text-white/70 hover:bg-white/10">Cancel</button>
          <button type="submit" disabled={saving} className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm disabled:opacity-50" style={{ background: GOLD, color: '#003258' }}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <FileCheck2 size={14} />} {saving ? 'Saving…' : 'Mark signed'}
          </button>
        </div>
      </form>
    </div>
  );
}

function UploadedContractModal({ contract, data, onClose, onSign }) {
  const [signature, setSignature] = useState('');
  const [consented, setConsented] = useState(false);
  const [signing, setSigning] = useState(false);
  const fileUrl = resolveFileUrl(data.fileUrl);
  const isPdf = /\.pdf$/i.test(data.fileName || data.fileUrl || '');
  const fee = Number(data?.project?.fee);

  const handleSign = async () => {
    if (!signature.trim() || !consented) return;
    setSigning(true);
    await onSign(signature, true);
    setSigning(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-10 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.88)' }}>
      <div className="relative w-full max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 no-print">
          <div><p className="text-[#22c8e5] text-[0.68rem] uppercase tracking-[0.18em] font-bold">Contract document</p><h2 className="text-white font-bold text-lg">{contract.title}</h2></div>
          <div className="flex items-center gap-3">
            <a href={fileUrl} target="_blank" rel="noreferrer" download={data.fileName} className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm" style={{ background: GOLD, color: '#003258' }}><Download size={14} /> Download</a>
            <button onClick={onClose} aria-label="Close contract" className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10"><X size={20} /></button>
          </div>
        </div>

        <ReceiptBanner data={data} />
        <div className="bg-white rounded-xl overflow-hidden shadow-2xl" style={{ height: '70vh' }}>
          {isPdf ? (
            <iframe src={fileUrl} title={data.fileName || 'Contract document'} className="w-full h-full border-0" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-4 text-center p-10">
              <FileText size={40} className="text-[#003258]" />
              <p className="text-[#003258] font-semibold">{data.fileName}</p>
              <a href={fileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm" style={{ background: GOLD, color: '#003258' }}>
                <ExternalLink size={14} /> Open document
              </a>
            </div>
          )}
        </div>

        {contract.status === 'signed' ? (
          <div className="mt-6 rounded-2xl p-6 border border-emerald-400/20 bg-[#07111d] shadow-xl no-print flex items-center gap-3">
            <CheckCircle2 size={20} className="text-emerald-400" />
            <p className="text-sm text-white/80">
              Approved by <strong>{contract.client_signature}</strong>
              {contract.client_signed_at && ` on ${new Date(contract.client_signed_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`}.
            </p>
          </div>
        ) : contract.status !== 'draft' && (
          <div className="mt-6 rounded-2xl p-6 border border-[#22c8e5]/20 bg-[#07111d] shadow-xl no-print">
            <h3 className="text-lg font-bold text-white mb-2">Approve this contract</h3>
            <p className="text-sm text-white/55 mb-4">
              Your typed name becomes your electronic signature of approval.
              {!isNaN(fee) && fee > 0 && ` You'll be prompted to pay $${fee.toLocaleString('en-US', { minimumFractionDigits: 2 })} once approved.`}
            </p>
            <label className="flex items-start gap-3 mb-4 text-sm text-white/75 cursor-pointer">
              <input type="checkbox" checked={consented} onChange={(e) => setConsented(e.target.checked)} className="mt-1 accent-[#22c8e5]" />
              <span>I have reviewed the attached document, consent to use an electronic record and signature, and intend to approve and be bound by its terms.</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-4">
              <input type="text" autoComplete="name" placeholder="Type your full legal name" value={signature} onChange={(e) => setSignature(e.target.value)} className="flex-1 px-4 py-3 rounded-xl text-sm bg-white/5 border border-white/10 text-white focus:outline-none focus:border-[#22c8e5]/50" />
              <button onClick={handleSign} disabled={signing || !signature.trim() || !consented} className="px-8 py-3 rounded-xl font-bold text-sm disabled:opacity-45 uppercase tracking-wider" style={{ background: GOLD, color: '#003258' }}>{signing ? 'Approving…' : 'Approve contract'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function NdaContractModal({ contract, data, onClose, onSign }) {
  const [signature, setSignature] = useState('');
  const [consented, setConsented] = useState(false);
  const [signing, setSigning] = useState(false);
  const handleSign = async () => {
    if (!signature.trim() || !consented) return;
    setSigning(true);
    await onSign(signature, true);
    setSigning(false);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-10 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.88)' }}>
      <div className="relative w-full max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 no-print">
          <div><p className="text-[#22c8e5] text-[0.68rem] uppercase tracking-[0.18em] font-bold">Confidentiality agreement</p><h2 className="text-white font-bold text-lg">{contract.title}</h2></div>
          <div className="flex items-center gap-3">
            <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm" style={{ background: GOLD, color: '#003258' }}><Download size={14} /> Print / Download</button>
            <button onClick={onClose} aria-label="Close agreement" className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10"><X size={20} /></button>
          </div>
        </div>
        <ReceiptBanner data={data} />
        <MutualNdaDocument data={data} contract={contract} />
        {contract.status !== 'signed' && contract.status !== 'draft' && (
          <div className="mt-6 rounded-2xl p-6 border border-[#22c8e5]/20 bg-[#07111d] shadow-xl no-print">
            <h3 className="text-lg font-bold text-white mb-2">Sign the mutual NDA</h3>
            <p className="text-sm text-white/55 mb-4">Your typed name becomes your electronic signature. Both parties are bound by the same confidentiality duties.</p>
            <label className="flex items-start gap-3 mb-4 text-sm text-white/75 cursor-pointer">
              <input type="checkbox" checked={consented} onChange={(e) => setConsented(e.target.checked)} className="mt-1 accent-[#22c8e5]" />
              <span>I have reviewed the full agreement, consent to use an electronic record and signature, and intend to sign and be legally bound.</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-4">
              <input type="text" autoComplete="name" placeholder="Type your full legal name" value={signature} onChange={(e) => setSignature(e.target.value)} className="flex-1 px-4 py-3 rounded-xl text-sm bg-white/5 border border-white/10 text-white focus:outline-none focus:border-[#22c8e5]/50" />
              <button onClick={handleSign} disabled={signing || !signature.trim() || !consented} className="px-8 py-3 rounded-xl font-bold text-sm disabled:opacity-45 uppercase tracking-wider" style={{ background: GOLD, color: '#003258' }}>{signing ? 'Signing…' : 'Sign agreement'}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ContractModal({ contract, onClose, onSign, isAdmin, onEditContract }) {
  const [signature, setSignature] = useState('');
  const [signing, setSigning] = useState(false);

  const handleSign = async () => {
    if (!signature.trim()) return;
    setSigning(true);
    await onSign(signature);
    setSigning(false);
  };

  if (!contract) return null;
  const data = typeof contract.contract_data === 'string'
    ? JSON.parse(contract.contract_data)
    : contract.contract_data;
  if (data?.agreementType === 'mutual-nda') {
    return <NdaContractModal contract={contract} data={data} onClose={onClose} onSign={onSign} />;
  }
  if (data?.agreementType === 'uploaded') {
    return <UploadedContractModal contract={contract} data={data} onClose={onClose} onSign={onSign} />;
  }
  const { clientInfo = {}, project = {}, selectedServices = [], clauses = {} } = data;

  const agency = { name: 'EVOBRAND Concepts LLC', address: '144 Howe Circle, Italy, TX 76651', email: 'info@evobrand.net' };
  const fmtDate = (d) => { if (!d) return '[DATE]'; const dt = new Date(`${d}T00:00:00`); return isNaN(dt) ? d : dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); };
  const fmtCurrency = (v) => { const n = Number(v); return (!v || isNaN(n)) ? '$0.00' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }); };

  const serviceLabels = {
    'ai-app': 'Custom AI App', visual: 'AI Visual Content', docs: 'Intelligent Docs',
    video: 'AI Video Production', web: 'Web Development', wcag: 'WCAG Accessibility',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 overflow-y-auto" style={{ background: 'rgba(0,0,0,0.85)' }}>
      <div className="relative w-full max-w-3xl">
        <div className="flex items-center justify-between mb-4 no-print">
          <h2 className="text-white font-bold text-lg">{contract.title}</h2>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <button
                onClick={() => {
                  onEditContract(contract);
                  onClose();
                }}
                className="px-4 py-2 rounded-2xl font-bold text-sm transition-colors hover:bg-white/10"
                style={{ border: '1px solid rgba(255,255,255,0.2)', color: '#fff' }}
              >
                Edit &amp; Resend
              </button>
            )}
            <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 rounded-2xl font-bold text-sm transition-colors" style={{ background: GOLD, color: '#003258' }}>
              <Download size={14} /> Print / Download
            </button>
            <button onClick={onClose} className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors">
              <X size={20} />
            </button>
          </div>
        </div>

        <ReceiptBanner data={data} />
        {/* Contract document: renders identically to ContractBuilderPanel preview */}
        <div className="bg-white rounded p-10 shadow-2xl print-contract-preview" style={{ fontFamily: 'Times New Roman, serif' }}>
          <div className="text-black text-[0.9rem] leading-[1.8]">
            <h4 className="text-xl font-bold mb-2 text-center uppercase tracking-widest border-b-2 border-black pb-4">Services Agreement</h4>
            <p className="mt-6 mb-6">This Services Agreement (the &ldquo;Agreement&rdquo;) is entered into as of <strong>{fmtDate(project.startDate)}</strong> (the &ldquo;Effective Date&rdquo;), by and between:</p>

            <div className="mb-6">
              <p className="mb-2"><strong>{agency.name}</strong> (the &ldquo;Agency&rdquo;), located at {agency.address}, email {agency.email}; and</p>
              <p><strong>{clientInfo.companyName || '[CLIENT COMPANY NAME]'}</strong> (the &ldquo;Client&rdquo;), located at {clientInfo.address || '[CLIENT ADDRESS]'}, represented by {clientInfo.repName || '[REPRESENTATIVE NAME]'}{clientInfo.title ? `, ${clientInfo.title}` : ''}, email {clientInfo.email || '[CLIENT EMAIL]'}{clientInfo.phone ? `, phone ${clientInfo.phone}` : ''}.</p>
              <p className="mt-2">The Agency and the Client are each a &ldquo;Party&rdquo; and collectively the &ldquo;Parties.&rdquo;</p>
            </div>

            <h5 className="font-bold mt-6 mb-2 uppercase">1. Definitions</h5>
            <p className="mb-4">For purposes of this Agreement: &ldquo;Services&rdquo; means the work described in Section 2; &ldquo;Deliverables&rdquo; means the tangible and intangible work product furnished to the Client; &ldquo;Confidential Information&rdquo; means non-public information disclosed by either Party; and &ldquo;Fees&rdquo; means the amounts payable under Section 3.</p>

            <h5 className="font-bold mt-6 mb-2 uppercase">2. Scope of Services</h5>
            <p className="mb-2">The Agency shall provide the following Services:</p>
            <ul className="list-disc pl-8 mb-3">
              {selectedServices.length === 0 && <li><em>No services selected.</em></li>}
              {selectedServices.map(id => { const s = serviceLabels[id] || id; return <li key={id}><strong>{s}</strong></li>; })}
            </ul>
            <p className="mb-4 whitespace-pre-line"><strong>Project Description:</strong> {project.description || '[Project description to be provided by the Client.]'}</p>

            <h5 className="font-bold mt-6 mb-2 uppercase">3. Fees &amp; Payment Terms</h5>
            <p className="mb-4">The total fee for the Services is <strong>{fmtCurrency(project.fee)}</strong>, payable on the following basis: <strong>{project.payment}</strong>. {project.invoiceDays ? `Each invoice is due within ${project.invoiceDays} days of its date.` : 'All invoices are due upon receipt.'} Any amount not paid when due shall accrue interest at 1.5% per month, and the Agency reserves the right to suspend Services upon written notice until all past-due amounts are paid in full.</p>

            <h5 className="font-bold mt-6 mb-2 uppercase">4. Project Timeline &amp; Deliverables</h5>
            <p className="mb-4">The engagement shall commence on <strong>{fmtDate(project.startDate)}</strong>, with an estimated completion of <strong>{project.completion}</strong>. Timeline estimates are contingent upon the Client's timely provision of materials, approvals, and feedback.</p>

            <h5 className="font-bold mt-6 mb-2 uppercase">5. Revisions &amp; Change Orders</h5>
            <p className="mb-4">This Agreement includes <strong>{project.revisions === 'Unlimited' ? 'unlimited' : project.revisions}</strong> round{project.revisions === '1' ? '' : 's'} of revisions per Deliverable. Revisions beyond the included allotment require a written change order signed by both Parties and may incur additional fees.</p>

            {clauses.ip && (<><h5 className="font-bold mt-6 mb-2 uppercase">6. Intellectual Property</h5><p className="mb-4">Upon the Agency&apos;s receipt of all Fees due, the Agency assigns to the Client all right, title, and interest in the final Deliverables, including source code, custom models, and assets. The Agency retains ownership of pre-existing tools and frameworks and grants the Client a perpetual, royalty-free license to use them solely as incorporated in the Deliverables.</p></>)}

            {clauses.nda && (<><h5 className="font-bold mt-6 mb-2 uppercase">7. Confidentiality &amp; NDA</h5><p className="mb-4">Each Party shall hold the other Party&apos;s Confidential Information in strict confidence, use it solely to perform this Agreement, and protect it with SOC 2-aligned safeguards. Upon termination or written request, the receiving Party shall promptly return or securely destroy all Confidential Information. These obligations survive termination for five (5) years.</p></>)}

            <h5 className="font-bold mt-6 mb-2 uppercase">8. Warranties &amp; Disclaimers</h5>
            <p className="mb-4">The Agency warrants that the Services will be performed in a professional and workmanlike manner consistent with generally accepted industry standards. EXCEPT FOR THE EXPRESS WARRANTY ABOVE, THE SERVICES AND DELIVERABLES ARE PROVIDED &quot;AS IS,&quot; AND THE AGENCY DISCLAIMS ALL OTHER WARRANTIES, WHETHER EXPRESS, IMPLIED, OR STATUTORY.</p>

            {clauses.sla && (<><h5 className="font-bold mt-6 mb-2 uppercase">9. Service Level Agreement</h5><p className="mb-4">The Agency shall use commercially reasonable efforts to maintain 99.9% uptime for deployed infrastructure, measured monthly and excluding scheduled maintenance. The Agency shall provide 24/7 priority support with a one-hour target response time for critical incidents.</p></>)}

            {clauses.wcag_clause && (<><h5 className="font-bold mt-6 mb-2 uppercase">10. WCAG Accessibility Compliance</h5><p className="mb-4">The Agency guarantees that all delivered digital properties will conform to WCAG 2.1 Level AA at the time of delivery. The Agency shall remediate, at no additional cost, any nonconformity identified within thirty (30) days of delivery, provided the Client has not modified the Deliverables.</p></>)}

            {clauses.ai_ethics && (<><h5 className="font-bold mt-6 mb-2 uppercase">11. Responsible AI &amp; Ethics</h5><p className="mb-4">The Agency shall develop and deploy all AI systems in accordance with responsible AI principles, including bias mitigation, data privacy, transparency, and explainability. The Agency shall not use the Client&apos;s Confidential Information to train models for third parties without written consent.</p></>)}

            {clauses.liability && (<><h5 className="font-bold mt-6 mb-2 uppercase">12. Limitation of Liability</h5><p className="mb-4">TO THE MAXIMUM EXTENT PERMITTED BY LAW, THE AGENCY&apos;S TOTAL CUMULATIVE LIABILITY SHALL NOT EXCEED THE TOTAL FEES ACTUALLY PAID BY THE CLIENT DURING THE THREE (3) MONTHS IMMEDIATELY PRECEDING THE EVENT GIVING RISE TO THE CLAIM. IN NO EVENT SHALL EITHER PARTY BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR FOR LOST PROFITS OR DATA.</p></>)}

            {clauses.indemnification && (<><h5 className="font-bold mt-6 mb-2 uppercase">13. Indemnification</h5><p className="mb-4">Each Party (the &ldquo;Indemnifying Party&rdquo;) shall defend, indemnify, and hold harmless the other Party from third-party claims arising out of the Indemnifying Party&apos;s breach of this Agreement, negligence, or willful misconduct. The Agency shall additionally indemnify the Client against third-party claims alleging that the Deliverables infringe such third party&apos;s intellectual property rights, excluding claims arising from Client-supplied materials.</p></>)}

            {clauses.termination && (<><h5 className="font-bold mt-6 mb-2 uppercase">14. Termination</h5><p className="mb-4">Either Party may terminate for cause if the other Party materially breaches this Agreement and fails to cure such breach within fourteen (14) days after written notice. Either Party may terminate for convenience upon thirty (30) days&apos; prior written notice. Upon termination, the Client shall pay for all Services performed through the effective date of termination.</p></>)}

            {clauses.force_majeure && (<><h5 className="font-bold mt-6 mb-2 uppercase">15. Force Majeure</h5><p className="mb-4">Neither Party shall be liable for delays caused by events beyond its reasonable control, including acts of God, natural disasters, war, terrorism, governmental action, labor disputes, epidemics, or failures of third-party service providers. If a force majeure event continues for more than sixty (60) days, either Party may terminate upon written notice.</p></>)}

            <h5 className="font-bold mt-6 mb-2 uppercase">16. Dispute Resolution</h5>
            <p className="mb-4">{project.dispute === 'Binding Arbitration (AAA)' ? `Any dispute shall be resolved by final and binding arbitration administered by the AAA under its Commercial Arbitration Rules in ${project.state}. Each Party waives any right to a jury trial and to participate in a class action.` : project.dispute === 'Mediation then Litigation' ? `The Parties shall first attempt to resolve disputes through non-binding mediation. If unresolved within thirty (30) days, either Party may pursue litigation in the courts of ${project.state}.` : `Disputes shall be resolved exclusively through litigation in the courts of ${project.state}, and each Party consents to the personal jurisdiction of such courts.`}</p>

            <h5 className="font-bold mt-6 mb-2 uppercase">17. Governing Law</h5>
            <p className="mb-4">This Agreement shall be governed by and construed in accordance with the laws of the State of <strong>{project.state}</strong>, without regard to its conflict-of-laws principles.</p>

            <h5 className="font-bold mt-6 mb-2 uppercase">18. General Provisions</h5>
            <p className="mb-4"><strong>Entire Agreement.</strong> This Agreement constitutes the entire agreement between the Parties. <strong>Amendments</strong> must be in writing signed by both Parties. <strong>Severability:</strong> if any provision is unenforceable, the remainder stays in effect. <strong>No Waiver.</strong> Failure to enforce any provision is not a waiver. <strong>Electronic Signatures</strong> have the same legal effect as original signatures.</p>

            <p className="mb-12 mt-6">IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 sm:gap-12 mt-8">
              <div>
                <div className="border-b border-black mb-2 pb-1 text-xl" style={{ fontFamily: "'Brush Script MT', cursive" }}>Keisha Solomon</div>
                <p className="text-sm font-bold uppercase">Agency: {agency.name}</p>
                <p className="text-sm">Name: Keisha Solomon</p>
                <p className="text-sm">Title: CEO, {agency.name}</p>
                <p className="text-sm">Date: {fmtDate(project.startDate)}</p>
              </div>
              <div>
                <div className="border-b border-black mb-2 pb-1 text-xl" style={{ fontFamily: "'Brush Script MT', cursive", minHeight: '2rem' }}>
                  {contract.client_signature || ''}
                </div>
                <p className="text-sm font-bold uppercase">Client: {clientInfo.companyName || '[COMPANY]'}</p>
                <p className="text-sm">Name: {contract.client_signature || clientInfo.repName || '[REPRESENTATIVE]'}{clientInfo.title ? `, ${clientInfo.title}` : ''}</p>
                {contract.client_signed_at && (
                  <p className="text-sm">Date: {new Date(contract.client_signed_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* E-Signature Form */}
        {contract.status !== 'signed' && contract.status !== 'draft' && (
          <div className="mt-6 bg-[rgba(10,22,40,0.9)] rounded-xl p-6 border border-[rgba(34,200,229,0.2)] shadow-xl no-print">
            <h3 className="text-lg font-bold text-white mb-2">Electronic Signature</h3>
            <p className="text-sm text-white/60 mb-4">By typing your name below, you agree to the terms of this Services Agreement.</p>
            <div className="flex flex-col sm:flex-row gap-4">
              <input
                type="text"
                placeholder="Type your full legal name"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                className="flex-1 px-4 py-3 rounded-2xl text-sm bg-white/5 border border-white/10 text-white focus:outline-none focus:border-[#22c8e5]/50"
              />
              <button
                onClick={handleSign}
                disabled={signing || !signature.trim()}
                className="px-8 py-3 rounded-2xl font-bold text-sm transition-all disabled:opacity-50 uppercase tracking-widest whitespace-nowrap"
                style={{ background: GOLD, color: '#003258' }}
              >
                {signing ? 'Signing...' : 'Sign Agreement'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MyContractsPanel({ user, onEditContract, onDuplicateContract, onNewContract, onUploadContract, onNewNda, onStartProject, onOpenProjects }) {
  const isAdmin = user?.is_admin === 1 || user?.is_admin === true;
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [paymentModal, setPaymentModal] = useState(null); // { type, id, amount, description }
  const [invoiceNotice, setInvoiceNotice] = useState(null); // { title, kind, amount, number, hostedUrl }
  const [invoicingId, setInvoicingId] = useState(null);
  const sendInvoice = async (contract) => {
    const next = contract.next_invoice;
    if (!next) return;
    const what = next.kind === 'deposit' ? 'deposit invoice' : next.full ? 'invoice' : 'final invoice';
    if (!window.confirm(`Email ${contract.billing_email || contract.client_email} the ${what} for ${money(next.amount)}? Stripe sends it with a pay link and reminders.`)) return;
    setInvoicingId(contract.id);
    try {
      const res = await fetch(`${API_BASE}/contracts/${contract.id}/invoices`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('evobrand_token')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: next.kind }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Could not send the invoice');
      await fetchContracts();
    } catch (err) {
      alert(err.message);
    } finally {
      setInvoicingId(null);
    }
  };
  const [deletingId, setDeletingId] = useState(null);
  const [markSigned, setMarkSigned] = useState(null);
  // Admins: which contracts already have a project, so signed ones can offer "Start project".
  const [projectContractIds, setProjectContractIds] = useState(new Set());

  const fetchContracts = async () => {
    try {
      const token = localStorage.getItem('evobrand_token');
      const res = await fetch(`${API_BASE}/contracts`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setContracts(data.contracts || []);
    } catch (err) {
      console.error('Failed to fetch contracts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContracts();
    if (isAdmin && onStartProject) {
      fetch(`${API_BASE}/projects`, { headers: { Authorization: `Bearer ${localStorage.getItem('evobrand_token')}` } })
        .then(r => (r.ok ? r.json() : null))
        .then(out => setProjectContractIds(new Set((out?.projects || []).map(p => p.contract_id).filter(Boolean))))
        .catch(() => {});
    }
    // Admins: pick up any Stripe checkout payment that never got recorded.
    if (isAdmin) {
      fetch(`${API_BASE}/payments/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('evobrand_token')}` },
      })
        .then(r => (r.ok ? r.json() : null))
        .then(out => { if (out?.updated?.length) fetchContracts(); })
        .catch(() => {});
    }
  }, []);

  const [payingId, setPayingId] = useState(null);
  const setPayment = async (contract, status) => {
    if (status === 'unpaid' && !window.confirm(`Mark "${contract.title}" as unpaid? The client will see Pay Now again.`)) return;
    setPayingId(contract.id);
    try {
      const res = await fetch(`${API_BASE}/contracts/${contract.id}/payment`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${localStorage.getItem('evobrand_token')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not update payment');
      setContracts(prev => prev.map(c => (c.id === contract.id ? { ...c, payment_status: status } : c)));
    } catch (err) {
      alert(err.message);
    } finally {
      setPayingId(null);
    }
  };

  const openContract = async (id) => {
    try {
      const token = localStorage.getItem('evobrand_token');
      const res = await fetch(`${API_BASE}/contracts/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setSelected(data.contract);
    } catch (err) {
      console.error('Failed to fetch contract:', err);
    }
  };

  const handleDeleteContract = async (contract) => {
    if (!window.confirm(`Delete contract "${contract.title}"? This cannot be undone.`)) return;
    setDeletingId(contract.id);
    try {
      const res = await fetch(`${API_BASE}/contracts/${contract.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('evobrand_token')}` },
      });
      if (!res.ok) throw new Error('Delete failed');
      setContracts(prev => prev.filter(c => c.id !== contract.id));
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSignContract = async (signature, acceptedElectronic = false) => {
    try {
      const token = localStorage.getItem('evobrand_token');
      const res = await fetch(`${API_BASE}/contracts/${selected.id}/sign`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ signature, acceptedElectronic })
      });
      if (res.ok) {
        // Refresh the selected contract and the list
        await openContract(selected.id);
        const res2 = await fetch(`${API_BASE}/contracts`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        const data2 = await res2.json();
        if (res2.ok) setContracts(data2.contracts || []);

        // Stripe emailed the invoice for what is due at signing: say so and
        // offer to pay it now.
        const out = await res.json().catch(() => ({}));
        if (out?.invoice?.sent) setInvoiceNotice({ title: selected.title, ...out.invoice.invoice });
      }
    } catch (err) {
      console.error('Failed to sign contract:', err);
    }
  };

  return (
    <>
      {isAdmin ? (
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white mb-1">Contracts</h1>
            <p className="text-evo-fog">Create, send and track agreements. Signed contracts can start a project in one click.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onNewContract && <button type="button" onClick={onNewContract} className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold" style={{ background: GOLD, color: '#003258' }}><Plus size={15} /> New contract</button>}
            {onUploadContract && <button type="button" onClick={onUploadContract} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10"><Upload size={15} /> Upload contract</button>}
            {onNewNda && <button type="button" onClick={onNewNda} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10"><ShieldCheck size={15} /> Mutual NDA</button>}
          </div>
        </div>
      ) : (
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-1">My Contracts</h1>
          <p className="text-evo-fog">Review, sign, and download agreements sent to you by EVOBRAND.</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-[#22c8e5]/20 border-t-[#22c8e5] rounded-full animate-spin" />
        </div>
      ) : contracts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5" style={{ background: 'rgba(34,200,229,0.08)', border: '1px solid rgba(34,200,229,0.15)' }}>
            <FileText size={28} style={{ color: GOLD }} />
          </div>
          <h3 className="text-white font-bold text-lg mb-2">No contracts yet</h3>
          <p className="text-evo-fog text-sm">{isAdmin ? 'Create one with New contract, or from a lead in the sales pipeline.' : 'Contracts sent to you by EVOBRAND will appear here.'}</p>
        </div>
      ) : (
        <div className="space-y-4 max-w-3xl">
          {contracts.map(c => {
            const cfg = statusConfig[c.status] || statusConfig.sent;
            const StatusIcon = cfg.icon;
            const isSignedUnpaid = c.status === 'signed' && c.payment_status !== 'paid';
            return (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className="flex flex-wrap items-center gap-x-5 gap-y-4 p-6 rounded-2xl border transition-all"
                style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.07)' }}
                onMouseEnter={e => e.currentTarget.style.borderColor = `${GOLD}30`}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'}
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 cursor-pointer"
                  style={{ background: 'rgba(34,200,229,0.08)' }}
                  onClick={() => openContract(c.id)}
                >
                  <FileText size={22} style={{ color: GOLD }} />
                </div>
                <div className="flex-1 basis-56 min-w-0 cursor-pointer" onClick={() => openContract(c.id)}>
                  <p className="text-white font-bold line-clamp-2" title={c.title}>{c.title}</p>
                  <p className="text-evo-fog text-xs mt-0.5 whitespace-nowrap">{formatDate(c.created_at)}</p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3 ml-auto">
                  {isAdmin && (
                    <>
                      <button
                        title={c.status === 'signed' ? 'Attach a signed copy or record a deposit' : 'Record a contract signed outside the portal'}
                        onClick={(e) => { e.stopPropagation(); setMarkSigned(c); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all hover:bg-emerald-400/20"
                        style={{ background: 'rgba(52,211,153,0.1)', color: '#34d399', border: '1px solid rgba(52,211,153,0.25)' }}
                      >
                        <FileCheck2 size={11} /> {c.status !== 'signed' ? 'Mark signed' : c.signed_offline ? 'Update receipt' : 'Add receipt'}
                      </button>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          const full = await fetch(`${API_BASE}/contracts/${c.id}`, {
                            headers: { 'Authorization': `Bearer ${localStorage.getItem('evobrand_token')}` },
                          }).then(r => r.json()).catch(() => null);
                          if (full?.contract) {
                            onEditContract(full.contract);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all hover:bg-white/10"
                        style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.8)', border: '1px solid rgba(255,255,255,0.12)' }}
                      >
                        Edit &amp; Resend
                      </button>
                      <button
                        title="Duplicate to new draft"
                        onClick={async (e) => {
                          e.stopPropagation();
                          const full = await fetch(`${API_BASE}/contracts/${c.id}`, {
                            headers: { 'Authorization': `Bearer ${localStorage.getItem('evobrand_token')}` },
                          }).then(r => r.json()).catch(() => null);
                          if (full?.contract && onDuplicateContract) {
                            onDuplicateContract(full.contract);
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all hover:bg-white/10"
                        style={{ background: 'rgba(34,200,229,0.08)', color: '#22c8e5', border: '1px solid rgba(34,200,229,0.2)' }}
                      >
                        <Copy size={11} /> Duplicate
                      </button>
                      <button
                        title="Delete contract"
                        onClick={(e) => { e.stopPropagation(); handleDeleteContract(c); }}
                        disabled={deletingId === c.id}
                        className="p-1.5 rounded-lg text-evo-fog hover:text-red-400 transition-colors disabled:opacity-50"
                      >
                        {deletingId === c.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      </button>
                    </>
                  )}
                  {isAdmin && c.status === 'signed' && onStartProject && (
                    projectContractIds.has(c.id) ? (
                      <button type="button" onClick={(e) => { e.stopPropagation(); onOpenProjects?.(); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-white/70 border border-white/15 hover:bg-white/10">
                        <Layers size={11} /> View project
                      </button>
                    ) : (
                      <button type="button" onClick={(e) => { e.stopPropagation(); onStartProject(c); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider"
                        style={{ background: GOLD, color: '#003258' }}>
                        <Layers size={11} /> Start project
                      </button>
                    )
                  )}
                  {isAdmin && c.status === 'signed' && (
                    <button
                      title={c.payment_status === 'paid' ? 'Paid. Click to mark unpaid' : 'Record a payment made outside portal checkout'}
                      onClick={(e) => { e.stopPropagation(); setPayment(c, c.payment_status === 'paid' ? 'unpaid' : 'paid'); }}
                      disabled={payingId === c.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                      style={c.payment_status === 'paid'
                        ? { background: 'rgba(52,211,153,0.12)', color: '#34d399', border: '1px solid rgba(52,211,153,0.3)' }
                        : { background: 'rgba(250,204,21,0.1)', color: '#facc15', border: '1px solid rgba(250,204,21,0.3)' }}
                    >
                      {payingId === c.id ? <Loader2 size={11} className="animate-spin" /> : c.payment_status === 'paid' ? <CheckCircle2 size={11} /> : <CreditCard size={11} />}
                      {c.payment_status === 'paid' ? (c.deposit_received && !c.has_invoices ? 'Deposit received' : 'Paid') : 'Mark paid'}
                    </button>
                  )}
                  {isAdmin && c.payment_status === 'partial' && (
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider" style={{ background: 'rgba(52,211,153,0.12)', color: '#34d399' }}>Deposit paid</span>
                  )}
                  {isAdmin && c.open_invoice && (
                    <a
                      href={c.open_invoice.hostedUrl || undefined}
                      target="_blank" rel="noreferrer"
                      title={`Stripe invoice${c.open_invoice.number ? ` ${c.open_invoice.number}` : ''}, awaiting payment`}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider"
                      style={{ background: 'rgba(250,204,21,0.1)', color: '#facc15', border: '1px solid rgba(250,204,21,0.3)' }}
                    >
                      <ExternalLink size={11} /> {c.open_invoice.kind === 'deposit' ? 'Deposit' : 'Invoice'} sent · {money(c.open_invoice.amount)}
                    </a>
                  )}
                  {isAdmin && c.next_invoice && !c.open_invoice && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); sendInvoice(c); }}
                      disabled={invoicingId === c.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider disabled:opacity-50"
                      style={{ background: 'rgba(34,200,229,0.12)', color: GOLD, border: '1px solid rgba(34,200,229,0.3)' }}
                    >
                      {invoicingId === c.id ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                      Send {c.next_invoice.kind === 'deposit' ? 'deposit' : c.next_invoice.full ? '' : 'final '}invoice · {money(c.next_invoice.amount)}
                    </button>
                  )}
                  {!isAdmin && c.open_invoice?.hostedUrl && (
                    <a
                      href={c.open_invoice.hostedUrl}
                      target="_blank" rel="noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all hover:brightness-110"
                      style={{ background: 'rgba(34,200,229,0.12)', color: GOLD, border: '1px solid rgba(34,200,229,0.25)' }}
                    >
                      <CreditCard size={13} /> Pay {invoiceWord(c.open_invoice)} · {money(c.open_invoice.amount)}
                    </a>
                  )}
                  {!isAdmin && c.status === 'signed' && c.payment_status === 'partial' && !c.open_invoice && (
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider" style={{ background: 'rgba(52,211,153,0.12)', color: '#34d399' }}>Deposit paid</span>
                  )}
                  {/* Contracts signed before Stripe invoicing keep card checkout. */}
                  {!isAdmin && isSignedUnpaid && c.payment_status !== 'partial' && !c.has_invoices && (
                    <button
                      onClick={async () => {
                        const full = await fetch(`${API_BASE}/contracts/${c.id}`, {
                          headers: { 'Authorization': `Bearer ${localStorage.getItem('evobrand_token')}` },
                        }).then(r => r.json()).catch(() => null);
                        const fee = Number(full?.contract?.contract_data
                          ? (typeof full.contract.contract_data === 'string'
                              ? JSON.parse(full.contract.contract_data)
                              : full.contract.contract_data)?.project?.fee
                          : 0);
                        setPaymentModal({
                          type: 'contract',
                          id: c.id,
                          amount: fee || 0,
                          description: c.title,
                        });
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all"
                      style={{ background: 'rgba(34,200,229,0.12)', color: GOLD, border: '1px solid rgba(34,200,229,0.25)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(34,200,229,0.22)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'rgba(34,200,229,0.12)'}
                    >
                      <CreditCard size={13} /> Pay Now
                    </button>
                  )}
                  {!isAdmin && c.status === 'signed' && c.payment_status === 'paid' && (
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider" style={{ background: 'rgba(52,211,153,0.12)', color: '#34d399' }}>{c.deposit_received && !c.has_invoices ? 'Deposit received' : 'Paid'}</span>
                  )}
                  <StatusIcon size={14} style={{ color: cfg.color }} />
                  <span className="text-xs font-bold" style={{ color: cfg.color }}>{cfg.label}</span>
                </div>
                {!isAdmin && c.open_invoice && (
                  <details className="basis-full border-t border-white/10 pt-3">
                    <summary className="cursor-pointer font-semibold text-sm mb-2" style={{ color: GOLD }}>Pay by mailed check</summary>
                    <CheckPayment number={c.open_invoice.number} />
                  </details>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {selected && (
          <motion.div key="modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ContractModal
              contract={selected}
              onClose={() => setSelected(null)}
              onSign={handleSignContract}
              isAdmin={isAdmin}
              onEditContract={onEditContract}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {markSigned && (
        <MarkSignedModal
          contract={markSigned}
          onClose={() => setMarkSigned(null)}
          onDone={() => { setMarkSigned(null); fetchContracts(); }}
        />
      )}

      {invoiceNotice && <InvoiceNotice notice={invoiceNotice} onClose={() => setInvoiceNotice(null)} />}

      {paymentModal && (
        <PaymentModal
          type={paymentModal.type}
          id={paymentModal.id}
          amount={paymentModal.amount}
          description={paymentModal.description}
          onClose={() => setPaymentModal(null)}
        />
      )}
    </>
  );
}
