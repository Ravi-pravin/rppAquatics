import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(currentDirectory, '../../.env');

dotenv.config({ path: envPath, quiet: true });

const DURATION_PATTERN = /^(\d+)(ms|s|m|h|d)$/;
const DURATION_UNIT_MS = {
  ms: 1,
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const parseDurationToMs = (value) => {
  const match = DURATION_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  return Number.parseInt(match[1], 10) * DURATION_UNIT_MS[match[2]];
};

const envSchema = z.object({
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
  RAZORPAY_KEY_ID: z
    .string()
    .trim()
    .min(1)
    .optional(),
  RAZORPAY_KEY_SECRET: z.string().trim().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  const details = parsedEnv.error.issues
    .map((issue) => `- ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
    .join('\n');

  console.error(
    `Invalid environment configuration:\n${details}\nCheck server/.env against server/.env.example.`
  );
  process.exit(1);
}

const data = parsedEnv.data;
const isProduction = data.NODE_ENV === 'production';

if (isProduction && data.COOKIE_SECURE === 'false') {
  console.error(
    'Invalid environment configuration:\n' +
      '- COOKIE_SECURE: cannot be "false" when NODE_ENV is "production"; auth cookies must be Secure.\n' +
      'Check server/.env against server/.env.example.'
  );
  process.exit(1);
}

const cookieSecure = data.COOKIE_SECURE ? data.COOKIE_SECURE === 'true' : isProduction;
const corsAllowLocalhost = data.CORS_ALLOW_LOCALHOST === 'true';

if (data.COOKIE_SAME_SITE === 'none' && !cookieSecure) {
  console.error(
    'Invalid environment configuration:\n' +
      '- COOKIE_SAME_SITE: "none" requires secure cookies. Set COOKIE_SECURE=true or NODE_ENV=production.\n' +
      'Check server/.env against server/.env.example.'
  );
  process.exit(1);
}

const jwtExpiresInMs = parseDurationToMs(data.JWT_EXPIRES_IN);

if (!jwtExpiresInMs) {
  console.error(
    'Invalid environment configuration:\n' +
      '- JWT_EXPIRES_IN: could not be parsed into a token lifetime.\n' +
      'Check server/.env against server/.env.example.'
  );
  process.exit(1);
}

const env = {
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
  razorpayKeyId: data.RAZORPAY_KEY_ID,
  razorpayKeySecret: data.RAZORPAY_KEY_SECRET,
  razorpayWebhookSecret: data.RAZORPAY_WEBHOOK_SECRET,
};

export default env;
