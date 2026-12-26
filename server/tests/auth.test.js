import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jsonwebtoken from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { authorizeRoles } from '../src/middlewares/authorizeRoles.js';
import { setEmailSenderForTests } from '../src/modules/auth/emailRelay.js';
import { setGoogleTokenVerifierForTests } from '../src/modules/auth/googleAuth.js';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

// These must be set before the application modules are imported, because
// config/env.js validates the environment at module load time.
process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_test';
process.env.JWT_SECRET = 'integration-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let app;
let User;
let RegistrationOtp;
let env;
let memoryServer;
let server;
let baseUrl;

const unsafeHeaders = {
  origin: TRUSTED_ORIGIN,
  'x-requested-with': 'XMLHttpRequest',
};

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

const cookiesFrom = (response) => {
  const cookies = {};

  for (const setCookie of response.setCookies) {
    const [pair] = setCookie.split(';');
    const separatorIndex = pair.indexOf('=');
    const name = pair.slice(0, separatorIndex).trim();
    const value = pair.slice(separatorIndex + 1);

    if (!(name in cookies) || value) {
      cookies[name] = value;
    }
  }

  return cookies;
};

const api = async (path, { method = 'GET', body, cookies = {}, headers = {} } = {}) => {
  const requestHeaders = { ...headers };

  if (body !== undefined) {
    requestHeaders['content-type'] = 'application/json';
  }

  if (Object.keys(cookies).length > 0) {
    requestHeaders.cookie = buildCookieHeader(cookies);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let parsedBody = null;

  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  return {
    status: response.status,
    body: parsedBody,
    setCookies: response.headers.getSetCookie(),
  };
};

const register = (overrides = {}) =>
  api('/api/v1/auth/register', {
    method: 'POST',
    headers: unsafeHeaders,
    body: {
      name: 'Test User',
      email: 'test.user@example.com',
      password: VALID_PASSWORD,
      ...overrides,
    },
  });

const login = (email, password) =>
  api('/api/v1/auth/login', {
    method: 'POST',
    headers: unsafeHeaders,
    body: { email, password },
  });

// Exercises authorizeRoles directly so role checks are covered without
// exposing a test-only admin route in the production router.
const runRoleMiddleware = (user, ...allowedRoles) => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  let nextCalled = false;

  authorizeRoles(...allowedRoles)({ user }, res, () => {
    nextCalled = true;
  });

  return { statusCode: res.statusCode, body: res.body, nextCalled };
};

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri('rpp_aquatics_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: RegistrationOtp } = await import('../src/modules/auth/registrationOtp.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await User.deleteMany({});
  await RegistrationOtp.deleteMany({});
  setGoogleTokenVerifierForTests(null);
  setEmailSenderForTests(null);
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.EMAIL_RELAY_URL;
  delete process.env.EMAIL_RELAY_SECRET;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await mongoose.disconnect();

  if (memoryServer) {
    await memoryServer.stop();
  }
});

