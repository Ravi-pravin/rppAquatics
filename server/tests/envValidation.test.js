import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isWeakJwtSecret, parseEnvConfig } from '../src/config/envValidation.js';

const STRONG_SECRET = 'k9P2mX7vQ4rT8nW1zB6cF3hJ5lS0dG9yA4uE2iO8pM1qR7tV';

const baseLocalEnv = {
  APP_ENV: 'local',
  NODE_ENV: 'development',
  PORT: '5000',
  CLIENT_URL: 'http://localhost:5173',
  RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_MAX: '100',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/rpp_aquatics_dev?replicaSet=rs0',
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
  it('accepts valid local and production configurations', () => {
    const localResult = parseEnvConfig(baseLocalEnv);
    const prodResult = parseEnvConfig(baseProductionEnv);

    assert.equal(localResult.success, true);
    assert.equal(localResult.env.appEnv, 'local');
    assert.equal(localResult.env.isProduction, false);
    assert.equal(localResult.env.cookieSecure, false);

    assert.equal(prodResult.success, true);
    assert.equal(prodResult.env.appEnv, 'production');
    assert.equal(prodResult.env.isProduction, true);
    assert.equal(prodResult.env.cookieSecure, true);
  });

  it('rejects missing required variables and unsupported APP_ENV values', () => {
    const missingMongo = parseEnvConfig({ ...baseLocalEnv, MONGODB_URI: '' });
    const missingJwt = parseEnvConfig({ ...baseLocalEnv, JWT_SECRET: undefined });
    const invalidAppEnv = parseEnvConfig({ ...baseLocalEnv, APP_ENV: 'develop' });
    const stagingAppEnv = parseEnvConfig({ ...baseLocalEnv, APP_ENV: 'staging' });

    assert.equal(missingMongo.success, false);
    assert.equal(missingJwt.success, false);
    assert.equal(invalidAppEnv.success, false);
    assert.equal(stagingAppEnv.success, false);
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
