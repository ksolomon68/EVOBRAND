const test = require('node:test');
const assert = require('node:assert/strict');
const AdmZip = require('adm-zip');
const { importContract } = require('../src/utils/contractImport');
const { depositAmount } = require('../src/utils/contractBilling');

delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_AI_API_KEY;

function readDocument(text) {
  const zip = new AdmZip();
  const paragraphs = text.split('\n').map(line => '<w:p><w:t>' + line + '</w:t></w:p>');
  zip.addFile('word/document.xml', Buffer.from(paragraphs.join('')));
  return importContract(zip.toBuffer(), 'contract.docx');
}

const agreement = `Website Development Agreement:
EVOBRAND and Example
Jan 2, 2026 · Staff
This Website Development Agreement (“Agreement”) is made on January 2, 2026
(“Effective Date”) between EVOBRAND CONCEPTS, LLC (“EVOBRAND”), Italy, Texas, and
Example Services Inc. (“Example”), 123 Sample Road, Floor 1, New York,
NY 10001.
1. Project
Build a responsive website.
2. Scope of work
• Include project pages
1 / 3
-- 1 of 3 --
3. Content management system
Editors can add pages.
4. Not included
An AI assistant and another phase proposed at $15,000.
5. Timeline
The build takes 4 to 6 weeks from kickoff.
6. Fees and payment
The Phase I fee is $5,000, paid as follows:
Milestone Amount
Kickoff $2,000
Private build ready for review $1,500
Launch $1,500
Each payment is due within 7 days of its invoice.
7. General terms
Governing law. Texas law governs this Agreement.
Signatures
EVOBRAND CONCEPTS, LLC
Signature: ______
Name: Agency Rep
Title: Founder
Date: ____
Example Services Inc.
Signature: ______
Name: Example Person
Title: President and CEO
Date: ____
Exhibit A: Project schedule
Jan 12 to Jan 19`;

test('numbered agreement uses the client signature, included services and balanced milestone table', async () => {
  const { data, missing } = await readDocument(agreement);
  assert.equal(data.title, 'Website Development Agreement: EVOBRAND and Example');
  assert.equal(data.clientInfo.companyName, 'Example Services Inc.');
  assert.equal(data.clientInfo.address, '123 Sample Road, Floor 1, New York, NY 10001');
  assert.equal(data.clientInfo.repName, 'Example Person');
  assert.equal(data.clientInfo.title, 'President and CEO');
  assert.equal(data.clientInfo.email, '');
  assert.deepEqual(missing, ['client email']);
  assert.deepEqual(data.selectedServices, ['web']);
  assert.match(data.project.description, /Editors can add pages/);
  assert.doesNotMatch(data.project.description, /1 of 3|Jan 12/);
  assert.equal(data.project.fee, 5000);
  assert.equal(data.project.invoiceDays, 7);
  assert.equal(data.project.installmentCount, 3);
  assert.equal(depositAmount(data), 2000);
  assert.equal(data.project.state, 'Texas');
  assert.equal(data.project.startDate, '2026-01-02');
  assert.equal(data.project.completion, '4 to 6 weeks from kickoff');
});

test('does not infer a deposit from conflicting amounts or guess between email addresses', async () => {
  const { data } = await readDocument(agreement.replace('Launch $1,500', 'Launch $1,450') + '\nlegal@example.org accounts@example.org');
  assert.equal(data.project.depositPct, undefined);
  assert.equal(data.project.payment, '');
  assert.equal(data.clientInfo.email, '');
});

test('existing builder agreements still use template extraction', async () => {
  const { method, data } = await readDocument(`This Services Agreement (the "Agreement") is entered into as of April 1, 2026 (the "Effective Date").
Example (the "Client"), located at 123 Main St, represented by Alex, CEO, email alex@example.org.
Scope of Services Web Development Project Description: Build a website. 3. Fees
The total fee for the Services is $2,000, payable on the following basis: 50% upfront. All invoices are due upon receipt.`);
  assert.equal(method, 'template');
  assert.equal(data.clientInfo.email, 'alex@example.org');
  assert.equal(data.project.fee, 2000);
  assert.equal(data.project.description, 'Build a website.');
});
