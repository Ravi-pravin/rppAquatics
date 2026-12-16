const NETWORK_FALLBACK = 'Unable to reach the server. Please try again.';
const DEFAULT_FALLBACK = 'Something went wrong. Please try again.';

export const getApiErrorMessage = (error, fallback = DEFAULT_FALLBACK) => {
  const issues = error?.response?.data?.errors;

  if (Array.isArray(issues) && issues.length > 0) {
    return issues
      .map((issue) => issue?.message)
      .filter(Boolean)
      .join(' ');
  }

  if (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED') {
    return NETWORK_FALLBACK;
  }

  if (!error?.response) {
    return error?.message || fallback;
  }

  return error.response.data?.message || fallback;
};

export const getFieldErrors = (error) => {
  const issues = error?.response?.data?.errors;

  if (!Array.isArray(issues)) {
    return {};
  }

  return issues.reduce((errors, issue) => {
    if (issue?.field && issue?.message) {
      errors[issue.field] = issue.message;
    }

    return errors;
  }, {});
};

export const isUnauthorized = (error) => error?.response?.status === 401;
