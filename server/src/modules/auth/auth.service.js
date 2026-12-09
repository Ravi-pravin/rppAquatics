import bcrypt from 'bcryptjs';
import ApiError from '../../utils/ApiError.js';
import User from '../users/user.model.js';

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

  if (!user || !user.isActive || !passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  return user;
};