describe('Authentication API', () => {
  it('registers a customer and stores only a hashed password', async () => {
    const response = await register({ email: 'New.User@Example.COM' });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.user.email, 'new.user@example.com');
    assert.equal(response.body.data.user.role, 'customer');
    assert.equal(response.body.data.user.isActive, true);
    assert.ok(response.body.data.user.id);
    assert.equal(JSON.stringify(response.body).includes('password'), false);

    const storedUser = await User.findOne({ email: 'new.user@example.com' }).select('+password');

    assert.ok(storedUser.password.startsWith('$2'));
    assert.notEqual(storedUser.password, VALID_PASSWORD);
    assert.equal(await User.countDocuments(), 1);
  });

  it('rejects duplicate registrations, including different casing', async () => {
    const first = await register({ email: 'duplicate@example.com' });
    const second = await register({ email: 'DUPLICATE@example.com' });

    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
    assert.equal(second.body.success, false);
    assert.equal(await User.countDocuments(), 1);
  });

  it('rejects role escalation through public registration', async () => {
    const response = await register({ email: 'escalate@example.com', role: 'admin' });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(await User.countDocuments({ role: 'admin' }), 0);
    assert.equal(await User.countDocuments(), 0);
  });

  it('logs in with valid credentials and issues httpOnly auth and readable CSRF cookies', async () => {
    await register({ email: 'login@example.com' });

    const response = await login('login@example.com', VALID_PASSWORD);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.user.email, 'login@example.com');
    assert.equal(JSON.stringify(response.body).includes('password'), false);

    const authCookie = response.setCookies.find((cookie) =>
      cookie.startsWith(`${env.cookieName}=`)
    );
    const csrfCookie = response.setCookies.find((cookie) =>
      cookie.startsWith(`${env.csrfCookieName}=`)
    );

    assert.ok(authCookie, 'expected an auth cookie');
    assert.match(authCookie, /HttpOnly/i);
    assert.match(authCookie, /SameSite=Lax/i);
    assert.ok(csrfCookie, 'expected a CSRF cookie');
    assert.doesNotMatch(csrfCookie, /HttpOnly/i);
  });

  it('rejects an incorrect password with a generic response', async () => {
    await register({ email: 'wrong-password@example.com' });

    const response = await login('wrong-password@example.com', 'WrongPassword123!');

    assert.equal(response.status, 401);
    assert.equal(response.body.message, 'Invalid email or password');
    assert.equal(
      response.setCookies.some((cookie) => cookie.startsWith(`${env.cookieName}=`)),
      false
    );
  });

  it('rejects an unknown email with the same generic response', async () => {
    const unknown = await login('nobody@example.com', VALID_PASSWORD);
    const wrongPassword = await login('nobody-else@example.com', 'WrongPassword123!');

    assert.equal(unknown.status, 401);
    assert.equal(unknown.body.message, 'Invalid email or password');
    assert.equal(wrongPassword.body.message, unknown.body.message);
  });

  it('rejects an inactive user at login', async () => {
    await User.create({
      name: 'Inactive User',
      email: 'inactive@example.com',
      password: VALID_PASSWORD,
      isActive: false,
    });

    const response = await login('inactive@example.com', VALID_PASSWORD);

    assert.equal(response.status, 401);
    assert.equal(response.body.message, 'Invalid email or password');
  });

  it('rejects /me with a valid token for an inactive user', async () => {
    const user = await User.create({
      name: 'Inactive Session User',
      email: 'inactive-session@example.com',
      password: VALID_PASSWORD,
      isActive: false,
    });

    const token = signAccessToken(user._id);
    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: token },
    });

    assert.equal(response.status, 401);
    assert.deepEqual(response.body, {
      success: false,
      message: 'Authentication required',
    });
    assert.equal(response.body.data, undefined);
  });

  it('rejects /me when the authentication cookie is missing', async () => {
    const response = await api('/api/v1/auth/me');

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects an invalid JWT', async () => {
    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: 'not-a-valid-jwt' },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects a validly signed token with a malformed subject', async () => {
    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: signAccessToken('not-an-object-id') },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.message, 'Authentication required');
  });

  it('rejects an expired JWT', async () => {
    const user = await User.create({
      name: 'Expired User',
      email: 'expired@example.com',
      password: VALID_PASSWORD,
    });

    const expiredToken = jsonwebtoken.sign({ sub: user._id.toString() }, env.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '-1s',
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
    });

    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: expiredToken },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects a JWT signed with the wrong secret', async () => {
    const user = await User.create({
      name: 'Wrong Secret User',
      email: 'wrong-secret@example.com',
      password: VALID_PASSWORD,
    });

    const token = jsonwebtoken.sign(
      { sub: user._id.toString() },
      'a-different-secret-value-that-is-long-enough-123456',
      {
        algorithm: 'HS256',
        expiresIn: '1h',
        issuer: env.jwtIssuer,
        audience: env.jwtAudience,
      }
    );

    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: token },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects a JWT with the wrong issuer', async () => {
    const user = await User.create({
      name: 'Wrong Issuer User',
      email: 'wrong-issuer@example.com',
      password: VALID_PASSWORD,
    });

    const token = jsonwebtoken.sign({ sub: user._id.toString() }, env.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '1h',
      issuer: 'some-other-issuer',
      audience: env.jwtAudience,
    });

    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: token },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('rejects a JWT with the wrong audience', async () => {
    const user = await User.create({
      name: 'Wrong Audience User',
      email: 'wrong-audience@example.com',
      password: VALID_PASSWORD,
    });

    const token = jsonwebtoken.sign({ sub: user._id.toString() }, env.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '1h',
      issuer: env.jwtIssuer,
      audience: 'some-other-audience',
    });

    const response = await api('/api/v1/auth/me', {
      cookies: { [env.cookieName]: token },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
  });

  it('returns the current user from /me without a password hash', async () => {
    await register({ email: 'me@example.com', name: 'Me User' });
    const loginResponse = await login('me@example.com', VALID_PASSWORD);
    const cookies = cookiesFrom(loginResponse);

    const response = await api('/api/v1/auth/me', { cookies });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.user.email, 'me@example.com');
    assert.equal(response.body.data.user.name, 'Me User');
    assert.equal(response.body.data.user.role, 'customer');
    assert.equal(response.body.data.user.phone, '');
    assert.equal(response.body.data.user.alternateContact, '');
    assert.equal(response.body.data.user.address.countryCode, 'IN');
    assert.equal(JSON.stringify(response.body).includes('password'), false);
  });

  it('updates the current user profile including contact details and delivery address', async () => {
    await register({ email: 'profile@example.com', name: 'Profile User' });
    const loginResponse = await login('profile@example.com', VALID_PASSWORD);
    const cookies = cookiesFrom(loginResponse);

    const updateResponse = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: { ...unsafeHeaders, 'x-csrf-token': cookies[env.csrfCookieName] },
      cookies,
      body: {
        name: 'Updated Name',
        email: 'updated.profile@example.com',
        phone: '+91 98765 43210',
        alternateContact: 'WhatsApp +91 98765 43210',
        address: {
          addressLine1: '12 Lake View Road',
          addressLine2: 'Near Central Park',
          city: 'Chennai',
          state: 'Tamil Nadu',
          postalCode: '600001',
          countryCode: 'in',
        },
      },
    });

    assert.equal(updateResponse.status, 200);
    assert.equal(updateResponse.body.success, true);
    assert.equal(updateResponse.body.data.user.name, 'Updated Name');
    assert.equal(updateResponse.body.data.user.email, 'updated.profile@example.com');
    assert.equal(updateResponse.body.data.user.phone, '+91 98765 43210');
    assert.equal(updateResponse.body.data.user.alternateContact, 'WhatsApp +91 98765 43210');
    assert.deepEqual(updateResponse.body.data.user.address, {
      addressLine1: '12 Lake View Road',
      addressLine2: 'Near Central Park',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600001',
      countryCode: 'IN',
    });
    assert.equal(updateResponse.body.data.user.role, 'customer');

    const meResponse = await api('/api/v1/auth/me', { cookies });
    assert.equal(meResponse.status, 200);
    assert.equal(meResponse.body.data.user.email, 'updated.profile@example.com');
    assert.equal(meResponse.body.data.user.phone, '+91 98765 43210');
    assert.equal(meResponse.body.data.user.address.city, 'Chennai');
  });

  it('rejects role escalation, duplicate email, invalid phone, missing CSRF, and unauthenticated profile updates', async () => {
    await register({ email: 'first@example.com', name: 'First User' });
    await register({ email: 'second@example.com', name: 'Second User' });
    const loginResponse = await login('first@example.com', VALID_PASSWORD);
    const cookies = cookiesFrom(loginResponse);
    const csrfHeaders = { ...unsafeHeaders, 'x-csrf-token': cookies[env.csrfCookieName] };

    const roleAttempt = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: csrfHeaders,
      cookies,
      body: {
        name: 'First User',
        email: 'first@example.com',
        role: 'admin',
      },
    });
    assert.equal(roleAttempt.status, 400);

    const duplicateEmail = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: csrfHeaders,
      cookies,
      body: {
        name: 'First User',
        email: 'SECOND@example.com',
      },
    });
    assert.equal(duplicateEmail.status, 409);

    const invalidPhone = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: csrfHeaders,
      cookies,
      body: {
        name: 'First User',
        email: 'first@example.com',
        phone: '123',
      },
    });
    assert.equal(invalidPhone.status, 400);

    const missingCsrf = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: unsafeHeaders,
      cookies,
      body: {
        name: 'First User',
        email: 'first@example.com',
      },
    });
    assert.equal(missingCsrf.status, 403);

    const unauthenticated = await api('/api/v1/auth/me', {
      method: 'PATCH',
      headers: unsafeHeaders,
      body: {
        name: 'Guest',
        email: 'guest@example.com',
      },
    });
    assert.equal(unauthenticated.status, 401);

    const stored = await User.findOne({ email: 'first@example.com' });
    assert.equal(stored.role, 'customer');
  });

  it('denies a customer role through the authorization middleware', () => {
    const result = runRoleMiddleware({ role: 'customer' }, 'admin');

    assert.equal(result.nextCalled, false);
    assert.equal(result.statusCode, 403);
    assert.equal(result.body.success, false);
  });

  it('allows an admin role through the authorization middleware', () => {
    const result = runRoleMiddleware({ role: 'admin' }, 'admin');

    assert.equal(result.nextCalled, true);
    assert.equal(result.body, null);
  });

  it('rejects authorization when no user is attached', () => {
    const result = runRoleMiddleware(undefined, 'admin');

    assert.equal(result.nextCalled, false);
    assert.equal(result.statusCode, 401);
    assert.equal(result.body.success, false);
  });

  it('rejects authorizeRoles() with no arguments at setup time', () => {
    assert.throws(() => authorizeRoles(), TypeError);
  });

  it('rejects an empty array passed as an allowedRoles argument at setup time', () => {
    assert.throws(() => authorizeRoles([]), TypeError);
  });

  it('rejects a nested array of roles at setup time', () => {
    assert.throws(() => authorizeRoles(['admin']), TypeError);
  });

  it('rejects an undefined allowedRoles argument at setup time', () => {
    assert.throws(() => authorizeRoles(undefined), TypeError);
  });

  it('rejects a null allowedRoles argument at setup time', () => {
    assert.throws(() => authorizeRoles(null), TypeError);
  });

  it('rejects an empty string allowedRoles argument at setup time', () => {
    assert.throws(() => authorizeRoles(''), TypeError);
  });

  it('rejects an unknown role name at setup time', () => {
    assert.throws(() => authorizeRoles('superadmin'), TypeError);
  });

  it('allows a customer role when customer access is permitted', () => {
    const result = runRoleMiddleware({ role: 'customer' }, 'customer');

    assert.equal(result.nextCalled, true);
    assert.equal(result.body, null);
  });

  it('allows an admin role when admin access is permitted', () => {
    const result = runRoleMiddleware({ role: 'admin' }, 'admin');

    assert.equal(result.nextCalled, true);
    assert.equal(result.statusCode, 200);
  });

  it('rejects a request when req.user.role is missing', () => {
    const result = runRoleMiddleware({}, 'admin');

    assert.equal(result.nextCalled, false);
    assert.equal(result.statusCode, 403);
    assert.equal(result.body.success, false);
  });

  it('rejects a request when req.user.role is unexpected', () => {
    const result = runRoleMiddleware({ role: 'superadmin' }, 'admin');

    assert.equal(result.nextCalled, false);
    assert.equal(result.statusCode, 403);
    assert.equal(result.body.success, false);
  });

  it('clears the authentication and CSRF cookies on logout', async () => {
    await register({ email: 'logout@example.com' });
    const loginResponse = await login('logout@example.com', VALID_PASSWORD);
    const cookies = cookiesFrom(loginResponse);

    const response = await api('/api/v1/auth/logout', {
      method: 'POST',
      headers: { ...unsafeHeaders, 'x-csrf-token': cookies[env.csrfCookieName] },
      cookies,
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const clearedAuthCookie = response.setCookies.find((cookie) =>
      cookie.startsWith(`${env.cookieName}=`)
    );
    const clearedCsrfCookie = response.setCookies.find((cookie) =>
      cookie.startsWith(`${env.csrfCookieName}=`)
    );

    assert.ok(clearedAuthCookie);
    assert.match(clearedAuthCookie, /Expires=Thu, 01 Jan 1970/);
    assert.ok(clearedCsrfCookie);
    assert.match(clearedCsrfCookie, /Expires=Thu, 01 Jan 1970/);
  });

  it('rejects an authenticated state change without the CSRF token', async () => {
    await register({ email: 'csrf@example.com' });
    const loginResponse = await login('csrf@example.com', VALID_PASSWORD);

    const response = await api('/api/v1/auth/logout', {
      method: 'POST',
      headers: unsafeHeaders,
      cookies: cookiesFrom(loginResponse),
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
  });

  it('rejects state-changing requests from an untrusted origin', async () => {
    const response = await api('/api/v1/auth/register', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example.com',
        'x-requested-with': 'XMLHttpRequest',
      },
      body: {
        name: 'Attacker',
        email: 'attacker@example.com',
        password: VALID_PASSWORD,
      },
    });

    assert.equal(response.status, 403);
    assert.equal(await User.countDocuments(), 0);
  });

  it('provisions an admin once and does not overwrite it on re-run', async () => {
    const adminEmail = 'provisioned-admin@example.com';
    const adminPassword = 'ProvisionPass123!';
    const adminDatabase = 'rpp_admin_provisioning_test';
    const scriptEnvironment = {
      ...process.env,
      MONGODB_URI: memoryServer.getUri(adminDatabase),
      ADMIN_NAME: 'Provisioned Admin',
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: adminPassword,
    };

    const firstRun = execFileSync(process.execPath, ['scripts/createAdmin.js'], {
      cwd: serverRoot,
      env: scriptEnvironment,
      encoding: 'utf8',
      timeout: 30000,
    });

    assert.match(firstRun, /Admin account provisioned/);
    assert.equal(firstRun.includes(adminPassword), false);

    const adminCollection = mongoose.connection.useDb(adminDatabase).collection('users');
    const createdAdmin = await adminCollection.findOne({ email: adminEmail });

    assert.ok(createdAdmin);
    assert.equal(createdAdmin.role, 'admin');
    assert.ok(createdAdmin.password.startsWith('$2'));
    assert.notEqual(createdAdmin.password, adminPassword);

    const secondRun = execFileSync(process.execPath, ['scripts/createAdmin.js'], {
      cwd: serverRoot,
      env: scriptEnvironment,
      encoding: 'utf8',
      timeout: 30000,
    });

    assert.match(secondRun, /already exists/);
    assert.equal(secondRun.includes(adminPassword), false);

    const unchangedAdmin = await adminCollection.findOne({ email: adminEmail });

    assert.equal(unchangedAdmin.role, 'admin');
    assert.equal(unchangedAdmin.password, createdAdmin.password);
  });

  it('keeps the health and readiness endpoints working', async () => {
    const health = await api('/api/v1/health');
    const readiness = await api('/api/v1/health/ready');

    assert.equal(health.status, 200);
    assert.equal(health.body.success, true);
    assert.equal(readiness.status, 200);
    assert.equal(readiness.body.data.database, 'connected');
  });

  it('signs in a new Google customer, saves their avatarUrl, and issues session cookies', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
    setGoogleTokenVerifierForTests(async (token, expectedClientId) => {
      assert.equal(token, 'valid-google-id-token-12345');
      assert.equal(expectedClientId, 'test-google-client-id.apps.googleusercontent.com');
      return {
        googleId: 'google-sub-1001',
        email: 'aquarist@gmail.com',
        name: 'Gmail Aquarist',
        avatarUrl: 'https://lh3.googleusercontent.com/a/sample-photo=s96-c',
      };
    });

    const response = await api('/api/v1/auth/google', {
      method: 'POST',
      headers: unsafeHeaders,
      body: { credential: 'valid-google-id-token-12345' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.user.email, 'aquarist@gmail.com');
    assert.equal(response.body.data.user.name, 'Gmail Aquarist');
    assert.equal(response.body.data.user.role, 'customer');
    assert.equal(
      response.body.data.user.avatarUrl,
      'https://lh3.googleusercontent.com/a/sample-photo=s96-c'
    );
    assert.equal(JSON.stringify(response.body).includes('google-sub-1001'), false);

    // A Google-only user cannot log in via password login
    const passwordAttempt = await login('aquarist@gmail.com', VALID_PASSWORD);
    assert.equal(passwordAttempt.status, 401);
  });

  it('links an existing admin account on Google sign-in without changing role and rejects mismatched googleId', async () => {
    await User.create({
      name: 'Store Admin',
      email: 'admin.gmail@gmail.com',
      password: VALID_PASSWORD,
      role: 'admin',
    });

    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
    setGoogleTokenVerifierForTests(async () => ({
      googleId: 'google-admin-sub-1',
      email: 'admin.gmail@gmail.com',
      name: 'Store Admin',
      avatarUrl: 'https://lh3.googleusercontent.com/a/admin-pic=s96-c',
    }));

    const linked = await api('/api/v1/auth/google', {
      method: 'POST',
      headers: unsafeHeaders,
      body: { credential: 'valid-admin-google-token-123' },
    });

    assert.equal(linked.status, 200);
    assert.equal(linked.body.data.user.role, 'admin');
    assert.equal(
      linked.body.data.user.avatarUrl,
      'https://lh3.googleusercontent.com/a/admin-pic=s96-c'
    );

    // Different googleId for same email must be rejected
    setGoogleTokenVerifierForTests(async () => ({
      googleId: 'google-different-sub-2',
      email: 'admin.gmail@gmail.com',
      name: 'Other Person',
      avatarUrl: '',
    }));

    const mismatch = await api('/api/v1/auth/google', {
      method: 'POST',
      headers: unsafeHeaders,
      body: { credential: 'different-google-token-456' },
    });

    assert.equal(mismatch.status, 409);
  });

  it('returns 503 when Google sign-in is not configured on the server', async () => {
    const response = await api('/api/v1/auth/google', {
      method: 'POST',
      headers: unsafeHeaders,
      body: { credential: 'some-google-token-12345' },
    });

    assert.equal(response.status, 503);
  });

  it('registers a customer via Email OTP, prevents double-hashing, signs them in, and cleans up the OTP record', async () => {
    let sentEmail = null;
    setEmailSenderForTests(async (payload) => {
      sentEmail = payload;
    });

    const requestRes = await api('/api/v1/auth/register/request-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: {
        name: 'OTP Customer',
        email: 'OTP.Customer@Example.COM',
        password: VALID_PASSWORD,
      },
    });

    assert.equal(requestRes.status, 200);
    assert.equal(requestRes.body.success, true);
    assert.equal(requestRes.body.data.email, 'otp.customer@example.com');
    assert.ok(sentEmail);
    assert.equal(sentEmail.to, 'otp.customer@example.com');
    assert.match(sentEmail.otp, /^\d{6}$/);
    assert.equal(await User.countDocuments(), 0);

    // Resend within cooldown is rejected with 429
    const cooldownRes = await api('/api/v1/auth/register/request-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: {
        name: 'OTP Customer',
        email: 'otp.customer@example.com',
        password: VALID_PASSWORD,
      },
    });
    assert.equal(cooldownRes.status, 429);

    // Wrong OTP is rejected with 400
    const wrongOtp = sentEmail.otp === '000000' ? '111111' : '000000';
    const wrongRes = await api('/api/v1/auth/register/verify-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: {
        email: 'otp.customer@example.com',
        otp: wrongOtp,
      },
    });
    assert.equal(wrongRes.status, 400);
    assert.equal(await User.countDocuments(), 0);

    // Valid OTP creates the customer and signs them in
    const verifyRes = await api('/api/v1/auth/register/verify-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: {
        email: 'otp.customer@example.com',
        otp: sentEmail.otp,
      },
    });
    assert.equal(verifyRes.status, 201);
    assert.equal(verifyRes.body.data.user.email, 'otp.customer@example.com');
    assert.equal(verifyRes.body.data.user.role, 'customer');
    assert.equal(await RegistrationOtp.countDocuments(), 0);

    // Auth cookie works immediately on /me
    const cookies = cookiesFrom(verifyRes);
    const meRes = await api('/api/v1/auth/me', { cookies });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, 'otp.customer@example.com');

    // Stored password hash works with normal password login (no double-hashing)
    const loginRes = await login('otp.customer@example.com', VALID_PASSWORD);
    assert.equal(loginRes.status, 200);
  });

  it('enforces OTP max attempts, rejects role escalation, and blocks direct /register when relay is configured', async () => {
    let sentOtp = '';
    setEmailSenderForTests(async ({ otp }) => {
      sentOtp = otp;
    });

    const roleEscalation = await api('/api/v1/auth/register/request-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: {
        name: 'Bad Actor',
        email: 'bad@example.com',
        password: VALID_PASSWORD,
        role: 'admin',
      },
    });
    assert.equal(roleEscalation.status, 400);

    await api('/api/v1/auth/register/request-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: {
        name: 'Locked Out',
        email: 'locked@example.com',
        password: VALID_PASSWORD,
      },
    });

    const wrongOtp = sentOtp === '000000' ? '111111' : '000000';
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = await api('/api/v1/auth/register/verify-otp', {
        method: 'POST',
        headers: unsafeHeaders,
        body: { email: 'locked@example.com', otp: wrongOtp },
      });
      assert.equal(res.status, 400);
    }

    // 5th wrong attempt invalidates the OTP with 429
    const fifthAttempt = await api('/api/v1/auth/register/verify-otp', {
      method: 'POST',
      headers: unsafeHeaders,
      body: { email: 'locked@example.com', otp: wrongOtp },
    });
    assert.equal(fifthAttempt.status, 429);
    assert.equal(await RegistrationOtp.countDocuments({ email: 'locked@example.com' }), 0);

    // Direct /register is blocked when EMAIL_RELAY_URL + EMAIL_RELAY_SECRET are configured
    process.env.EMAIL_RELAY_URL = 'https://script.google.com/macros/s/test/exec';
    process.env.EMAIL_RELAY_SECRET = 'relay-test-secret-123456';
    const bypassRes = await register({ email: 'bypass@example.com' });
    assert.equal(bypassRes.status, 400);
    assert.match(bypassRes.body.message, /OTP verification is required/i);
  });
});
