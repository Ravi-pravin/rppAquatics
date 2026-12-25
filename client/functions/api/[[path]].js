const HOP_BY_HOP_AND_SENSITIVE_HEADERS = new Set([
  'authorization',
  'connection',
  'content-length',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'x-proxy-secret',
]);

const normalizeApiOrigin = (rawOrigin) => {
  if (typeof rawOrigin !== 'string' || !rawOrigin.trim()) return null;
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
};

/**
 * Same-origin /api/* reverse proxy for Cloudflare Pages.
 *
 * Keeps auth and CSRF cookies first-party (SameSite=Lax, Secure) while
 * forwarding Origin, Referer, Cookie, X-CSRF-Token, and X-Requested-With to
 * the Render backend unchanged. Strips the Basic Auth Authorization header so
 * develop gate credentials are never forwarded to the backend.
 */
export async function onRequest(context) {
  const { request, env = {} } = context;
  const apiOrigin = normalizeApiOrigin(env.API_ORIGIN);

  if (!apiOrigin) {
    return new Response(
      JSON.stringify({
        success: false,
        message: 'API_ORIGIN is not configured for this environment.',
      }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${apiOrigin}${incomingUrl.pathname}${incomingUrl.search}`;

  const forwardedHeaders = new Headers();
  for (const [key, value] of request.headers.entries()) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_AND_SENSITIVE_HEADERS.has(lower) || lower.startsWith('cf-')) {
      continue;
    }
    forwardedHeaders.set(key, value);
  }
  forwardedHeaders.set('X-Forwarded-Host', incomingUrl.host);
  forwardedHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));

  const proxySharedSecret =
    typeof env.PROXY_SHARED_SECRET === 'string' ? env.PROXY_SHARED_SECRET.trim() : '';
  if (proxySharedSecret) {
    forwardedHeaders.set('X-Proxy-Secret', proxySharedSecret);
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const fetchImpl = context.fetchImpl || fetch;
  const upstreamResponse = await fetchImpl(targetUrl, {
    method,
    headers: forwardedHeaders,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: upstreamResponse.headers,
  });
}
