const test = require('node:test');
const assert = require('node:assert/strict');
const AdmZip = require('adm-zip');
const { parseContractSchedule, contractScheduleFromText, milestonesFromContract } = require('../src/utils/scheduleDocxParser');

const p = (t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
const table = (rows) => `<w:tbl>${rows.map(r => `<w:tr>${r.map(c => `<w:tc>${p(c)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
function docx(...parts) {
  const zip = new AdmZip();
  zip.addFile('word/document.xml', Buffer.from(`<w:document><w:body>${parts.join('')}</w:body></w:document>`));
  return zip.toBuffer();
}
const brief = (ms) => ms.map(m => [m.name, m.due_date]);
const intro = p('This Agreement is made on January 2, 2027 between EVOBRAND and Example.');
const payments = table([['Milestone', 'Due date', 'Amount'], ['Deposit', 'January 5, 2027', '$2,000'], ['Launch', 'March 1, 2027', '$3,000'], ['Private build', 'February 1, 2027', '$1,000'], ['Handoff', 'March 3, 2027', '$1,000']]);
const signatures = table([['Signature:', 'Date:', ''], ['Name: Example Person', 'January 3, 2027', '']]);

test('uses the work schedule, not the payment table, effective date or signatures', async () => {
  const work = table([['Milestone', 'Due', 'Owner'], ['Wireframes', 'January 15th, 2027', 'EVOBRAND'], ['Content', '2/1/2027', 'Client']]);
  const ms = await parseContractSchedule(docx(intro, payments, work, signatures), 'c.docx');
  assert.deepEqual(brief(ms), [['Wireframes', '2027-01-15'], ['Content', '2027-02-01']]);
  assert.equal(ms[0].assignee, 'EVOBRAND');
});

test('falls back to a combined milestone and payment table without payment-only rows', async () => {
  const ms = await parseContractSchedule(docx(intro, payments, signatures), 'c.docx');
  assert.deepEqual(brief(ms), [['Launch', '2027-03-01'], ['Private build', '2027-02-01'], ['Handoff', '2027-03-03']]);
});

test('reads the Phase / What / Who / When layout', async () => {
  const ms = await parseContractSchedule(docx(intro, table([['Phase 1: Design'], ['What', 'Who', 'When'], ['Mockups', 'EVOBRAND', 'January 20, 2027']])), 'c.docx');
  assert.deepEqual(brief(ms), [['Mockups', '2027-01-20']]);
  assert.equal(ms[0].phase, 'Phase 1: Design');
});

test('reads dated lines only under a schedule heading', async () => {
  const ms = await parseContractSchedule(docx(intro, p('5. Timeline'), p('• Design review: January 20, 2027'), p('February 1, 2027 to February 9, 2027 – Build'),
    p('6. Fees'), p('Rates hold until May 1, 2027'), p('Exhibit A: Project schedule'), p('Launch by March 1, 2027'), p('Signatures'), p('Signed March 9, 2027')), 'c.docx');
  assert.deepEqual(brief(ms), [['Design review', '2027-01-20'], ['Build', '2027-02-09'], ['Launch', '2027-03-01']]);
});

test('a contract without a schedule yields nothing', async () => {
  assert.deepEqual(await parseContractSchedule(docx(intro, signatures, p('Estimated completion of 8 weeks.')), 'c.docx'), []);
});

test('falls back from an unreadable signed copy to the uploaded contract', async () => {
  const good = docx(p('Project schedule'), p('Launch: March 1, 2027'));
  const data = { offlineSignature: { fileUrl: '/uploads/scan.docx', fileName: 'scan.docx' }, fileUrl: '/uploads/good.docx', fileName: 'good.docx' };
  const out = await milestonesFromContract(data, async (u) => (u.includes('good') ? good : Buffer.from('nope')));
  assert.equal(out.source, 'the uploaded contract');
  assert.deepEqual(brief(out.milestones), [['Launch', '2027-03-01']]);
  const bad = await milestonesFromContract({ ...data, fileUrl: null }, async () => { throw new Error('missing'); });
  assert.deepEqual(bad, { milestones: [], source: null, unreadable: true });
});

test('reads dated lines from a builder project description', async () => {
  const out = await milestonesFromContract({ project: { description: 'New website.\n- Design: 2027-01-20\n- Launch: March 1, 2027' } });
  assert.deepEqual(brief(out.milestones), [['Design', '2027-01-20'], ['Launch', '2027-03-01']]);
  assert.deepEqual((await milestonesFromContract(null)).milestones, []);
});

test('rebuilds tables from tabbed PDF text across a page break', () => {
  const ms = contractScheduleFromText([
    'Made on January 2, 2027.', '5. Fees', 'Milestone \tDue date \tAmount', 'Deposit \tJanuary 5, 2027 \t$2,000', 'Launch \tMarch 1, 2027 \t$3,000',
    'Exhibit A: Project schedule', 'Milestone \tDue \tOwner', 'Design \tFebruary 1, 2027 \tEVOBRAND', '', '-- 1 of 2 --', '', 'Content \tFebruary 2, 2027 \tClient',
    'Signatures', 'Agency \tClient \tDate', 'Name: A \tName: B \tJanuary 3, 2027'].join('\n'));
  assert.deepEqual(ms.map(m => [m.name, m.due_date, m.assignee]), [['Design', '2027-02-01', 'EVOBRAND'], ['Content', '2027-02-02', 'Client']]);
});
