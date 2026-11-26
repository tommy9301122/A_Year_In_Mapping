const callbackPath = '/auth/osu/callback';
const sessionAge = 7 * 24 * 60 * 60;
const encoder = new TextEncoder();

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
function decode(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
}
function cookie(request, name) {
  const key = name + '=';
  return request.headers.get('Cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(key))?.slice(key.length);
}
function setCookie(name, value, age, secure) {
  return `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
function signingKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode('AYIM osu session v1\n' + secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
}
async function signUser(user, secret) {
  const payload = encode(encoder.encode(JSON.stringify({...user, expires: Date.now() + sessionAge * 1000})));
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), encoder.encode(payload));
  return payload + '.' + encode(new Uint8Array(signature));
}
async function readUser(request, secret) {
  const value = cookie(request, 'ayim_user');
  if (!value || !secret || value.length > 3000) return null;
  try {
    const [payload, signature, extra] = value.split('.');
    if (extra !== undefined || !await crypto.subtle.verify('HMAC', await signingKey(secret), decode(signature), encoder.encode(payload))) return null;
    const {id, username, expires} = JSON.parse(new TextDecoder().decode(decode(payload)));
    return expires > Date.now() ? {id, username} : null;
  } catch { return null; }
}

export async function osuRoute(request, env, recapFor, baseHeaders, providerFetch = fetch) {
  const url = new URL(request.url);
  const secure = url.protocol === 'https:';
  const headers = new Headers({...baseHeaders, 'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer'});
  const redirect = path => {
    headers.set('Location', path);
    return new Response(null, {status:303, headers});
  };
  const json = (value, status = 200) => {
    headers.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(value), {status, headers});
  };
  const logout = url.pathname === '/auth/osu/logout';
  if (request.method !== (logout ? 'POST' : 'GET')) {
    headers.set('Allow', logout ? 'POST' : 'GET');
    return new Response(null, {status:405, headers});
  }
  if (logout) {
    if (request.headers.get('Origin') !== url.origin) return json({error:'Invalid origin'}, 403);
    headers.append('Set-Cookie', setCookie('ayim_user', '', 0, secure));
    return json({ok:true});
  }
  const {OSU_CLIENT_ID, OSU_CLIENT_SECRET, OSU_REDIRECT_URI} = env;
  let callback;
  try { callback = new URL(OSU_REDIRECT_URI); } catch {}
  const enabled = Boolean(OSU_CLIENT_ID && OSU_CLIENT_SECRET && callback &&
    callback.href === callback.origin + callbackPath &&
    (callback.protocol === 'https:' || ['127.0.0.1','localhost'].includes(callback.hostname)));
  if (url.pathname === '/api/session' || url.pathname === '/api/recap') {
    const user = await readUser(request, OSU_CLIENT_SECRET);
    if (url.pathname === '/api/session') return json({user, loginEnabled:enabled});
    return json({user, ...recapFor(user?.id)});
  }
  if (!enabled) return redirect('/recap?login=unavailable');
  if (OSU_REDIRECT_URI !== url.origin + callbackPath) {
    // Always use the registered origin so the state cookie follows the callback.
    return url.pathname === '/auth/osu/login'
      ? redirect(new URL('/auth/osu/login', OSU_REDIRECT_URI).href) : redirect('/recap?login=failed');
  }
  if (url.pathname === '/auth/osu/login') {
    const state = encode(crypto.getRandomValues(new Uint8Array(32)));
    headers.append('Set-Cookie', setCookie('ayim_state', state, 600, secure));
    const authorize = new URL('https://osu.ppy.sh/oauth/authorize');
    authorize.search = new URLSearchParams({client_id:OSU_CLIENT_ID, redirect_uri:OSU_REDIRECT_URI,
      response_type:'code', scope:'identify', state});
    return redirect(authorize.href);
  }
  const state = cookie(request, 'ayim_state');
  headers.append('Set-Cookie', setCookie('ayim_state', '', 0, secure));
  if (!state || state !== url.searchParams.get('state')) return redirect('/recap?login=failed');
  if (url.searchParams.get('error') === 'access_denied') return redirect('/recap?login=cancelled');
  const code = url.searchParams.get('code');
  if (!code) return redirect('/recap?login=failed');
  try {
    const token = await providerFetch('https://osu.ppy.sh/oauth/token', {
      method:'POST', headers:{Accept:'application/json'}, redirect:'error',
      body:new URLSearchParams({client_id:OSU_CLIENT_ID, client_secret:OSU_CLIENT_SECRET,
        redirect_uri:OSU_REDIRECT_URI, grant_type:'authorization_code', code})
    });
    if (!token.ok) throw new Error();
    const {access_token} = await token.json();
    if (!access_token) throw new Error();
    const profile = await providerFetch('https://osu.ppy.sh/api/v2/me', {redirect:'error',
      headers:{Accept:'application/json', Authorization:'Bearer ' + access_token}});
    if (!profile.ok) throw new Error();
    const {id, username} = await profile.json();
    if (!Number.isSafeInteger(id) || id <= 0 || typeof username !== 'string' || !username) throw new Error();
    headers.append('Set-Cookie', setCookie('ayim_user', await signUser({id, username}, OSU_CLIENT_SECRET), sessionAge, secure));
    return redirect('/recap');
  } catch { return redirect('/recap?login=failed'); }
}
