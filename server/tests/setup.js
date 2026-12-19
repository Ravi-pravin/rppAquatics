// Node's --import runs this before test modules and their static imports.
Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: '5099',
  CLIENT_URL: 'http://localhost:5173',
  RATE_LIMIT_WINDOW_MS: '900000',
  RATE_LIMIT_MAX: '10000',
  AUTH_RATE_LIMIT_WINDOW_MS: '900000',
  AUTH_RATE_LIMIT_MAX: '10000',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/rpp_aquatics_test',
  JWT_SECRET: 'integration-test-only-jwt-secret-value-1234567890',
  JWT_EXPIRES_IN: '1h',
  COOKIE_SAME_SITE: 'lax',
  COOKIE_SECURE: 'false',
  RAZORPAY_KEY_ID: 'rzp_test_paymentKey123',
  RAZORPAY_KEY_SECRET: 'payments-test-provider-secret',
  RAZORPAY_WEBHOOK_SECRET: 'payments-test-webhook-secret',
});
