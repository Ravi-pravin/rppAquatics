import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as authApi from '../api/authApi.js';
import { clearCsrfToken, fetchCsrfToken } from '../api/client.js';
import { isUnauthorized } from '../api/errors.js';
import { AuthContext } from './authContext.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const didInitialize = useRef(false);

  const restoreSession = useCallback(async () => {
    try {
      const response = await authApi.getCurrentUser();
      const currentUser = response.data?.data?.user ?? null;

      setUser(currentUser);
      return currentUser;
    } catch (error) {
      if (!isUnauthorized(error)) {
        clearCsrfToken();
      }

      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (didInitialize.current) {
      return;
    }

    didInitialize.current = true;

    const initialize = async () => {
      try {
        await fetchCsrfToken();
      } catch {
        clearCsrfToken();
      }

      await restoreSession();
    };

    initialize();
  }, [restoreSession]);

  const login = useCallback(async (credentials) => {
    const response = await authApi.login(credentials);
    const authenticatedUser = response.data?.data?.user ?? null;

    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const loginWithGoogle = useCallback(async (credential) => {
    const response = await authApi.loginWithGoogle(credential);
    const authenticatedUser = response.data?.data?.user ?? null;

    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const register = useCallback((details) => authApi.register(details), []);

  const requestRegistrationOtp = useCallback(async (details) => {
    const response = await authApi.requestRegistrationOtp(details);
    return response.data?.data ?? null;
  }, []);

  const verifyRegistrationOtp = useCallback(async ({ email, otp }) => {
    const response = await authApi.verifyRegistrationOtp({ email, otp });
    const authenticatedUser = response.data?.data?.user ?? null;

    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const updateProfile = useCallback(async (profile) => {
    const response = await authApi.updateProfile(profile);
    const updatedUser = response.data?.data?.user ?? null;

    if (updatedUser) {
      setUser(updatedUser);
    }
    return updatedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      if (!isUnauthorized(error)) {
        throw error;
      }
    }

    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      loginWithGoogle,
      register,
      requestRegistrationOtp,
      verifyRegistrationOtp,
      updateProfile,
      logout,
      restoreSession,
    }),
    [
      isLoading,
      login,
      loginWithGoogle,
      logout,
      register,
      requestRegistrationOtp,
      restoreSession,
      updateProfile,
      user,
      verifyRegistrationOtp,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
