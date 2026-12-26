import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import User from '../users/user.model.js';
import { isEmailRelayConfigured, sendRegistrationOtpEmail } from './emailRelay.js';
import { verifyGoogleIdToken } from './googleAuth.js';
import RegistrationOtp from './registrationOtp.model.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const SALT_ROUNDS = 12;

const hashOtpCode = (email, code) =>
  crypto.createHmac('sha256', env.jwtSecret).update(`${email}:${code}`).digest('hex');

const safeHashEqual = (left, right) => {
  const leftBuf = Buffer.from(String(left), 'utf8');
  const rightBuf = Buffer.from(String(right), 'utf8');
  return leftBuf.length === rightBuf.length && crypto.timingSafeEqual(leftBuf, rightBuf);
};

// Used only to keep the failed-login code path roughly the same cost whether or
// not the email exists, reducing timing-based account enumeration.
const DUMMY_PASSWORD_HASH = '$2b$12$aXNXaLgk91XF1HcfuR3ItebiNbgVp1yWhnHkfCAfaQknGWyg8Fro2';

export const registerUser = async ({ name, email, password, role }) => {
  if (role && role !== 'customer') {
    throw new ApiError(400, 'Role cannot be set during registration');
  }

  if (env.appEnv === 'production' || isEmailRelayConfigured()) {
    throw new ApiError(400, 'Email OTP verification is required to create an account');
  }

  const existingUser = await User.exists({ email });

  if (existingUser) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  try {
    const user = await User.create({
      name,
      email,
      password,
      role: 'customer',
    });

    return user.toSafeObject();
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    throw error;
  }
};

export const requestRegistrationOtp = async ({ name, email, password, role }) => {
  if (role && role !== 'customer') {
    throw new ApiError(400, 'Role cannot be set during registration');
  }

  const existingUser = await User.exists({ email });
  if (existingUser) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const now = new Date();
  const existingOtp = await RegistrationOtp.findOne({ email });
  if (existingOtp && existingOtp.resendAvailableAt > now) {
    const waitSeconds = Math.ceil((existingOtp.resendAvailableAt.getTime() - now.getTime()) / 1000);
    throw new ApiError(
      429,
      `Please wait ${waitSeconds} seconds before requesting another verification code.`
    );
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtpCode(email, otp);
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
  const resendAvailableAt = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);

  await RegistrationOtp.findOneAndUpdate(
    { email },
    {
      $set: {
        email,
        name,
        passwordHash,
        otpHash,
        attempts: 0,
        expiresAt,
        resendAvailableAt,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  try {
    await sendRegistrationOtpEmail({
      to: email,
      name,
      otp,
      expiresInMinutes: Math.round(OTP_TTL_MS / 60_000),
    });
  } catch (error) {
    await RegistrationOtp.deleteOne({ email }).catch(() => {});
    throw error;
  }

  return {
    email,
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    resendCooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
  };
};

export const verifyRegistrationOtp = async ({ email, otp }) => {
  const pending = await RegistrationOtp.findOne({ email }).select('+passwordHash +otpHash');

  if (!pending || pending.expiresAt <= new Date()) {
    if (pending) {
      await RegistrationOtp.deleteOne({ _id: pending._id }).catch(() => {});
    }
    throw new ApiError(400, 'Verification code is invalid or expired. Please request a new code.');
  }

  if (pending.attempts >= OTP_MAX_ATTEMPTS) {
    await RegistrationOtp.deleteOne({ _id: pending._id }).catch(() => {});
    throw new ApiError(
      429,
      'Too many incorrect verification attempts. Please request a new code.'
    );
  }

  const expectedHash = hashOtpCode(email, otp);
  if (!safeHashEqual(pending.otpHash, expectedHash)) {
    const nextAttempts = pending.attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await RegistrationOtp.deleteOne({ _id: pending._id }).catch(() => {});
      throw new ApiError(
        429,
        'Too many incorrect verification attempts. Please request a new code.'
      );
    }

    pending.attempts = nextAttempts;
    await pending.save();
    throw new ApiError(400, 'Invalid verification code. Please try again.');
  }

  const existingUser = await User.exists({ email });
  if (existingUser) {
    await RegistrationOtp.deleteOne({ _id: pending._id }).catch(() => {});
    throw new ApiError(409, 'An account with this email already exists');
  }

  try {
    const user = new User({
      name: pending.name,
      email: pending.email,
      password: pending.passwordHash,
      role: 'customer',
    });
    user.$locals.passwordAlreadyHashed = true;
    await user.save();

    await RegistrationOtp.deleteOne({ _id: pending._id }).catch(() => {});
    return user;
  } catch (error) {
    if (error?.code === 11000) {
      await RegistrationOtp.deleteOne({ _id: pending._id }).catch(() => {});
      throw new ApiError(409, 'An account with this email already exists');
    }

    throw error;
  }
};

export const authenticateUser = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+password');
  const passwordHash = user?.password ?? DUMMY_PASSWORD_HASH;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  if (!user || !user.password || !user.isActive || !passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  return user;
};

const normalizeDisplayName = (rawName, email) => {
  const fallback = email.split('@')[0] || 'Customer';
  const cleaned = (rawName || fallback).trim().slice(0, 80);
  return cleaned.length >= 2 ? cleaned : `${cleaned} User`.slice(0, 80);
};

export const authenticateGoogleUser = async ({ credential }) => {
  const configuredClientId = process.env.GOOGLE_CLIENT_ID?.trim() || env.googleClientId;
  const profile = await verifyGoogleIdToken(credential, configuredClientId);

  let user = await User.findOne({ email: profile.email }).select('+googleId');

  if (user) {
    if (!user.isActive) {
      throw new ApiError(401, 'Invalid email or password');
    }

    if (user.googleId && user.googleId !== profile.googleId) {
      throw new ApiError(409, 'This email is already linked to a different Google account');
    }

    let needsSave = false;
    if (!user.googleId) {
      user.googleId = profile.googleId;
      needsSave = true;
    }
    if (profile.avatarUrl && user.avatarUrl !== profile.avatarUrl) {
      user.avatarUrl = profile.avatarUrl;
      needsSave = true;
    }

    if (needsSave) {
      await user.save();
    }

    return user;
  }

  try {
    user = await User.create({
      name: normalizeDisplayName(profile.name, profile.email),
      email: profile.email,
      googleId: profile.googleId,
      avatarUrl: profile.avatarUrl || '',
      role: 'customer',
    });

    return user;
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    throw error;
  }
};

export const updateUserProfile = async (userId, { name, email, phone, alternateContact, address }) => {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new ApiError(404, 'Account not found');
  }

  if (email !== user.email) {
    const emailTaken = await User.exists({ email, _id: { $ne: user._id } });
    if (emailTaken) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    user.email = email;
  }

  user.name = name;
  user.phone = phone ?? '';
  user.alternateContact = alternateContact ?? '';

  if (address) {
    user.address = {
      addressLine1: address.addressLine1 || '',
      addressLine2: address.addressLine2 || '',
      city: address.city || '',
      state: address.state || '',
      postalCode: address.postalCode || '',
      countryCode: address.countryCode || 'IN',
    };
  }

  try {
    await user.save();
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    throw error;
  }

  return user.toSafeObject();
};
