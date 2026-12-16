const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72;

const passwordByteLength = (value) => new TextEncoder().encode(value).length;

const validateEmail = (errors, email) => {
  const value = email.trim();

  if (!value) {
    errors.email = 'Email is required';
  } else if (value.length > 254 || !EMAIL_PATTERN.test(value)) {
    errors.email = 'A valid email address is required';
  }
};

export const validateLogin = ({ email, password }) => {
  const errors = {};

  validateEmail(errors, email);

  if (!password) {
    errors.password = 'Password is required';
  }

  return errors;
};

export const validateRegister = ({ name, email, password }) => {
  const errors = {};
  const trimmedName = name.trim();

  if (trimmedName.length < 2 || trimmedName.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters';
  }

  validateEmail(errors, email);

  if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters';
  } else if (passwordByteLength(password) > MAX_PASSWORD_BYTES) {
    errors.password = 'Password must be at most 72 bytes';
  }

  return errors;
};

export const hasValidationErrors = (errors) => Object.keys(errors).length > 0;
