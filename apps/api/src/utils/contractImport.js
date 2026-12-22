// Turns an uploaded contract document (PDF, DOC or DOCX) into Contract Builder
// data, so it can be re-sent in the EVOBRAND Services Agreement format with an
// electronic signature. Contracts that came out of the builder are read field
// by field from the template wording; anything the template reader can't find
// is filled in by Gemini when a key is configured.
const AdmZip = require('adm-zip');
const WordExtractor = require('word-extractor');
const { PDFParse } = require('pdf-parse');

const SERVICES = [
  { id: 'ai-app', label: 'Custom AI App', hints: /\b(custom ai app|ai (application|agent|chatbot|assistant)|machine learning|llm)\b/i },
  { id: 'visual', label: 'AI Visual Content', hints: /\b(ai visual content|visual content|graphic design|imagery|brand visuals?)\b/i },
  { id: 'docs', label: 'Intelligent Docs', hints: /\b(intelligent docs|document (generation|automation))\b/i },
  { id: 'video', label: 'AI Video Production', hints: /\b(ai video production|video production|video editing)\b/i },
  { id: 'web', label: 'Web Development', hints: /\b(web development|website|web ?site|wordpress|landing page|web app)\b/i },
  { id: 'wcag', label: 'WCAG Accessibility', hints: /\b(wcag|accessibility|ada compliance)\b/i },
];
const SERVICE_IDS = SERVICES.map(s => s.id);
const CLAUSE_KEYS = ['nda', 'ip', 'sla', 'wcag_clause', 'ai_ethics', 'liability', 'indemnification', 'termination', 'force_majeure', 'late_payment'];
const DISPUTES = ['Binding Arbitration (AAA)', 'Mediation then Litigation', 'Litigation only'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

async function extractText(buffer, originalName) {
  const ext = (String(originalName).split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') {
    const parser = new PDFParse({ data: buffer });
    try { return (await parser.getText()).text || ''; } finally { await parser.destroy(); }
  }
  if (ext === 'docx') {
    const entry = new AdmZip(buffer).getEntry('word/document.xml');
    const xml = entry ? entry.getData().toString('utf-8') : '';
    return xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<w:tab\/>/g, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  }
  if (ext === 'doc') return (await new WordExtractor().extract(buffer)).getBody() || '';
  throw new Error('Unsupported file type. Please upload a PDF, DOC or DOCX file.');
}

const clean = (s) => String(s || '')
  .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
  .replace(/[ \t ]+/g, ' ')
  .replace(/ ?\n ?/g, '\n');

function toISODate(text) {
  if (!text) return '';
  const s = String(text).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (m) {
    const mi = MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3)));
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return '';
}

