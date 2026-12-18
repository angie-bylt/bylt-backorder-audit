// Password gate for the BYLT Backorder Reconciliation site.
// Set two environment variables in Netlify (Site configuration -> Environment variables):
//   SITE_PASSWORD  the password people type
//   AUTH_SECRET    any long random text (signs the login cookie)
const COOKIE = 'bo_auth';
const DAYS = 30;
const enc = new TextEncoder();

async function sign(text, secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function readCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}
async function valid(token, secret) {
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, await sign(exp, secret));
}
function page(error, status) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · BYLT Backorder Reconciliation</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F6F6F4;font-family:Inter,system-ui,sans-serif;color:#1A1A18}
form{background:#fff;border:1px solid #E4E4E0;border-radius:12px;padding:32px;width:320px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.brand{font-weight:700;letter-spacing:.18em;font-size:20px;margin:0 0 4px}
h1{font-size:15px;font-weight:500;margin:0 0 20px;color:#5C5C58}
label{display:block;font-size:13px;font-weight:500;margin-bottom:6px}
input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #CFCFCA;border-radius:8px;font-size:15px}
input:focus{outline:2px solid #1F4E8C;outline-offset:1px}
button{margin-top:16px;width:100%;padding:11px;border:0;border-radius:8px;background:#1F4E8C;color:#fff;font-size:15px;font-weight:500;cursor:pointer}
.err{color:#B42318;font-size:13px;margin:10px 0 0}
</style></head><body>
<form method="post" action="/login">
<p class="brand">BYLT</p><h1>Backorder Reconciliation</h1>
<label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" autofocus required>
${error ? '<p class="err" role="alert">Wrong password. Try again.</p>' : ''}
<button type="submit">Sign in</button>
</form></body></html>`;
  return new Response(html, {status, headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store'}});
}

export default async (req, context) => {
  const url = new URL(req.url);
  const password = Netlify.env.get('SITE_PASSWORD');
  const secret = Netlify.env.get('AUTH_SECRET');
  if (!password || !secret) return new Response('Site is locked: SITE_PASSWORD and AUTH_SECRET are not set in Netlify.', {status: 503});

  if (url.pathname === '/logout') {
    return new Response(null, {status: 303, headers: {location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`}});
  }
  if (url.pathname === '/login' && req.method === 'POST') {
    const form = await req.formData();
    const typed = String(form.get('password') || '');
    if (!same(await sign(typed, secret), await sign(password, secret))) return page(true, 401);
    const exp = String(Date.now() + DAYS * 864e5);
    const token = exp + '.' + await sign(exp, secret);
    return new Response(null, {status: 303, headers: {location: '/', 'set-cookie': `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`}});
  }
  if (await valid(readCookie(req, COOKIE), secret)) return context.next();
  return page(false, 401);
};
