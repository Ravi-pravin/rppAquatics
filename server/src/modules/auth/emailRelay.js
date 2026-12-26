import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';

const RELAY_TIMEOUT_MS = 15_000;

let testEmailSenderOverride = null;

export const setEmailSenderForTests = (sender) => {
  testEmailSenderOverride = typeof sender === 'function' ? sender : null;
};

export const isEmailRelayConfigured = () => {
  const url = (process.env.EMAIL_RELAY_URL ?? env.emailRelayUrl ?? '').trim();
  const secret = (process.env.EMAIL_RELAY_SECRET ?? env.emailRelaySecret ?? '').trim();
  return Boolean(url && secret);
};

export const sendRegistrationOtpEmail = async ({ to, name, otp, expiresInMinutes }) => {
  const subject = 'Your RPP Aquatics verification code';
  const safeName = name || 'there';
  const text = [
    `Hi ${safeName},`,
    '',
    `Your RPP Aquatics verification code is: ${otp}`,
    '',
    `This code expires in ${expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.`,
    '',
    '— RPP Aquatics',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #24342d;">
      <h2 style="color: #1f5a43; margin-bottom: 12px;">RPP Aquatics Email Verification</h2>
      <p>Hi ${safeName.replace(/[<>&"]/g, '')},</p>
      <p>Use the verification code below to complete your account registration:</p>
      <div style="font-size: 32px; font-weight: 700; letter-spacing: 8px; padding: 16px 24px; margin: 20px 0; background: #f2f6f0; border: 1px solid #d9e5da; border-radius: 12px; text-align: center; color: #1f5a43;">
        ${otp}
      </div>
      <p style="font-size: 14px; color: #5d6e66;">
        This code expires in ${expiresInMinutes} minutes. If you did not request this code, you can ignore this email.
      </p>
    </div>
  `.trim();

  if (testEmailSenderOverride) {
    await testEmailSenderOverride({ to, name: safeName, otp, subject, text, html });
    return { delivery: 'test' };
  }

  const relayUrl = (process.env.EMAIL_RELAY_URL ?? env.emailRelayUrl ?? '').trim();
  const relaySecret = (process.env.EMAIL_RELAY_SECRET ?? env.emailRelaySecret ?? '').trim();

  if (!relayUrl || !relaySecret) {
    if (env.appEnv === 'local' && env.nodeEnv !== 'production') {
      console.info(
        `[RPP Aquatics Local OTP] Verification code for ${to}: ${otp} (expires in ${expiresInMinutes}m)`
      );
      return { delivery: 'console' };
    }

    throw new ApiError(
      503,
      'Email verification service is not configured yet. Please contact the store administrator.'
    );
  }

  let response;
  try {
    response = await fetch(relayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        secret: relaySecret,
        to,
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(RELAY_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(503, 'Unable to send verification code right now. Please try again.');
  }

  if (!response.ok) {
    throw new ApiError(503, 'Unable to send verification code right now. Please try again.');
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (body && body.ok === false) {
    throw new ApiError(503, 'Unable to send verification code right now. Please try again.');
  }

  return { delivery: 'relay' };
};
