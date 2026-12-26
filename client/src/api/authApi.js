import apiClient, { clearCsrfToken, fetchCsrfToken } from './client.js';

export const register = ({ name, email, password }) =>
  apiClient.post('/auth/register', { name, email, password });

export const login = async ({ email, password }) => {
  const response = await apiClient.post('/auth/login', { email, password });

  // Login rotates the CSRF cookie, so refresh the in-memory token to match it.
  try {
    await fetchCsrfToken();
  } catch {
    clearCsrfToken();
  }

  return response;
};

export const loginWithGoogle = async (credential) => {
  const response = await apiClient.post('/auth/google', { credential });

  // Google sign-in rotates the CSRF cookie, so refresh the in-memory token to match it.
  try {
    await fetchCsrfToken();
  } catch {
    clearCsrfToken();
  }

  return response;
};

export const getCurrentUser = () => apiClient.get('/auth/me');

export const updateProfile = (profile) => apiClient.patch('/auth/me', profile);

export const logout = async () => {
  try {
    return await apiClient.post('/auth/logout');
  } finally {
    clearCsrfToken();
  }
};