const money = (s) => {
  const n = Number(String(s || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

// Reads a contract produced by the EVOBRAND Contract Builder.
function parseTemplate(raw) {
  const text = clean(raw);
  const flat = text.replace(/\n+/g, ' ');
  const out = { clientInfo: {}, project: {}, selectedServices: [], clauses: {} };
  const grab = (re, src = flat) => { const m = src.match(re); return m ? m[1].trim() : ''; };

  const isTemplate = /This Services Agreement \(the "Agreement"\) is entered into/i.test(flat);

  const eff = grab(/entered into as of (.+?) \(the "Effective Date"\)/i);
  if (eff) out.project.startDate = toISODate(eff);

  const party = flat.match(/(?:^|\s)([^.]{1,140}?) \(the "Client"\), located at (.+?), represented by (.+?), email (\S+?@\S+?)(?:, phone (.+?))?\.(?:\s|$)/i);
  if (party) {
    out.clientInfo.companyName = party[1].replace(/^.*\band\s+/i, '').trim();
    out.clientInfo.address = party[2].trim();
    const rep = party[3].split(',');
    out.clientInfo.repName = rep[0].trim();
    if (rep.length > 1) out.clientInfo.title = rep.slice(1).join(',').trim();
    out.clientInfo.email = party[4].replace(/[.,;]+$/, '');
    if (party[5]) out.clientInfo.phone = party[5].trim();
  }

  const desc = grab(/Project Description:\s*(.+?)\s+(?:3\.\s*Fees|Fees (?:&|and) Payment Terms)/i);
  if (desc && !/^\[Project description/i.test(desc)) out.project.description = desc;

  const fee = flat.match(/total fee for the Services is (\$?[\d,]+(?:\.\d{1,2})?), payable on the following basis: (.+?)\. All invoices/i);
  if (fee) { out.project.fee = money(fee[1]); out.project.payment = fee[2].trim(); }

  const timeline = flat.match(/estimated completion of (.+?)\. Timeline estimates/i);
  if (timeline) out.project.completion = timeline[1].trim();

  const rev = grab(/This Agreement includes (\w+) rounds? of revisions/i);
  if (rev) out.project.revisions = /^unlimited$/i.test(rev) ? 'Unlimited' : rev;

  const state = grab(/laws of the State of ([A-Za-z ]+?),? without regard/i);
  if (state) out.project.state = state;

  if (/final and binding arbitration administered by the AAA/i.test(flat)) out.project.dispute = DISPUTES[0];
  else if (/first attempt to resolve disputes through non-binding mediation/i.test(flat)) out.project.dispute = DISPUTES[1];
  else if (/resolved exclusively through litigation/i.test(flat)) out.project.dispute = DISPUTES[2];

  if (isTemplate) {
    const scope = grab(/Scope of Services\s*(.+?)\s*Project Description:/i);
    out.selectedServices = SERVICES.filter(s => scope.toLowerCase().includes(s.label.toLowerCase())).map(s => s.id);

    // Strong clause wording is only present when the clause is switched on.
    const strong = {
      nda: /SOC 2-aligned safeguards/i, ip: /assigns to the Client all right, title, and interest/i,
      sla: /99\.9% uptime/i, wcag_clause: /guarantees that all delivered digital properties will conform to WCAG/i,
      ai_ethics: /responsible AI principles, including bias mitigation/i, liability: /TOTAL CUMULATIVE LIABILITY SHALL NOT EXCEED/i,
      indemnification: /Indemnifying Party/i, termination: /terminate for convenience upon thirty \(30\) days/i,
      force_majeure: /Force Majeure/i, late_payment: /accrue interest at 1\.5% per month/i,
    };
    for (const k of CLAUSE_KEYS) out.clauses[k] = strong[k].test(flat);
  }

  return { isTemplate, data: out };
}

// Numbered agreements often identify the client by a short name in the
// introduction and provide the representative only on the signature page.
function parseNumbered(text) {
  const lines = clean(text).replace(/\r/g, '').split('\n').map(s => s.trim())
    .filter(s => s && !/^(?:-- \d+ of \d+ --|\d+ \/ \d+)$/.test(s));
  const sections = [];
  let current = { name: '', body: [] };
  const intro = current.body;
  for (const line of lines) {
    const heading = line.match(/^\d{1,2}[.)]\s+([a-z][^.!?]{0,75})$/i);
    if (heading || /^(?:signatures?:?|exhibit [a-z]:.*)$/i.test(line)) {
      current = { name: heading ? heading[1] : line, body: [] };
      sections.push(current);
    } else current.body.push(line);
  }
  const section = re => sections.find(s => re.test(s.name))?.body || [];
  const opening = intro.join(' ');
  if (!/\bevobrand\b/i.test(opening) || !/\bagreement\b/i.test(opening) || !sections.length) return null;

  const clientInfo = {}, project = {};
  const title = opening.match(/^(.{1,160}?\bagreement\b)(?::\s*([^\n]+?)(?=\s+[A-Za-z]{3,9} \d{1,2}, \d{4}|\s+This ))?/i);
  const effective = opening.match(/(?:made on|effective as of|entered into (?:as of|on))\s+(.{1,32}?)\s*\("(?:the )?Effective Date"\)/i);
  if (effective) project.startDate = toISODate(effective[1]);

  const signatures = section(/^signatures?/i);
  for (let i = 0; i < signatures.length - 1; i++) {
    const company = signatures[i];
    if (/evobrand|:|_{2,}/i.test(company) || !/^signature\s*:/i.test(signatures[i + 1])) continue;
    const start = opening.toLowerCase().lastIndexOf(company.toLowerCase());
    if (start < 0) continue;
    const block = signatures.slice(i + 2, i + 6);
    const nextSignature = block.findIndex(line => /^signature\s*:/i.test(line));
    if (nextSignature !== -1) block.splice(nextSignature);
    const field = key => block.find(s => s.toLowerCase().startsWith(key + ':'))?.split(':').slice(1).join(':').trim().replace(/^_+$/, '') || '';
    clientInfo.companyName = company;
    clientInfo.repName = field('name');
    clientInfo.title = field('title');
    clientInfo.email = field('email');
    const rest = opening.slice(start + company.length);
    const address = rest.match(/^\s*(?:\([^)]+\))?,\s*(?:located at )?(.{1,250}?\b\d{5}(?:-\d{4})?)\b/i);
    if (address) clientInfo.address = address[1];
    break;
  }

  const scope = sections.filter(s => /^(?:project|project description|scope of (?:work|services)|content management system)$/i.test(s.name));
  project.description = scope.map(s => s.body.join(' ').replace(/\s*•\s*/g, '\n• ')).join('\n\n').trim();
  const exclusions = section(/^(?:not included|exclusions|out of scope)$/i);
  if (exclusions.length && project.description) project.description += '\n\nNot included: ' + exclusions.join(' ');
  const timeline = section(/^timeline/i).join(' ');
  project.completion = timeline.match(/(?:takes|estimated completion (?:is|of)) (.{1,115}?)\.(?: |$)/i)?.[1];
  if (project.completion) project.completion = project.completion.replace(/ in Section \d+$/i, '');
  const terms = section(/^(?:general terms|governing law)/i).join(' ');
  project.state = terms.match(/(?:governing law\. )?([A-Z][a-z]+(?: [A-Z][a-z]+)*) law governs/)?.[1];

  const fees = section(/^(?:fees|payment|pricing)/i);
  project.fee = money(fees.join(' ').match(/(?:fee|total|price)\s*(?:is|:)?\s*\$([\d,]+(?:\.\d{2})?)/i)?.[1]);
  const rows = fees.map(line => line.match(/^(.{1,95}?)\s+\$([\d,]+(?:\.\d{2})?)$/)).filter(Boolean);
  const cents = rows.map(row => Math.round(money(row[2]) * 100));
  const total = Math.round(project.fee * 100);
  const schedule = rows.map(row => row[1] + ' $' + row[2]).join(', ');
  if (rows.length >= 2 && schedule.length <= 300 && cents.every(n => n > 0)
      && cents.reduce((a, b) => a + b, 0) === total) {
    project.payment = schedule;
    // Never assume the entire fee is due at signing for an unfamiliar milestone.
    project.depositPct = 0;
    if (/^(?:kickoff|deposit|upfront|at signing)$/i.test(rows[0][1])) {
      project.depositPct = cents[0] * 100 / total;
    }
    project.invoiceDays = Number(fees.join(' ').match(/due within (\d{1,3}) days of (?:its |the )?invoice/i)?.[1]) || undefined;
    project.installmentCount = rows.length;
  }
  // Ignore service names mentioned only in exclusion lists.
  const included = sections.filter(s => !/not included|exclusions|out of scope/i.test(s.name))
    .map(s => s.body.join(' ')).join(' ');
  const selectedServices = SERVICES.filter(s => s.hints.test(included)).map(s => s.id);
  return { title: title?.[0], clientInfo, project, selectedServices };
}

async function aiExtract(raw) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
  if (!key) return null;
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const model = new GoogleGenerativeAI(key).getGenerativeModel({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    generationConfig: { responseMimeType: 'application/json', temperature: 0 },
  });
  const prompt = `You extract details from a services contract between EVOBRAND Concepts LLC (the agency) and a client so it can be re-issued on EVOBRAND's own template. Return ONLY JSON with this shape, using "" or null when the contract doesn't say:
{
  "title": "short contract title",
  "clientInfo": { "companyName": "", "repName": "", "title": "", "email": "", "address": "", "phone": "" },
  "project": {
    "description": "the project scope in 1-4 plain sentences",
    "startDate": "YYYY-MM-DD",
    "completion": "e.g. 8 weeks from start",
    "fee": number or null (total fee in USD),
    "payment": "payment schedule, e.g. 50% upfront, 50% on delivery",
    "revisions": "1" | "2" | "3" | "5" | "Unlimited" | "",
    "state": "US state of governing law",
    "dispute": "Binding Arbitration (AAA)" | "Mediation then Litigation" | "Litigation only" | ""
  },
  "selectedServices": subset of ${JSON.stringify(SERVICE_IDS)} that the work covers (ai-app = custom AI apps/agents, visual = AI visual content, docs = intelligent document automation, video = AI video production, web = websites/web development, wcag = accessibility),
  "clauses": { ${CLAUSE_KEYS.map(k => `"${k}": true|false`).join(', ')} } (true only when the contract contains that protection)
}
The client is the party that is NOT EVOBRAND. Never invent an email address.

CONTRACT TEXT:
${String(raw).slice(0, 60000)}`;
  const res = await model.generateContent(prompt);
  const txt = res.response.text().replace(/^```(?:json)?\s*|\s*```$/g, '');
  return JSON.parse(txt);
}

// Keeps only known fields with sensible values.
function sanitize(d = {}) {
  const ci = d.clientInfo || {}, p = d.project || {};
  const str = (v, n = 500) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const out = {
    title: str(d.title, 200),
    clientInfo: {
      companyName: str(ci.companyName, 200), repName: str(ci.repName, 200), title: str(ci.title, 120),
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(ci.email)) ? str(ci.email) : '',
      address: str(ci.address, 300), phone: str(ci.phone, 60),
    },
    project: {
      description: str(p.description, 4000), startDate: toISODate(p.startDate), completion: str(p.completion, 120),
      fee: money(p.fee), payment: str(p.payment, 300),
      revisions: ['1', '2', '3', '5', 'Unlimited'].includes(String(p.revisions)) ? String(p.revisions) : '',
      state: str(p.state, 60), dispute: DISPUTES.includes(p.dispute) ? p.dispute : '',
    },
    selectedServices: Array.isArray(d.selectedServices) ? d.selectedServices.filter(s => SERVICE_IDS.includes(s)) : [],
    clauses: {},
  };
  for (const k of CLAUSE_KEYS) if (typeof d.clauses?.[k] === 'boolean') out.clauses[k] = d.clauses[k];
  return out;
}

