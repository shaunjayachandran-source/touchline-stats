// Touchline stats (api/google.mjs): keeps a Google sign-in going for two hours past its last use.
//
// Nothing is stored here: no database, no list of teams, no game data. Google's renewal pass is encrypted and
// handed straight back to the person's own browser as a locked cookie. This file only unlocks it to ask Google
// for the next hour. Games go from the phone directly to that person's own Google Drive.
//
// Setup in Vercel: Project > Settings > Environment Variables
//   GOOGLE_CLIENT_SECRET  required. Google Cloud Console > Credentials > the web client > Client secret.
// Without it, sign-in still works but lasts one hour.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const CLIENT_ID = '911328290422-arnnfqqkoff0vb820bv20ra65jhdh42m.apps.googleusercontent.com';
const KEEP = 2 * 60 * 60; // seconds
const COOKIE = '__Secure-tl_g';

const lockKey = () => createHash('sha256').update('touchline-cookie:' + process.env.GOOGLE_CLIENT_SECRET).digest();
function lock(obj) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lockKey(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
function unlock(text) {
  try {
    const b = Buffer.from(text, 'base64url'), d = createDecipheriv('aes-256-gcm', lockKey(), b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    const o = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
    return o.until > Date.now() ? o : null;
  } catch (e) { return null; }
}
const setCookie = (v, age) => `${COOKIE}=${v}; Path=/api/google; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const json = (obj, status = 200, cookie) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

async function askGoogle(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...params }).toString(),
  });
  let j = {}; try { j = await r.json(); } catch (e) {}
  return { ok: r.ok && !!j.access_token, j };
}
// Hands back the next hour's access and pushes the two-hour limit forward
function grant(j, refresh) {
  const until = Date.now() + KEEP * 1000;
  return json({ ok: true, access_token: j.access_token, expires_in: j.expires_in || 3600, until: refresh ? until : 0 }, 200,
    refresh ? setCookie(lock({ r: refresh, until }), KEEP) : undefined);
}

export default {
  async fetch(request) {
    const ready = !!process.env.GOOGLE_CLIENT_SECRET;
    if (request.method === 'GET') return json({ ok: true, ready });
    if (request.method !== 'POST') return json({ ok: false, error: 'Use POST.' }, 405);
    if (!ready) return json({ ok: false, code: 'not_configured' }, 503);
    // Only this site's own pages may ask
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || new URL(request.url).host;
    const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return ''; } };
    if (hostOf(request.headers.get('origin')) !== host) return json({ ok: false, error: 'Wrong site.' }, 403);

    let b = {}; try { b = (await request.json()) || {}; } catch (e) {}
    if (b.action === 'code') {
      if (hostOf(b.redirect_uri) !== host) return json({ ok: false, error: 'Wrong site.' }, 403);
      const { ok, j } = await askGoogle({ grant_type: 'authorization_code', code: String(b.code || ''), code_verifier: String(b.verifier || ''), redirect_uri: b.redirect_uri });
      return ok ? grant(j, j.refresh_token) : json({ ok: false, code: 'signin', error: 'Google did not accept that sign-in. Try again.' }, 401);
    }
    const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)')), pass = m && unlock(m[1]);
    if (b.action === 'renew') {
      if (!pass) return json({ ok: false, code: 'signin' }, 401, setCookie('', 0));
      const { ok, j } = await askGoogle({ grant_type: 'refresh_token', refresh_token: pass.r });
      if (ok) return grant(j, j.refresh_token || pass.r);
      return j.error === 'invalid_grant' ? json({ ok: false, code: 'signin' }, 401, setCookie('', 0)) : json({ ok: false, error: 'Google is not answering.' }, 502);
    }
    if (b.action === 'out') {
      if (pass) { try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: pass.r }).toString() }); } catch (e) {} }
      return json({ ok: true }, 200, setCookie('', 0));
    }
    return json({ ok: false, error: 'Bad request.' }, 400);
  },
};
