import mongoose from 'mongoose';
import env from '../config/env.js';
import User from '../modules/users/user.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../modules/auth/auth.tokens.js';

const respondUnauthorized = (res) =>
  res.status(401).json({
    success: false,
    message: 'Authentication required',
  });

export const authenticate = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[env.cookieName];

  if (!token) {
    return respondUnauthorized(res);
  }

  let payload;

  try {
    payload = verifyAccessToken(token);
  } catch {
    return respondUnauthorized(res);
  }

  if (typeof payload?.sub !== 'string' || !mongoose.isValidObjectId(payload.sub)) {
    return respondUnauthorized(res);
  }

  const user = await User.findById(payload.sub);

  if (!user || !user.isActive) {
    return respondUnauthorized(res);
  }

  req.user = user;

  return next();
});

export default authenticate;
