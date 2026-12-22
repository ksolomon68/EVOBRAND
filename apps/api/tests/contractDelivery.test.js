const test = require('node:test');
const assert = require('node:assert/strict');
const { validateDelivery, sendReviewCopies } = require('../src/utils/contractDelivery');

function prepare(fields, file) {
  const req = { body: { title: 'Example', clientEmail: 'primary@example.org', contractData: {}, ...fields }, file };
  let accepted = false;
  const res = { status(code) { assert.equal(code, 400); return this; }, json({ error }) { req.error = error; } };
  validateDelivery(req, res, () => { accepted = true; });
  assert.equal(accepted, !req.error);
  return req;
}

test('private review copies exclude duplicates and signer, preserve billing separately and report failed sends', async () => {
  const req = prepare({ reviewEmails: 'PRIMARY@example.org, a@example.org; b@example.org\nA@example.org',
    billingEmail: ' accounts@example.org ', reviewText: 'Terms <sample> & conditions' });
  assert.deepEqual(req.body.contractData.delivery, { copies: ['a@example.org', 'b@example.org'], billingEmail: 'accounts@example.org' });
  const sent = [];
  const failed = await sendReviewCopies(req, async msg => {
    sent.push(msg);
    if (sent.length === 1) throw new Error('unavailable');
  });
  assert.deepEqual(sent.map(m => m.to), ['a@example.org', 'b@example.org']);
  assert.deepEqual(failed, ['a@example.org']);
  assert.match(sent[1].html, /Terms &lt;sample&gt; &amp; conditions/);
  assert.doesNotMatch(sent[1].html, /@example.org|href=/);
});

test('drafts retain recipients without any delivery', async () => {
  const req = prepare({ status: 'draft', reviewEmails: 'legal@example.org' });
  assert.deepEqual(req.delivery.copies, ['legal@example.org']);
  assert.deepEqual(await sendReviewCopies(req, () => assert.fail()), []);
});

test('invalid entries and missing review text fail before saving', () => {
  for (const input of [{ billingEmail: 'bad' }, { clientEmail: 'a@x.com,b@x.com' },
    { reviewEmails: 'broken', reviewText: 'terms' }, { reviewEmails: 'legal@example.org' }]) {
    assert.ok(prepare(input).error);
  }
});

test('uploaded agreements attach the original file to review emails', async () => {
  const req = prepare({ reviewEmails: 'legal@example.org' }, { path: __filename, originalname: 'sample.pdf' });
  const sent = [];
  assert.deepEqual(await sendReviewCopies(req, async msg => sent.push(msg)), []);
  assert.equal(sent[0].attachments[0].filename, 'sample.pdf');
  assert.deepEqual(sent[0].attachments[0].content, require('node:fs').readFileSync(__filename));
});
