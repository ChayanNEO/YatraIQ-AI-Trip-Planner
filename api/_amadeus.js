/* Shared Amadeus Self-Service helper (the leading underscore keeps Vercel from exposing this file as an endpoint). */
let cache = { token: '', exp: 0 };
const base = () => (process.env.AMADEUS_ENV === 'production' ? 'https://api.amadeus.com' : 'https://test.api.amadeus.com');
const configured = () => !!(process.env.AMADEUS_CLIENT_ID && process.env.AMADEUS_CLIENT_SECRET);
async function token() {
  if (Date.now() < cache.exp) return cache.token;
  const t = await fetch(base() + '/v1/security/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=client_credentials&client_id=${encodeURIComponent(process.env.AMADEUS_CLIENT_ID)}&client_secret=${encodeURIComponent(process.env.AMADEUS_CLIENT_SECRET)}`,
    signal: AbortSignal.timeout(12000),
  });
  if (!t.ok) throw new Error('auth_' + t.status);
  const j = await t.json(); cache = { token: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
  return cache.token;
}
async function api(path, params) {
  const u = new URL(base() + path); u.search = new URLSearchParams(params).toString();
  const r = await fetch(u, { headers: { Authorization: 'Bearer ' + (await token()) }, signal: AbortSignal.timeout(15000) });
  return { ok: r.ok, status: r.status, json: r.ok ? await r.json() : null };
}
module.exports = { configured, api };
