/**
 * Cloudflare Pages middleware for the production storefront.
 * Serves robots.txt (allowing public storefront indexing while disallowing /admin)
 * and passes all other requests through cleanly.
 */
export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  if (url.pathname === '/robots.txt') {
    return new Response('User-agent: *\nAllow: /\nDisallow: /admin\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return next();
}
