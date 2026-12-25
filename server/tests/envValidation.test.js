import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { isWeakJwtSecret, parseEnvConfig } from '../src/config/envValidation.js';
import {
  createEnvironmentHeadersMiddleware,
  createRobotsTxtHandler,
} from '../src/middlewares/environmentHeaders.js';
import { createProxySharedSecretMiddleware } from '../src/middlewares/proxySharedSecret.js';

const STRONG_SECRET = 'k9P2mX7vQ4rT8nW1zB6cF3hJ5lS0dG9yA4uE2iO8pM1qR7tV';

const baseLocalEnv = {
  APP_ENV: 'local',
  NODE_ENV: 'development',
  PORT: '5000',
  CLIENT_URL: 'http://localhost:5173',
  RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_MAX: '100',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/rpp_aquatics_local',
  JWT_SECRET: STRONG_SECRET,
  JWT_EXPIRES_IN: '1d',
  COOKIE_SAME_SITE: 'lax',
  COOKIE_SECURE: 'false',
  CORS_ALLOW_LOCALHOST: 'false',
};

const baseProductionEnv = {
  ...baseLocalEnv,
  APP_ENV: 'production',
  NODE_ENV: 'production',
  CLIENT_URL: 'https://rppaquatics.pages.dev',
  MONGODB_URI: 'mongodb+srv://produser:prodpass@cluster0.example.mongodb.net/rpp_aquatics_prod',
  COOKIE_SECURE: 'true',
};

describe('Backend environment validation', () => {
  it('accepts valid local, develop, and production configurations', () => {
    const localResult = parseEnvConfig(baseLocalEnv);
    const developResult = parseEnvConfig({
      ...baseProductionEnv,
      APP_ENV: 'develop',
      CLIENT_URL: 'https://rppaquatics-dev.pages.dev',
    });
    const prodResult = parseEnvConfig(baseProductionEnv);

    assert.equal(localResult.success, true);
    assert.equal(localResult.env.appEnv, 'local');
    assert.equal(localResult.env.cookieSecure, false);

    assert.equal(developResult.success, true);
    assert.equal(developResult.env.appEnv, 'develop');
    assert.equal(developResult.env.isDevelop, true);
    assert.equal(developResult.env.cookieSecure, true);

    assert.equal(prodResult.success, true);
    assert.equal(prodResult.env.appEnv, 'production');
    assert.equal(prodResult.env.isProduction, true);
    assert.equal(prodResult.env.isDevelop, false);
    assert.equal(prodResult.env.cookieSecure, true);
  });

  it('rejects missing required variables and invalid APP_ENV values', () => {
    const missingMongo = parseEnvConfig({ ...baseLocalEnv, MONGODB_URI: '' });
    const missingJwt = parseEnvConfig({ ...baseLocalEnv, JWT_SECRET: undefined });
    const invalidAppEnv = parseEnvConfig({ ...baseLocalEnv, APP_ENV: 'staging' });

    assert.equal(missingMongo.success, false);
    assert.equal(missingJwt.success, false);
    assert.equal(invalidAppEnv.success, false);
  });

  it('refuses to start in production with weak, short, or example JWT secrets', () => {
    const weakSecrets = [
      'short',
      'change-me-change-me-change-me-1234',
      'replace-with-your-own-production-secret',
      'example-secret-value-for-production-001',
      'a'.repeat(48),
      '1234567890123456789012345678901234567890',
    ];

    for (const secret of weakSecrets) {
      assert.equal(isWeakJwtSecret(secret), true, `Expected weak: ${secret}`);
      const result = parseEnvConfig({ ...baseProductionEnv, JWT_SECRET: secret });
      assert.equal(result.success, false, `Production should reject secret: ${secret}`);
    }
  });

  it('refuses to start in production when CLIENT_URL is localhost or HTTP, or localhost CORS/DB is enabled', () => {
    const localhostClient = parseEnvConfig({
      ...baseProductionEnv,
      CLIENT_URL: 'http://localhost:5173',
    });
    const httpClient = parseEnvConfig({
      ...baseProductionEnv,
      CLIENT_URL: 'http://rppaquatics.pages.dev',
    });
    const localhostCors = parseEnvConfig({
      ...baseProductionEnv,
      CORS_ALLOW_LOCALHOST: 'true',
    });
    const localDb = parseEnvConfig({
      ...baseProductionEnv,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/rpp_aquatics_prod',
    });
    const insecureCookie = parseEnvConfig({
      ...baseProductionEnv,
      COOKIE_SECURE: 'false',
    });

    assert.equal(localhostClient.success, false);
    assert.equal(httpClient.success, false);
    assert.equal(localhostCors.success, false);
    assert.equal(localDb.success, false);
    assert.equal(insecureCookie.success, false);
  });
});

