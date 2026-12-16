import { USER_ROLES } from '../modules/users/user.model.js';

const VALID_ROLES = new Set(USER_ROLES);

export const authorizeRoles = (...allowedRoles) => {
  if (allowedRoles.length === 0) {
    throw new TypeError('authorizeRoles requires at least one allowed role');
  }

  for (const role of allowedRoles) {
    if (typeof role !== 'string' || role.trim().length === 0 || !VALID_ROLES.has(role)) {
      throw new TypeError(
        `authorizeRoles received an invalid allowed role (${String(role)}). Valid roles: ${USER_ROLES.join(', ')}`
      );
    }
  }

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action',
      });
    }

    return next();
  };
};

export default authorizeRoles;