// Fills empty values in `base` from `extra`.
function fillGaps(base, extra) {
  const out = JSON.parse(JSON.stringify(base));
  for (const group of ['clientInfo', 'project']) {
    for (const [k, v] of Object.entries(extra[group] || {})) {
      if ((out[group][k] === '' || out[group][k] == null) && v !== '' && v != null) out[group][k] = v;
    }
  }
  if (!out.title && extra.title) out.title = extra.title;
  if (!out.selectedServices.length) out.selectedServices = extra.selectedServices || [];
  for (const k of CLAUSE_KEYS) if (out.clauses[k] === undefined && extra.clauses?.[k] !== undefined) out.clauses[k] = extra.clauses[k];
  return out;
}

async function importContract(buffer, originalName) {
  const text = await extractText(buffer, originalName);
  if (!clean(text).replace(/\s/g, '').length) {
    throw Object.assign(new Error('No text could be read from this file. If it is a scanned image, upload the original PDF or Word file instead.'), { status: 422 });
  }

  const { isTemplate, data: tpl } = parseTemplate(text);
  let result = sanitize(tpl);
  let method = isTemplate ? 'template' : 'basic';
  let aiError = null;
  const numbered = !isTemplate && parseNumbered(text);
  if (numbered) {
    result = fillGaps(result, sanitize(numbered));
    const { depositPct, invoiceDays, installmentCount } = numbered.project;
    if (installmentCount && result.project.fee === numbered.project.fee) {
      Object.assign(result.project, { depositPct, invoiceDays, installmentCount, scheduleFee: result.project.fee });
    }
    method = 'numbered';
  }

  const gaps = !result.clientInfo.companyName || !result.project.description || !result.project.fee || !result.selectedServices.length;
  if (gaps) {
    try {
      const ai = await aiExtract(text);
      if (ai) { result = fillGaps(result, sanitize(ai)); method = isTemplate ? 'template+ai' : 'ai'; }
    } catch (err) {
      aiError = err.message;
      console.error('Contract import AI extraction failed:', err.message);
    }
  }

  // Last-resort guesses so the builder isn't empty.
  if (!numbered && !result.selectedServices.length) result.selectedServices = SERVICES.filter(s => s.hints.test(text)).map(s => s.id);
  if (!isTemplate || !result.clientInfo.email) {
    const emails = (text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).filter(e => !/evobrand/i.test(e));
    const unique = [...new Set(emails.map(email => email.toLowerCase()))];
    const matched = unique.includes(result.clientInfo.email.toLowerCase());
    if (!matched) result.clientInfo.email = unique.length === 1 ? emails[0] : '';
  }

  if (!numbered && !result.project.fee) {
    const amounts = (text.match(/\$\s?[\d,]+(?:\.\d{2})?/g) || []).map(money).filter(Boolean);
    if (amounts.length) result.project.fee = Math.max(...amounts);
  }

  const missing = [];
  if (!result.clientInfo.email) missing.push('client email');
  if (!result.clientInfo.companyName) missing.push('client company');
  if (!result.project.description) missing.push('project description');
  if (!result.project.fee) missing.push('fee');
  if (!result.selectedServices.length) missing.push('services');

  return { data: result, method, missing, aiAvailable: !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY), aiError };
}

module.exports = { importContract, extractText, parseTemplate, toISODate };