describe('Backend noindex headers and robots.txt by APP_ENV', () => {
  const probeApp = async (appEnv) => {
    const app = express();
    app.use(createEnvironmentHeadersMiddleware(appEnv));
    app.get('/robots.txt', createRobotsTxtHandler(appEnv));
    app.get('/api/v1/health', (_req, res) => res.json({ success: true }));

    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const health = await fetch(`${base}/api/v1/health`);
      const robots = await fetch(`${base}/robots.txt`);
      return {
        healthRobotsHeader: health.headers.get('x-robots-tag'),
        robotsHeader: robots.headers.get('x-robots-tag'),
        robotsBody: await robots.text(),
      };
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  };

  it('sends X-Robots-Tag: noindex, nofollow and Disallow: / on develop', async () => {
    const result = await probeApp('develop');
    assert.equal(result.healthRobotsHeader, 'noindex, nofollow');
    assert.equal(result.robotsHeader, 'noindex, nofollow');
    assert.equal(result.robotsBody, 'User-agent: *\nDisallow: /\n');
  });

  it('never sends X-Robots-Tag: noindex on production', async () => {
    const result = await probeApp('production');
    assert.equal(result.healthRobotsHeader, null);
    assert.equal(result.robotsHeader, null);
    assert.equal(result.robotsBody.includes('Disallow: /\n'), false);
  });
});

describe('PROXY_SHARED_SECRET middleware', () => {
  const probeProxyGate = async (sharedSecret) => {
    const app = express();
    app.use(createProxySharedSecretMiddleware(sharedSecret));
    app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
    app.get('/api/v1/health', (_req, res) => res.json({ success: true }));
    app.get('/api/v1/products', (_req, res) => res.json({ success: true, data: { products: [] } }));

    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const withoutHeader = await fetch(`${base}/api/v1/products`);
      const wrongHeader = await fetch(`${base}/api/v1/products`, {
        headers: { 'X-Proxy-Secret': 'wrong-secret-value-1234' },
      });
      const validHeader = await fetch(`${base}/api/v1/products`, {
        headers: { 'X-Proxy-Secret': sharedSecret || '' },
      });
      const health = await fetch(`${base}/api/v1/health`);
      const robots = await fetch(`${base}/robots.txt`);
      return {
        withoutHeader: withoutHeader.status,
        wrongHeader: wrongHeader.status,
        validHeader: validHeader.status,
        health: health.status,
        robots: robots.status,
      };
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  };

  it('rejects direct API calls when PROXY_SHARED_SECRET is configured, while allowing proxy, health, and robots.txt', async () => {
    const secret = 'develop-proxy-shared-secret-value-9999';
    const result = await probeProxyGate(secret);

    assert.equal(result.withoutHeader, 403);
    assert.equal(result.wrongHeader, 403);
    assert.equal(result.validHeader, 200);
    assert.equal(result.health, 200);
    assert.equal(result.robots, 200);
  });

  it('is disabled when PROXY_SHARED_SECRET is unset (local mode) and rejects too-short values', async () => {
    const result = await probeProxyGate(undefined);
    assert.equal(result.withoutHeader, 200);

    const shortSecret = parseEnvConfig({
      ...baseLocalEnv,
      PROXY_SHARED_SECRET: 'too-short',
    });
    assert.equal(shortSecret.success, false);
  });
});
