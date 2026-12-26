import { z } from 'zod';

export const APP_ENVS = Object.freeze(['local', 'production']);

const DURATION_PATTERN = /^(\d+)(ms|s|m|h|d)$/;
const DURATION_UNIT_MS = {
  ms: 1,
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const LOCALHOST_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);

const WEAK_SECRET_PATTERNS = [
  /change[-_]?me/i,
  /replace[-_]?with/i,
  /your[-_]?secret/i,
  /example/i,
  /placeholder/i,
  /jwt[-_]?secret/i,
  /dev[-_]?secret/i,
  /test[-_]?only/i,
  /secret[-_]?key/i,
  /password/i,
  /default/i,
  /12345678/,
  /qwerty/i,
];

const parseDurationToMs = (value) => {
  const match = DURATION_PATTERN.exec(value);
  if (!match) return null;
  return Number.parseInt(match[1], 10) * DURATION_UNIT_MS[match[2]];
};

export const isWeakJwtSecret = (secret) => {
  if (typeof secret !== 'string' || secret.length < 32) return true;
  if (WEAK_SECRET_PATTERNS.some((pattern) => pattern.test(secret))) return true;
  const distinctCharacters = new Set(secret).size;
  if (distinctCharacters < 10) return true;
  return false;
};

const isLocalhostUrl = (urlValue) => {
  try {
    const parsed = new URL(urlValue);
    return LOCALHOST_HOSTNAMES.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
};

const isLocalMongoUri = (mongoUri) => {
  try {
    const parsed = new URL(mongoUri);
    return LOCALHOST_HOSTNAMES.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
};

const envSchema = z.object({
  APP_ENV: z.enum(APP_ENVS).default('local'),
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORT: z.coerce.number().int().min(1).max(65535),
  CLIENT_URL: z.string().trim().url('CLIENT_URL must be a valid URL'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive(),
  RATE_LIMIT_MAX: z.coerce.number().int().positive(),
  MONGODB_URI: z
    .string()
    .trim()
    .min(1, 'MONGODB_URI is required')
    .refine((value) => /^mongodb(\+srv)?:\/\/.+/.test(value), {
      message: 'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    }),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z
    .string()
    .trim()
    .regex(DURATION_PATTERN, 'JWT_EXPIRES_IN must look like 30m, 12h or 1d')
    .default('1d'),
  JWT_ISSUER: z.string().trim().min(1).default('rpp-aquatics'),
  JWT_AUDIENCE: z.string().trim().min(1).default('rpp-aquatics-client'),
  COOKIE_NAME: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]+$/, 'COOKIE_NAME may only contain letters, numbers, _ and -')
    .default('rpp_access_token'),
  CSRF_COOKIE_NAME: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]+$/, 'CSRF_COOKIE_NAME may only contain letters, numbers, _ and -')
    .default('rpp_csrf'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().trim().max(253).optional(),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  CORS_ALLOW_LOCALHOST: z.enum(['true', 'false']).default('false'),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  GOOGLE_CLIENT_ID: z.string().trim().max(255).optional().default(''),
  EMAIL_RELAY_URL: z
    .string()
    .trim()
    .max(500)
    .refine((value) => value === '' || /^https:\/\/.+/.test(value), {
      message: 'EMAIL_RELAY_URL must be a valid https:// URL',
    })
    .optional()
    .default(''),
  EMAIL_RELAY_SECRET: z.string().trim().max(255).optional().default(''),
});

export const parseEnvConfig = (rawEnv) => {
  const parsedEnv = envSchema.safeParse(rawEnv);

  if (!parsedEnv.success) {
    const errors = parsedEnv.error.issues.map(
      (issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`
    );
    return { success: false, errors };
  }

  const data = parsedEnv.data;
  const appEnv = data.APP_ENV;
  const isProduction = data.NODE_ENV === 'production' || appEnv === 'production';
  const errors = [];

  if (isProduction && data.COOKIE_SECURE === 'false') {
    errors.push(
      'COOKIE_SECURE: cannot be "false" in production; auth cookies must be Secure.'
    );
  }

  const cookieSecure = data.COOKIE_SECURE ? data.COOKIE_SECURE === 'true' : isProduction;
  const corsAllowLocalhost = data.CORS_ALLOW_LOCALHOST === 'true';

  if (data.COOKIE_SAME_SITE === 'none' && !cookieSecure) {
    errors.push(
      'COOKIE_SAME_SITE: "none" requires secure cookies. Set COOKIE_SECURE=true or NODE_ENV=production.'
    );
  }

  if (appEnv === 'production') {
    if (isWeakJwtSecret(data.JWT_SECRET)) {
      errors.push(
        'JWT_SECRET: weak or example secret is not allowed when APP_ENV is "production". Generate a random 48-byte secret.'
      );
    }

    const clientUrlParsed = new URL(data.CLIENT_URL);
    if (isLocalhostUrl(data.CLIENT_URL)) {
      errors.push('CLIENT_URL: cannot point to localhost when APP_ENV is "production".');
    }
    if (clientUrlParsed.protocol !== 'https:') {
      errors.push('CLIENT_URL: must use https:// when APP_ENV is "production".');
    }
    if (corsAllowLocalhost) {
      errors.push('CORS_ALLOW_LOCALHOST: must be "false" when APP_ENV is "production".');
    }
    if (isLocalMongoUri(data.MONGODB_URI)) {
      errors.push('MONGODB_URI: cannot point to localhost when APP_ENV is "production".');
    }
  }

  const jwtExpiresInMs = parseDurationToMs(data.JWT_EXPIRES_IN);
  if (!jwtExpiresInMs) {
    errors.push('JWT_EXPIRES_IN: could not be parsed into a token lifetime.');
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    env: {
      appEnv,
      nodeEnv: data.NODE_ENV,
      isProduction,
      port: data.PORT,
      clientUrl: new URL(data.CLIENT_URL).origin,
      rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
      rateLimitMax: data.RATE_LIMIT_MAX,
      mongodbUri: data.MONGODB_URI,
      jwtSecret: data.JWT_SECRET,
      jwtExpiresIn: data.JWT_EXPIRES_IN,
      jwtExpiresInMs,
      jwtIssuer: data.JWT_ISSUER,
      jwtAudience: data.JWT_AUDIENCE,
      cookieName: data.COOKIE_NAME,
      csrfCookieName: data.CSRF_COOKIE_NAME,
      cookieSameSite: data.COOKIE_SAME_SITE,
      cookieDomain: data.COOKIE_DOMAIN || undefined,
      cookieSecure,
      corsAllowLocalhost,
      authRateLimitWindowMs: data.AUTH_RATE_LIMIT_WINDOW_MS,
      authRateLimitMax: data.AUTH_RATE_LIMIT_MAX,
      googleClientId: data.GOOGLE_CLIENT_ID || '',
      emailRelayUrl: data.EMAIL_RELAY_URL || '',
      emailRelaySecret: data.EMAIL_RELAY_SECRET || '',
    },
  };
};
