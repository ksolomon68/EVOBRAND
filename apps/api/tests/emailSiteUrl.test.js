const test = require('node:test');
const assert = require('node:assert/strict');
const { emailSiteUrl } = require('../src/utils/siteUrl');
const { getEmailTemplate, isCampaignLink } = require('../src/utils/emailTemplate');

test('the retired domain is replaced in email links', () => {
  for (const value of [undefined, '', 'https://evobrandconcepts.com/', 'http://www.evobrandconcepts.com']) {
    assert.equal(emailSiteUrl(value), 'https://evobrand.net');
  }
  assert.equal(emailSiteUrl('http://localhost:5000'), 'http://localhost:5000');
});

test('every link a campaign sends is accepted by the click check', () => {
  const content = '<a href="https://evogovcon.com/?a=1&amp;b=2">x</a><a href="https://evobrand.net/api/videos/watch/ab12-cd">v</a>';
  const html = getEmailTemplate('s', content, 39);
  const sent = [...html.matchAll(/track\/click\?cid=39&url=([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
  assert.equal(sent.length, 2);
  for (const url of sent) assert.ok(isCampaignLink(content, url), url);
  assert.ok(!isCampaignLink(content, 'https://evil.example/'));
});
