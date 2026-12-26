import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authRateLimiter } from '../../middlewares/rateLimiters.js';
import { validate } from '../../middlewares/validate.js';
import {
  getCurrentUser,
  googleLogin,
  issueCsrfToken,
  login,
  logout,
  register,
  updateCurrentUserProfile,
} from './auth.controller.js';
import {
  googleLoginSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from './auth.validation.js';

const router = Router();

router.get('/csrf', issueCsrfToken);

router.post('/register', authRateLimiter, validate(registerSchema), register);
router.post('/login', authRateLimiter, validate(loginSchema), login);
router.post('/google', authRateLimiter, validate(googleLoginSchema), googleLogin);
router.post('/logout', logout);

router.get('/me', authenticate, getCurrentUser);
router.patch('/me', authenticate, validate(updateProfileSchema), updateCurrentUserProfile);

export default router;
