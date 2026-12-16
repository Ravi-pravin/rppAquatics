import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const runCorsScenario = ({ nodeEnv, corsAllowLocalhost }) => {
  const script = `
import assert from 'node:assert/strict';
import http from 'node:http';

Object.assign(process.env, {
  NODE_ENV: ${JSON.stringify(nodeEnv)},
  PORT: '5099',
  CLIENT_URL: 'https://app.example.com',
  RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_MAX: '10000',
  AUTH_RATE_LIMIT_WINDOW_MS: '900000',
  AUTH_RATE_LIMIT_MAX: '10000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/rpp_cors_test',
  JWT_SECRET: 'cors-test-only-jwt-secret-value-1234567890',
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

  const originFor = async (origin) => {
    const response = await fetch(baseUrl + '/api/v1/health', {
      headers: { origin },
    });

    return response.headers.get('access-control-allow-origin');
  };

  const preflight = await fetch(baseUrl + '/api/v1/auth/login', {
    method: 'OPTIONS',
    headers: {
      origin: 'https://app.example.com',
      'access-control-request-method': 'POST',
      'access-control-request-headers':
        'content-type,authorization,x-csrf-token,x-requested-with',
    },
  });

  console.log(JSON.stringify({
    configuredOrigin: await originFor('https://app.example.com'),
    localhostOrigin: await originFor('http://localhost:5173'),
    preflightOrigin: preflight.headers.get('access-control-allow-origin'),
    preflightCredentials: preflight.headers.get('access-control-allow-credentials'),
    preflightMethods: preflight.headers.get('access-control-allow-methods'),
    preflightHeaders: preflight.headers.get('access-control-allow-headers'),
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

describe('CORS localhost opt-in flag', () => {
  it('rejects localhost when CORS_ALLOW_LOCALHOST is false', () => {
    const result = runCorsScenario({ nodeEnv: 'production', corsAllowLocalhost: 'false' });

    assert.equal(result.configuredOrigin, 'https://app.example.com');
    assert.notEqual(result.localhostOrigin, 'http://localhost:5173');
  });

  it('accepts localhost when CORS_ALLOW_LOCALHOST is true', () => {
    const result = runCorsScenario({ nodeEnv: 'production', corsAllowLocalhost: 'true' });

    assert.equal(result.configuredOrigin, 'https://app.example.com');
    assert.equal(result.localhostOrigin, 'http://localhost:5173');
  });

  it('keeps the configured client origin accepted in both modes', () => {
    const disabled = runCorsScenario({ nodeEnv: 'production', corsAllowLocalhost: 'false' });
    const enabled = runCorsScenario({ nodeEnv: 'production', corsAllowLocalhost: 'true' });

    assert.equal(disabled.configuredOrigin, 'https://app.example.com');
    assert.equal(enabled.configuredOrigin, 'https://app.example.com');
  });

  it('is controlled by the explicit flag, not NODE_ENV', () => {
    const productionWithFlag = runCorsScenario({
      nodeEnv: 'production',
      corsAllowLocalhost: 'true',
    });
    const developmentWithoutFlag = runCorsScenario({
      nodeEnv: 'development',
      corsAllowLocalhost: 'false',
    });

    assert.equal(productionWithFlag.localhostOrigin, 'http://localhost:5173');
    assert.notEqual(developmentWithoutFlag.localhostOrigin, 'http://localhost:5173');
  });

  it('preserves credentials, methods, and allowed headers', () => {
    const result = runCorsScenario({ nodeEnv: 'production', corsAllowLocalhost: 'true' });

    assert.equal(result.preflightOrigin, 'https://app.example.com');
    assert.equal(result.preflightCredentials, 'true');

    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
      assert.ok(result.preflightMethods.includes(method), `missing method ${method}`);
    }

    const allowedHeaders = String(result.preflightHeaders).toLowerCase();

    for (const header of ['content-type', 'authorization', 'x-csrf-token', 'x-requested-with']) {
      assert.ok(allowedHeaders.includes(header), `missing header ${header}`);
    }
  });
});
