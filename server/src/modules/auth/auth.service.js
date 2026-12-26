import bcrypt from 'bcryptjs';
import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import User from '../users/user.model.js';
import { verifyGoogleIdToken } from './googleAuth.js';

// Used only to keep the failed-login code path roughly the same cost whether or
// not the email exists, reducing timing-based account enumeration.
const DUMMY_PASSWORD_HASH = '$2b$12$aXNXaLgk91XF1HcfuR3ItebiNbgVp1yWhnHkfCAfaQknGWyg8Fro2';

export const registerUser = async ({ name, email, password, role }) => {
  if (role && role !== 'customer') {
    throw new ApiError(400, 'Role cannot be set during registration');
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
