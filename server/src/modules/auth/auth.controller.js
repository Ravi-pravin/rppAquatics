import { asyncHandler } from '../../utils/asyncHandler.js';
import { clearAuthCookies, setAuthSession, setCsrfCookie } from './auth.cookies.js';
import {
  authenticateGoogleUser,
  authenticateUser,
  registerUser,
  requestRegistrationOtp,
  updateUserProfile,
  verifyRegistrationOtp,
} from './auth.service.js';
import { signAccessToken } from './auth.tokens.js';

export const register = asyncHandler(async (req, res) => {
  const user = await registerUser(req.body);

  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    data: { user },
  });
});

export const sendRegisterOtp = asyncHandler(async (req, res) => {
  const result = await requestRegistrationOtp(req.body);

  res.status(200).json({
    success: true,
    message: 'Verification code sent to your email',
    data: result,
  });
});

export const verifyRegisterOtp = asyncHandler(async (req, res) => {
  const user = await verifyRegistrationOtp(req.body);
  const accessToken = signAccessToken(user._id);

  setAuthSession(res, accessToken);

  res.status(201).json({
    success: true,
    message: 'Email verified and account created successfully',
    data: { user: user.toSafeObject() },
  });
});

export const login = asyncHandler(async (req, res) => {
  const user = await authenticateUser(req.body);
  const accessToken = signAccessToken(user._id);

  setAuthSession(res, accessToken);

  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    data: { user: user.toSafeObject() },
  });
});

export const googleLogin = asyncHandler(async (req, res) => {
  const user = await authenticateGoogleUser(req.body);
  const accessToken = signAccessToken(user._id);

  setAuthSession(res, accessToken);

  res.status(200).json({
    success: true,
    message: 'Signed in with Google successfully',
    data: { user: user.toSafeObject() },
  });
});

export const logout = (req, res) => {
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
};

export const getCurrentUser = (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Authenticated user retrieved',
    data: { user: req.user.toSafeObject() },
  });
};

export const updateCurrentUserProfile = asyncHandler(async (req, res) => {
  const user = await updateUserProfile(req.user._id, req.body);

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
});

export const issueCsrfToken = (req, res) => {
  const csrfToken = setCsrfCookie(res);

  res.status(200).json({
    success: true,
    message: 'CSRF token issued',
    data: { csrfToken },
  });
};
