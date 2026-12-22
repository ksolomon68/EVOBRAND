// A permission denial is also a 403. Only the auth middleware's invalid
// token response should end an otherwise valid admin session.
export async function portalFetch(url, options = {}) {
  const response = await fetch(url, options);
  if (response.status !== 401 && response.status !== 403) return response;

  const authorization = new Headers(options.headers).get('Authorization');
  if (!authorization) return response;
  if (response.status === 403) {
    const body = await response.clone().json().catch(() => null);
    if (body?.error !== 'Invalid token') return response;
  }

  // A slow request from a previous login must never remove a newer session.
  const token = localStorage.getItem('evobrand_token');
  if (!token || authorization === 'Bearer ' + token) {
    localStorage.removeItem('evobrand_token');
    window.dispatchEvent(new Event('evobrand:session-expired'));
  }
  return response;
}
