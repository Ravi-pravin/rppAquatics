import axios from 'axios';
import { API_PREFIX } from '../utils/constants.js';

const SAFE_METHODS = new Set(['get', 'head', 'options']);
const CSRF_ERROR_MESSAGE = 'Invalid or missing CSRF token';

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000' : '');

if (!apiBaseUrl) {
  throw new Error('VITE_API_BASE_URL is required for the RPP Aquatics client.');
}

let csrfToken = null;

const apiClient = axios.create({
  baseURL: `${String(apiBaseUrl).replace(/\/$/, '')}${API_PREFIX}`,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

apiClient.interceptors.request.use((config) => {
  const method = String(config.method || 'get').toLowerCase();

  if (csrfToken && !SAFE_METHODS.has(method)) {
    config.headers.set('X-CSRF-Token', csrfToken);
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const responseMessage = error.response?.data?.message;

    if (
      error.response?.status === 403 &&
      responseMessage === CSRF_ERROR_MESSAGE &&
      originalRequest &&
      !originalRequest._csrfRetried
    ) {
      originalRequest._csrfRetried = true;

      try {
        await fetchCsrfToken();
        return apiClient(originalRequest);
      } catch {
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export const setCsrfToken = (token) => {
  csrfToken = token;
};

export const clearCsrfToken = () => {
  csrfToken = null;
};

export const fetchCsrfToken = async () => {
  const response = await apiClient.get('/auth/csrf');
  const token = response.data?.data?.csrfToken;

  if (!token) {
    throw new Error('The server did not return a CSRF token.');
  }

  setCsrfToken(token);
  return token;
};

export default apiClient;
