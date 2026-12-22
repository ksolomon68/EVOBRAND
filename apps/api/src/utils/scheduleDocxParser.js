const AdmZip = require('adm-zip');
const { XMLParser } = require('fast-xml-parser');
const { PDFParse } = require('pdf-parse');
const WordExtractor = require('word-extractor');

const MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11,
  december: 12, dec: 12,
};

const DATE_RE = /([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/;
const PHASE_RE = /^phase\s*\d+/i;

const xmlParser = new XMLParser({
  ignoreAttributes: true,
  trimValues: false, // preserve significant spaces Word splits across adjacent <w:r> runs
  isArray: (name) => ['w:tr', 'w:tc', 'w:p', 'w:r', 'w:tbl'].includes(name),
});

// Recursively collects every string leaf under a parsed-XML node/array.
function collectText(node) {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number' || typeof node === 'boolean') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (typeof node === 'object') return Object.values(node).flatMap(collectText);
  return [];
}

function cellText(tc) {
  const paragraphs = Array.isArray(tc?.['w:p']) ? tc['w:p'] : (tc?.['w:p'] ? [tc['w:p']] : []);
  return paragraphs
    .map(p => collectText(p).join('').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' — ');
}

function parseDate(text) {
  const match = text.match(DATE_RE);
  if (!match) return null;
  const month = MONTHS[match[1].toLowerCase()];
  if (!month) return null;
  const day = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (!month || !day || year < 2000 || year > 2100) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Parses the "Phase N: ... / What / Who / When" table structure directly out
 * of a .docx's XML — the most reliable path, since cell boundaries are exact.
 */
function parseDocxTable(buffer) {
  const zip = new AdmZip(buffer);
  const entry = zip.getEntry('word/document.xml');
  if (!entry) throw new Error('Not a valid .docx file');
  const xml = entry.getData().toString('utf-8');
  const doc = xmlParser.parse(xml);

  const body = doc?.['w:document']?.['w:body'];
  if (!body) throw new Error('Could not read document body');

  const paragraphs = Array.isArray(body['w:p']) ? body['w:p'] : (body['w:p'] ? [body['w:p']] : []);
  const suggestedName = (collectText(paragraphs[0]).join('').replace(/\s+/g, ' ').trim()) || 'Imported Project';

  const tables = Array.isArray(body['w:tbl']) ? body['w:tbl'] : (body['w:tbl'] ? [body['w:tbl']] : []);
  const milestones = [];
  let currentPhase = null;
  let idCounter = Date.now();

  for (const table of tables) {
    const rows = Array.isArray(table['w:tr']) ? table['w:tr'] : (table['w:tr'] ? [table['w:tr']] : []);
    for (const row of rows) {
      const cells = Array.isArray(row['w:tc']) ? row['w:tc'] : (row['w:tc'] ? [row['w:tc']] : []);
      const texts = cells.map(cellText);

      if (texts.length !== 3) {
        const heading = texts.join(' ').trim();
        if (PHASE_RE.test(heading)) currentPhase = heading;
        continue;
      }

      const what = texts[0].trim();
      const who = texts[1].trim();
      const when = texts[2].trim();
      if (what.toLowerCase() === 'what') continue; // column header row
      if (!what) continue;

      const due_date = parseDate(when);
      milestones.push({
        id: idCounter++,
        name: what,
        status: 'pending',
        due_date: due_date || '',
        phase: currentPhase || undefined,
        assignee: who || undefined,
        notes: due_date ? undefined : (when || undefined),
      });
    }
  }

  return { name: suggestedName, milestones, tableFound: tables.length > 0 };
}

// ── Generic table reader ────────────────────────────────────────────────────
// Works on any schedule table with a header row: finds the milestone (or
// task/phase) column and a due/date column, plus owner and anything else,
// which goes into notes. Used for PDFs (via pdf-parse's table detection) and
// for Word tables that aren't the legacy What/Who/When layout.

const ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const DATE_RE_G = /([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/g;
const cellClean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Latest date in a cell, so a range ("Nov 9 to Nov 20, 2026") gives its end.
function dueFromCell(text) {
  const iso = text.match(ISO_RE);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  let last = null;
  for (const m of text.matchAll(DATE_RE_G)) {
    const d = parseDate(m[0]);
    if (d) last = d;
  }
  if (last) return last;
  const us = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  return us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : null;
}

const HEAD = {
  milestone: /\bmilestones?\b/i,
  task: /\b(task|activity|step|item|deliverable name|name)s?\b/i,
  phase: /\b(phase|stage)s?\b/i,
  date: /\b(due|dates?|when|deadline|target|end)\b/i,
  owner: /\b(owner|who|assignee|assigned|responsible|lead)\b/i,
};

function looksLikeHeader(row) {
  // Header cells are short labels; long cells are data that happen to say "date".
  const cells = row.map(cellClean).filter(c => c.length <= 40);
  return cells.some(c => HEAD.date.test(c)) && cells.some(c => HEAD.milestone.test(c) || HEAD.task.test(c) || HEAD.phase.test(c));
}

function analyzeTable(rows) {
  const header = rows[0].map(cellClean);
  const find = (re, skip = []) => header.findIndex((h, i) => !skip.includes(i) && h.length < 60 && re.test(h));
  let nameCol = find(HEAD.milestone), kind = 3;
  if (nameCol < 0) { nameCol = find(HEAD.task); kind = 2; }
  if (nameCol < 0) { nameCol = find(HEAD.phase); kind = 1; }
  const dateCol = find(HEAD.date, [nameCol]);
  if (nameCol < 0 || dateCol < 0) return null;
  const ownerCol = find(HEAD.owner, [nameCol, dateCol]);
  const phaseCol = kind > 1 ? find(HEAD.phase, [nameCol, dateCol, ownerCol]) : -1;
  return { header, nameCol, dateCol, ownerCol, phaseCol, score: kind * 1000 + rows.length };
}

function milestonesFromTables(tables) {
  // Stitch tables that continue across pages (same width, no header row).
  const merged = [];
  for (const t of tables) {
    const rows = (t || []).filter(r => Array.isArray(r) && r.some(c => cellClean(c)));
    if (!rows.length) continue;
    const prev = merged[merged.length - 1];
    if (prev && !looksLikeHeader(rows[0]) && prev[0].length === rows[0].length) prev.push(...rows);
    else merged.push(rows);
  }

  let best = null;
  for (const rows of merged) {
    if (!looksLikeHeader(rows[0])) continue;
    const a = analyzeTable(rows);
    if (a && (!best || a.score > best.a.score)) best = { rows, a };
  }
  if (!best) return [];

  const { rows, a } = best;
  let idCounter = Date.now();
  const out = [];
  for (const raw of rows.slice(1)) {
    const cells = raw.map(cellClean);
    const name = cells[a.nameCol];
    if (!name || /^(total|subtotal)\b/i.test(name) || looksLikeHeader(raw)) continue;
    const when = cells[a.dateCol] || '';
    const due = dueFromCell(when);
    const notes = [];
    if (when && (!due || / to |–|-\s/.test(when) && !ISO_RE.test(when))) notes.push(`${a.header[a.dateCol] || 'Due'}: ${when}`);
    cells.forEach((c, i) => {
      if ([a.nameCol, a.dateCol, a.ownerCol, a.phaseCol].includes(i) || !c || /^(none|n\/a|-|—)$/i.test(c)) return;
      if (/^#?$/.test(a.header[i] || '') && /^\d+$/.test(c)) return; // row numbers
      notes.push(a.header[i] ? `${a.header[i]}: ${c}` : c);
    });
    out.push({
      id: idCounter++,
      name,
      status: 'pending',
      due_date: due || '',
      phase: a.phaseCol >= 0 && cells[a.phaseCol] ? cells[a.phaseCol] : undefined,
      assignee: a.ownerCol >= 0 && cells[a.ownerCol] ? cells[a.ownerCol] : undefined,
      notes: notes.length ? notes.join(' · ') : undefined,
    });
  }
  return out;
}

// pdf-parse drops a table row that a page break cuts in half. Rebuild it from
// the page text: whatever follows the last detected row on a page (plus the
// lines before the next page's first row) becomes one row, provided it has a
// date to anchor on. Cells are split using the table's known owner values.
function recoverCutRows(pageTables, pageTexts) {
  const lines = (t) => String(t || '').split(/\r?\n/).map(cellClean).filter(Boolean);
  const firstLine = (cell) => cellClean(String(cell || '').split('\n')[0]);
  const knownOwners = new Set();
  let header = null;

  pageTables.forEach(({ tables }) => tables.forEach(rows => rows.forEach(r => {
    if (looksLikeHeader(r)) header = analyzeTable([r]); // last seen header wins
  })));
  if (!header) return pageTables;
  pageTables.forEach(({ tables }) => tables.forEach(rows => rows.forEach(r => {
    if (header.ownerCol >= 0 && r[header.ownerCol] && !looksLikeHeader(r)) knownOwners.add(cellClean(r[header.ownerCol]));
  })));
  const owners = [...knownOwners].sort((x, y) => y.length - x.length);

  return pageTables.map(({ num, tables }, idx) => {
    if (!tables.length) return { num, tables };
    const last = tables[tables.length - 1];
    if (!last.length || last[0].length !== header.header.length) return { num, tables };
    const text = lines(pageTexts[num]);
    const anchor = firstLine(last[last.length - 1][header.nameCol]);
    const at = anchor ? text.findIndex(l => l.startsWith(anchor)) : -1;
    if (at < 0) return { num, tables };
    // Skip the rest of the anchor row (it can wrap over a few lines).
    let tail = text.slice(at + 1);
    const dateIdx = tail.findIndex(l => ISO_RE.test(l) || DATE_RE.test(l));
    if (dateIdx < 0) return { num, tables };
    tail = tail.slice(dateIdx);
    if (tail.length > 6) return { num, tables };

    // Lines at the top of the next page that belong to the cut row.
    const next = pageTables[idx + 1];
    let carry = [];
    if (next?.tables?.[0]?.[0]) {
      const nextText = lines(pageTexts[next.num]);
      const stop = firstLine(next.tables[0][0][header.nameCol] || next.tables[0][0][0]);
      const end = nextText.findIndex(l => stop && l.startsWith(stop));
      if (end > 0 && end <= 6) carry = nextText.slice(0, end);
    }

    const lineWithDate = tail[0];
    const dm = lineWithDate.match(ISO_RE) || lineWithDate.match(DATE_RE);
    const name = cellClean(lineWithDate.slice(0, dm.index));
    if (!name) return { num, tables };
    let rest = cellClean([lineWithDate.slice(dm.index + dm[0].length), ...tail.slice(1), ...carry].join(' '));
    const row = new Array(header.header.length).fill('');
    row[header.nameCol] = name;
    row[header.dateCol] = dm[0];
    const owner = owners.find(o => rest.startsWith(o));
    if (owner && header.ownerCol >= 0) { row[header.ownerCol] = owner; rest = cellClean(rest.slice(owner.length)); }
    const noteCol = row.findIndex((_, i) => ![header.nameCol, header.dateCol, header.ownerCol, header.phaseCol].includes(i));
    if (noteCol >= 0) row[noteCol] = rest; else row[header.nameCol] += rest ? ` (${rest})` : '';
    return { num, tables: [...tables.slice(0, -1), [...last, row]] };
  });
}

function docxTablesAsRows(buffer) {
  const xml = new AdmZip(buffer).getEntry('word/document.xml')?.getData().toString('utf-8') || '';
  const body = xmlParser.parse(xml)?.['w:document']?.['w:body'];
  const tables = Array.isArray(body?.['w:tbl']) ? body['w:tbl'] : (body?.['w:tbl'] ? [body['w:tbl']] : []);
  return tables.map(table => {
    const trs = Array.isArray(table['w:tr']) ? table['w:tr'] : (table['w:tr'] ? [table['w:tr']] : []);
    return trs.map(tr => {
      const tcs = Array.isArray(tr['w:tc']) ? tr['w:tc'] : (tr['w:tc'] ? [tr['w:tc']] : []);
      return tcs.map(tc => cellText(tc).replace(/ — /g, ' '));
    });
  });
}

/**
 * Best-effort fallback for plain text extracted from a .doc or .pdf, where
 * table cell boundaries aren't available. Looks for "Phase N" heading lines
 * and, on other lines, strips a trailing date if present — whatever's left
 * becomes the milestone name. Assignee isn't recoverable from flat text, so
 * it's left blank rather than guessed.
 */
function parseScheduleText(rawText) {
  const lines = rawText.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const suggestedName = lines[0] || 'Imported Project';

  const milestones = [];
  let currentPhase = null;
  let idCounter = Date.now();

  for (const line of lines.slice(1)) {
    if (PHASE_RE.test(line)) {
      currentPhase = line;
      continue;
    }
    if (/^(what|who|when)$/i.test(line)) continue;

    const dateMatch = line.match(DATE_RE);
    if (!dateMatch) continue; // a line with no date is too ambiguous to treat as a milestone row

    const due_date = parseDate(dateMatch[0]);
    const name = (line.slice(0, dateMatch.index) + line.slice(dateMatch.index + dateMatch[0].length))
      .replace(/[|•·\-–—]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!name) continue;

    milestones.push({
      id: idCounter++,
      name,
      status: 'pending',
      due_date: due_date || '',
      phase: currentPhase || undefined,
      notes: due_date ? undefined : dateMatch[0],
    });
  }

  return { name: suggestedName, milestones };
}

async function parseScheduleDoc(buffer, originalName) {
  const ext = (originalName.split('.').pop() || '').toLowerCase();

  if (ext === 'docx') {
    const generic = milestonesFromTables(docxTablesAsRows(buffer));
    if (generic.length > 0) return { name: parseDocxTable(buffer).name, milestones: generic };
    const result = parseDocxTable(buffer);
    if (result.milestones.length > 0) return { name: result.name, milestones: result.milestones };
    // No table found (unusual doc) — fall back to plain text extraction of the same file.
    const zip = new AdmZip(buffer);
    const entry = zip.getEntry('word/document.xml');
    const xml = entry ? entry.getData().toString('utf-8') : '';
    const text = xml.replace(/<[^>]+>/g, '\n');
    return parseScheduleText(text);
  }

  if (ext === 'doc') {
    const doc = await new WordExtractor().extract(buffer);
    return parseScheduleText(doc.getBody());
  }

  if (ext === 'pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      try {
        const tables = await parser.getTable();
        const pageTexts = Object.fromEntries((result.pages || []).map(p => [p.num, p.text]));
        const pages = recoverCutRows((tables.pages || []).map(p => ({ num: p.num, tables: p.tables || [] })), pageTexts);
        const milestones = milestonesFromTables(pages.flatMap(p => p.tables));
        if (milestones.length > 0) {
          const firstLine = result.text.split(/\r?\n/).map(l => l.trim()).find(Boolean);
          return { name: firstLine || 'Imported Project', milestones };
        }
      } catch (err) {
        console.error('PDF table detection failed, falling back to text:', err.message);
      }
      return parseScheduleText(result.text);
    } finally {
      await parser.destroy();
    }
  }

  throw new Error('Unsupported file type. Please upload a .docx, .doc, or .pdf file.');
}

// ── Contracts ───────────────────────────────────────────────────────────────
// A contract is mostly not schedule: effective dates, payment tables and
// signature blocks all look like milestones to the readers above. These only
// accept a real schedule table, or dated lines under a schedule heading.

const MONEY_HEAD_RE = /\b(amount|fee|price|cost|payment|invoice)s?\b/i;
const PAYMENT_ROW_RE = /^(?:(?:initial|final|first|second|third|\d+(?:st|nd|rd|th)?)\s+)?(?:deposit|payment|invoice|installment|balance|retainer)\b/i;
const SIGNATURE_ROW_RE = /^(signature|signed|name|title|date|by|email)\s*:/i;
const isWorkMilestone = (m) => !PAYMENT_ROW_RE.test(m.name) && !SIGNATURE_ROW_RE.test(m.name) && (m.due_date || m.notes);

// Work schedules first; a table that also lists amounts is the last resort.
function contractTableMilestones(groups) {
  const isMoney = (rows) => rows[0].some(c => MONEY_HEAD_RE.test(cellClean(c)));
  for (const money of [false, true]) {
    let best = [];
    for (const rows of groups) {
      if (!rows.length || !looksLikeHeader(rows[0]) || isMoney(rows) !== money) continue;
      const found = milestonesFromTables([rows]).filter(isWorkMilestone);
      if (found.length > best.length) best = found;
    }
    if (best.length) return best;
  }
  return [];
}

// Joins PDF tables that carry on over a page break.
function stitchTables(tables) {
  const out = [];
  for (const t of tables) {
    const rows = (t || []).filter(r => Array.isArray(r) && r.some(c => cellClean(c)));
    if (!rows.length) continue;
    const prev = out[out.length - 1];
    if (prev && !looksLikeHeader(rows[0]) && prev[0].length === rows[0].length) prev.push(...rows);
    else out.push([...rows]);
  }
  return out;
}

const SCHEDULE_HEADING_RE = /^(?:(?:\d{1,2}[.)]|exhibit\s+\w+\s*[:.\-–—]?|appendix\s+\w+\s*[:.\-–—]?|schedule\s+[a-z]\s*[:\-–—])\s*)?(?:project\s+|work\s+|delivery\s+)?(?:schedule|timeline|milestones?)(?:\s+(?:and|&)\s+[a-z ]{1,40})?\s*:?$/i;
const OTHER_HEADING_RE = /^(?:\d{1,2}[.)]\s+[a-z][^.!?]{0,75}|exhibit\s+\w+\b.*|appendix\s+\w+\b.*|signatures?:?|in witness whereof.*)$/i;

// PDF and .doc text keeps a tab between table cells even when the table itself
// isn't detected, so rows can be rebuilt from it. A header row, a new section or
// a different column count starts a new table.
function tablesFromTabbedText(text) {
  const groups = [];
  let current = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = cellClean(raw);
    if (!raw.includes('\t')) {
      if (SCHEDULE_HEADING_RE.test(line) || OTHER_HEADING_RE.test(line)) current = null;
      continue;
    }
    const row = raw.split('\t').map(cellClean);
    if (!current || looksLikeHeader(row) || row.length !== current[0].length) groups.push(current = []);
    current.push(row);
  }
  return groups;
}

const MONTH_NAMES = Object.keys(MONTHS).join('|');
const ANY_DATE_RE = new RegExp(`\\d{4}-\\d{2}-\\d{2}|\\b(?:${MONTH_NAMES})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\b\\d{1,2}/\\d{1,2}/\\d{4}\\b`, 'gi');
const trimName = (s) => s
  .replace(/^[\s•*·\-–—:|,.()]*(?:\d{1,2}[.)]\s+)?(?:(?:to|through)\b)?[\s•*·\-–—:|,.()]*/i, '')
  .replace(/(?:[\s•*·\-–—:|,.(]|\b(?:by|on|due|before|from|to|through)\b)+$/i, '')
  .trim();

// Dated lines from plain text. With wholeText, every short line counts.
function contractTextMilestones(text, wholeText = false) {
  const milestones = [];
  let inSchedule = wholeText;
  let phase;
  let idCounter = Date.now();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = cellClean(raw);
    if (!line) continue;
    if (SCHEDULE_HEADING_RE.test(line)) { inSchedule = true; phase = undefined; continue; }
    const due = dueFromCell(line);
    if (!due) {
      if (PHASE_RE.test(line) && line.length <= 100) phase = line;
      else if (!wholeText && OTHER_HEADING_RE.test(line)) inSchedule = false;
      continue;
    }
    if (!inSchedule || line.length > 160 || /\$\s?\d/.test(line)) continue;
    // The name is whatever comes before the date, or after it when the date leads.
    const [before, ...after] = line.replace(ANY_DATE_RE, '\n').split('\n').map(trimName);
    const name = before || after.find(Boolean) || '';
    const m = { id: idCounter++, name, status: 'pending', due_date: due, phase };
    if (name && isWorkMilestone(m)) milestones.push(m);
  }
  return milestones;
}

