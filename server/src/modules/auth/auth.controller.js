import { asyncHandler } from '../../utils/asyncHandler.js';
import { clearAuthCookies, setAuthSession, setCsrfCookie } from './auth.cookies.js';
import { authenticateUser, registerUser } from './auth.service.js';
import { signAccessToken } from './auth.tokens.js';

export const register = asyncHandler(async (req, res) => {
  const user = await registerUser(req.body);

  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    data: { user },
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

export const issueCsrfToken = (req, res) => {
  const csrfToken = setCsrfCookie(res);

  res.status(200).json({
    success: true,
    message: 'CSRF token issued',
    data: { csrfToken },
  });
};
