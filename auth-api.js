const API_BASE_URL = 'https://rpp-aquatics-api.onrender.com';

const API_PREFIX = '/api/v1';

// The CSRF token lives only in this module's memory. It is never written to
// browser storage, and the JWT stays in the HttpOnly cookie.
let csrfToken = null;

export class ApiError extends Error {
  constructor(message, status = 0, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

const parseJson = async (response) => {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const errorMessage = (payload, status) => {
  if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
    return payload.errors
      .map((error) => error?.message)
      .filter(Boolean)
      .join(' ');
  }

  return payload?.message || `Request failed with status ${status}.`;
};

const request = async (path, { method = 'GET', body, csrf = false } = {}) => {
  if (csrf && !csrfToken) {
    await fetchCsrfToken();
  }

  const headers = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  // The backend requires the double-submit token whenever an auth cookie is
  // present, including login/register/logout during an edge-case stale session.
  if (csrfToken && method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken;
  }

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Unable to reach the server. Check your connection and try again.');
  }

  const payload = await parseJson(response);

  if (!response.ok || payload?.success === false) {
    throw new ApiError(errorMessage(payload, response.status), response.status, payload?.errors || []);
  }

  return payload;
};

export const fetchCsrfToken = async () => {
  const payload = await request('/auth/csrf');
  csrfToken = payload?.data?.csrfToken || null;

  if (!csrfToken) {
    throw new ApiError('The server did not return a CSRF token.');
  }

  return csrfToken;
};

export const clearCsrfToken = () => {
  csrfToken = null;
};

export const getCsrfToken = () => csrfToken;

export const register = ({ name, email, password }) =>
  request('/auth/register', { method: 'POST', body: { name, email, password }, csrf: true });

export const login = async ({ email, password }) => {
  const payload = await request('/auth/login', { method: 'POST', body: { email, password }, csrf: true });

  // Login sets a fresh CSRF cookie, so refresh the in-memory token to match it.
  await fetchCsrfToken();

  return payload;
};

export const getSession = () => request('/auth/me');

export const logout = async () => {
  const payload = await request('/auth/logout', { method: 'POST', csrf: true });
  clearCsrfToken();

  return payload;
};

export const checkHealth = () => request('/health');

export { API_BASE_URL };