function contractScheduleFromText(text) {
  const tabbed = contractTableMilestones(tablesFromTabbedText(text));
  return tabbed.length ? tabbed : contractTextMilestones(text);
}

// Reads the work schedule out of a contract file. Returns [] when it has none.
async function parseContractSchedule(buffer, originalName) {
  const ext = (String(originalName).split('.').pop() || '').toLowerCase();
  const { extractText } = require('./contractImport');

  if (ext === 'docx') {
    const tables = docxTablesAsRows(buffer);
    const found = contractTableMilestones(tables);
    if (found.length) return found;
    // Phase / What / Who / When layout, only when that is what the table is.
    if (tables.some(rows => rows.some(r => r.length === 3 && /^what$/i.test(r[0].trim()) && /^when$/i.test(r[2].trim())))) {
      const legacy = parseDocxTable(buffer).milestones.filter(isWorkMilestone);
      if (legacy.length) return legacy;
    }
  }

  if (ext === 'pdf') {
    const parser = new PDFParse({ data: Buffer.from(buffer) });
    try {
      const text = await parser.getText();
      const pageTexts = Object.fromEntries((text.pages || []).map(p => [p.num, p.text]));
      const pages = recoverCutRows(((await parser.getTable()).pages || []).map(p => ({ num: p.num, tables: p.tables || [] })), pageTexts);
      const found = contractTableMilestones(stitchTables(pages.flatMap(p => p.tables)));
      if (found.length) return found;
    } catch (err) {
      console.error('Contract table detection failed, falling back to text:', err.message);
    } finally {
      await parser.destroy();
    }
  }

  const text = await extractText(buffer, originalName);
  if (!text.replace(/-- \d+ of \d+ --/g, '').trim()) throw new Error('No readable text (possibly a scan)');
  return contractScheduleFromText(text);
}

/**
 * Milestones for a contract's contract_data. Tries the signed copy, then the
 * originally uploaded file, then the project description typed in the builder.
 * readFile(fileUrl) resolves to a Buffer. Never throws for a bad file.
 */
async function milestonesFromContract(data, readFile) {
  const files = [
    { source: 'the signed copy', ...data?.offlineSignature },
    { source: 'the uploaded contract', fileUrl: data?.fileUrl, fileName: data?.fileName },
  ].filter(f => f.fileUrl);
  let unreadable = false;
  for (const f of files) {
    try {
      const milestones = await parseContractSchedule(await readFile(f.fileUrl), f.fileName || f.fileUrl);
      if (milestones.length) return { milestones, source: f.source, unreadable: false };
    } catch (err) {
      unreadable = true;
      console.error(`Could not read ${f.source} for milestones:`, err.message);
    }
  }
  const milestones = contractTextMilestones(data?.project?.description, true);
  return { milestones, source: milestones.length ? 'the project description' : null, unreadable: unreadable && !milestones.length };
}

module.exports = { parseScheduleDoc, parseContractSchedule, contractScheduleFromText, milestonesFromContract };
