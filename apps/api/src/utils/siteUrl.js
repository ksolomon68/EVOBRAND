// Base address for links in emails. evobrandconcepts.com is the retired domain,
// so a server setting that still names it is treated as evobrand.net.
function emailSiteUrl(value = process.env.SITE_URL) {
  const url = String(value || '').trim().replace(/\/+$/, '');
  if (!url || /^https?:\/\/(www\.)?evobrandconcepts\.com$/i.test(url)) return 'https://evobrand.net';
  return url;
}
module.exports = { emailSiteUrl };
