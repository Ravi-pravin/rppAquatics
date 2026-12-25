import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const runCsrfOriginScenario = ({ nodeEnv, corsAllowLocalhost }) => {
  const script = `
import http from 'node:http';

Object.assign(process.env, {
  NODE_ENV: ${JSON.stringify(nodeEnv)},
  PORT: '5099',
  CLIENT_URL: 'https://app.example.com',
  RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_MAX: '10000',
  AUTH_RATE_LIMIT_WINDOW_MS: '900000',
  AUTH_RATE_LIMIT_MAX: '10000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/rpp_csrf_origin_test',
  JWT_SECRET: 'csrf-origin-test-only-jwt-secret-value-1234567890',
  JWT_EXPIRES_IN: '1h',
  COOKIE_SAME_SITE: 'lax',
  COOKIE_SECURE: ${JSON.stringify(nodeEnv === 'production' ? 'true' : 'false')},
  CORS_ALLOW_LOCALHOST: ${JSON.stringify(corsAllowLocalhost)},
});

const { default: app } = await import('./src/app.js');

const server = http.createServer(app);
server.listen(0);
await new Promise((resolve) => server.once('listening', resolve));

try {
  const { port } = server.address();
  const baseUrl = 'http://127.0.0.1:' + port;

  const postLogout = async (origin) => {
    const response = await fetch(baseUrl + '/api/v1/auth/logout', {
      method: 'POST',
      headers: {
        origin,
        'x-requested-with': 'XMLHttpRequest',
      },
    });

    let body = null;

    try {
      body = await response.json();
    } catch {
      body = null;
    }

    return {
      status: response.status,
      body,
    };
  };

  console.log(JSON.stringify({
    localhost: await postLogout('http://localhost:5173'),
    configured: await postLogout('https://app.example.com'),
    untrusted: await postLogout('https://evil.example.com'),
  }));
} finally {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
}
`;

  const output = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: serverRoot,
    encoding: 'utf8',
    env: { ...process.env },
  });

  const lines = output.trim().split(/\r?\n/);
  return JSON.parse(lines[lines.length - 1]);
};

describe('CSRF origin validation localhost opt-in flag', () => {
  it('rejects localhost when CORS_ALLOW_LOCALHOST is false', () => {
    const result = runCsrfOriginScenario({ nodeEnv: 'production', corsAllowLocalhost: 'false' });

    assert.equal(result.localhost.status, 403);
    assert.equal(result.localhost.body?.success, false);
    assert.equal(result.localhost.body?.message, 'Request origin is not allowed');
  });

  it('accepts localhost when CORS_ALLOW_LOCALHOST is true', () => {
    const result = runCsrfOriginScenario({ nodeEnv: 'production', corsAllowLocalhost: 'true' });

    assert.equal(result.localhost.status, 200);
    assert.equal(result.localhost.body?.success, true);
  });

  it('keeps the configured client origin accepted', () => {
    const disabled = runCsrfOriginScenario({ nodeEnv: 'production', corsAllowLocalhost: 'false' });
    const enabled = runCsrfOriginScenario({ nodeEnv: 'production', corsAllowLocalhost: 'true' });

    assert.equal(disabled.configured.status, 200);
    assert.equal(enabled.configured.status, 200);
  });

  it('keeps untrusted origins rejected', () => {
    const disabled = runCsrfOriginScenario({ nodeEnv: 'production', corsAllowLocalhost: 'false' });
    const enabled = runCsrfOriginScenario({ nodeEnv: 'production', corsAllowLocalhost: 'true' });

    assert.equal(disabled.untrusted.status, 403);
    assert.equal(disabled.untrusted.body?.message, 'Request origin is not allowed');
    assert.equal(enabled.untrusted.status, 403);
    assert.equal(enabled.untrusted.body?.message, 'Request origin is not allowed');
  });

  it('is controlled by the explicit flag, not NODE_ENV', () => {
    const productionWithFlag = runCsrfOriginScenario({
      nodeEnv: 'production',
      corsAllowLocalhost: 'true',
    });
    const developmentWithoutFlag = runCsrfOriginScenario({
      nodeEnv: 'development',
      corsAllowLocalhost: 'false',
    });

    assert.equal(productionWithFlag.localhost.status, 200);
    assert.equal(developmentWithoutFlag.localhost.status, 403);
    assert.equal(
      developmentWithoutFlag.localhost.body?.message,
      'Request origin is not allowed'
    );
  });
});
