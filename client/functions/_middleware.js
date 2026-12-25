const timingSafeEqualString = (left, right) => {
  const encoder = new TextEncoder();
  const leftBytes = encoder.encode(String(left));
  const rightBytes = encoder.encode(String(right));
  const maxLength = Math.max(leftBytes.length, rightBytes.length);
  let diff = leftBytes.length ^ rightBytes.length;

  for (let index = 0; index < maxLength; index += 1) {
    const a = index < leftBytes.length ? leftBytes[index] : 0;
    const b = index < rightBytes.length ? rightBytes[index] : 0;
    diff |= a ^ b;
  }

  return diff === 0;
};

const parseBasicAuthHeader = (headerValue) => {
  if (typeof headerValue !== 'string' || !headerValue.startsWith('Basic ')) {
    return null;
  }

  const encoded = headerValue.slice(6).trim();
  if (!encoded) return null;

  try {
    const decoded = atob(encoded);
    const separatorIndex = decoded.indexOf(':');
    if (separatorIndex === -1) return null;
    return {
      username: decoded.slice(0, separatorIndex),
      password: decoded.slice(separatorIndex + 1),
    };
  } catch {
    return null;
  }
};

const appendHeaderPreservingResponse = (response, headerName, headerValue) => {
  const headers = new Headers(response.headers);
  headers.set(headerName, headerValue);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

/**
 * Cloudflare Pages middleware for develop vs production environment controls.
 *
 * Host environment variables (set in Cloudflare Pages dashboard, never committed):
 * - APP_ENV: "develop" or "production" (required; fails closed if missing/invalid)
 * - DEVELOP_BASIC_AUTH_USER / DEVELOP_BASIC_AUTH_PASS: required when APP_ENV="develop",
 *   ignored when APP_ENV="production".
 */
export async function onRequest(context) {
  const { request, env = {}, next } = context;
  const appEnv = typeof env.APP_ENV === 'string' ? env.APP_ENV.trim() : '';
  const url = new URL(request.url);

  if (appEnv !== 'develop' && appEnv !== 'production') {
    return new Response(
      'Environment misconfigured: APP_ENV must be set to "develop" or "production".',
      {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  }

  if (appEnv === 'production') {
    if (url.pathname === '/robots.txt') {
      return new Response('User-agent: *\nAllow: /\nDisallow: /admin\n', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    return next();
  }

  // APP_ENV === 'develop': never indexable and always protected by Basic Auth.
  if (url.pathname === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const expectedUser =
    typeof env.DEVELOP_BASIC_AUTH_USER === 'string' ? env.DEVELOP_BASIC_AUTH_USER : '';
  const expectedPass =
    typeof env.DEVELOP_BASIC_AUTH_PASS === 'string' ? env.DEVELOP_BASIC_AUTH_PASS : '';

  if (!expectedUser || !expectedPass) {
    return new Response('Develop Basic Auth credentials are not configured.', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const supplied = parseBasicAuthHeader(request.headers.get('Authorization'));
  const userMatches = supplied
    ? timingSafeEqualString(supplied.username, expectedUser)
    : false;
  const passMatches = supplied
    ? timingSafeEqualString(supplied.password, expectedPass)
    : false;

  if (!supplied || !userMatches || !passMatches) {
    return new Response('Authentication required.', {
      status: 401,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'WWW-Authenticate': 'Basic realm="RPP Aquatics Develop", charset="UTF-8"',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const response = await next();
  return appendHeaderPreservingResponse(response, 'X-Robots-Tag', 'noindex, nofollow');
}
