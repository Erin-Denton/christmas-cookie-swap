const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'"
};

function fail(message, status, headers = {}) {
  return new Response(message, { status, headers: { ...privateHeaders, ...headers } });
}

async function getRegistry(env) {
  if (!env.REGISTRY_URL || !env.REGISTRY_KEY) return fail('Registry unavailable', 503);
  try {
    const endpoint = new URL(env.REGISTRY_URL);
    if (endpoint.origin !== 'https://script.google.com' || !/^\/macros\/s\/[\w-]+\/exec$/.test(endpoint.pathname)) {
      return fail('Registry unavailable', 503);
    }
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: env.REGISTRY_KEY }),
      signal: AbortSignal.timeout(9000)
    });
    if (!upstream.ok) return fail('Registry unavailable', 502);
    const data = await upstream.json();
    if (!data?.ok) return fail('Registry unavailable', 502);
    return Response.json(data, { headers: privateHeaders });
  } catch {
    return fail('Registry unavailable', 502);
  }
}

export default {
  async fetch(request, env) {
    if (!env.INVITE_PASSWORD || env.INVITE_PASSWORD.length < 16) return fail('Invitation unavailable', 503);

    const expected = new TextEncoder().encode(`guest:${env.INVITE_PASSWORD}`);
    let supplied;
    try {
      const header = request.headers.get('Authorization') || '';
      supplied = Uint8Array.from(atob(header.replace(/^Basic /i, '')), letter => letter.charCodeAt(0));
    } catch {
      supplied = new Uint8Array();
    }
    if (supplied.length !== expected.length || !crypto.subtle.timingSafeEqual(supplied, expected)) {
      return fail('This invitation is for guests.', 401, { 'WWW-Authenticate': 'Basic realm="Cookie Swap", charset="UTF-8"' });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') return fail('Method not allowed', 405);
    const path = new URL(request.url).pathname;
    if (path === '/api/registry') return getRegistry(env);
    if (path === '/location.js') {
      return new Response(`window.cookieSwapAddress = ${JSON.stringify(env.EVENT_ADDRESS || '')};`, {
        headers: { ...privateHeaders, 'Content-Type': 'application/javascript; charset=utf-8' }
      });
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
    return new Response(response.body, { status: response.status, headers });
  }
};
