/**
 * Adds search-engine noindex headers on the develop environment only.
 * Production never sets X-Robots-Tag: noindex, nofollow.
 */
export const createEnvironmentHeadersMiddleware = (appEnv) => (req, res, next) => {
  if (appEnv === 'develop') {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  return next();
};

export const createRobotsTxtHandler = (appEnv) => (_req, res) => {
  res.type('text/plain; charset=utf-8');
  if (appEnv === 'develop') {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.status(200).send('User-agent: *\nDisallow: /\n');
  }

  return res.status(200).send('User-agent: *\nDisallow: /api/\n');
};
