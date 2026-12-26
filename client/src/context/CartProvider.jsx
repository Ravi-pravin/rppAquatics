import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as cartApi from '../api/cartApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { CartContext } from './cartContext.js';

export function CartProvider({ children }) {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [cart, setCart] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mutatingOperation, setMutatingOperation] = useState(null);
  const [error, setError] = useState('');
  const [loadedForUserId, setLoadedForUserId] = useState(null);
  const requestVersion = useRef(0);
  const inFlightRead = useRef(null);
  const inFlightMutation = useRef(null);
  const pendingRefreshForUser = useRef(null);
  const previousAuthState = useRef(null);
  const userId = user?.id ?? null;
  const isCustomer = isAuthenticated && user?.role === 'customer';
  const authStateKey = `${isAuthLoading}:${isCustomer}:${userId ?? ''}`;
  const isMutating = Boolean(
    isCustomer &&
      userId &&
      mutatingOperation?.userId === userId &&
      mutatingOperation.authStateKey === authStateKey
  );

  const refreshCart = useCallback(() => {
    if (!isCustomer || !userId) {
      return Promise.reject(new Error('Customer authentication is required to load the cart.'));
    }

    const activeMutation = inFlightMutation.current;
    if (
      activeMutation?.userId === userId &&
      activeMutation.version === requestVersion.current
    ) {
      pendingRefreshForUser.current = userId;
      return activeMutation.promise;
    }

    const activeRead = inFlightRead.current;
    if (activeRead?.userId === userId && activeRead.version === requestVersion.current) {
      return activeRead.promise;
    }

    const version = ++requestVersion.current;
    setIsLoading(true);
    setError('');

    const promise = cartApi
      .getCart()
      .then((currentCart) => {
        if (version === requestVersion.current) {
          setCart(currentCart);
          setLoadedForUserId(userId);
        }
        return currentCart;
      })
      .catch((requestError) => {
        if (version === requestVersion.current) {
          setError(getApiErrorMessage(requestError, 'Unable to load your cart.'));
          setLoadedForUserId(userId);
        }
        throw requestError;
      })
      .finally(() => {
        if (inFlightRead.current?.version === version) {
          inFlightRead.current = null;
        }
        if (version === requestVersion.current) {
          setIsLoading(false);
        }
      });

    inFlightRead.current = { userId, version, promise };
    return promise;
  }, [isCustomer, userId]);

  useEffect(() => {
    if (previousAuthState.current === authStateKey) {
      return;
    }

    previousAuthState.current = authStateKey;
    const activeRead = inFlightRead.current;
    if (!isCustomer || !userId) {
      requestVersion.current += 1;
      inFlightRead.current = null;
      pendingRefreshForUser.current = null;
    } else if (activeRead && activeRead.userId !== userId) {
      requestVersion.current += 1;
      inFlightRead.current = null;
    }

    if (!isAuthLoading && isCustomer && userId) {
      refreshCart().catch(() => {});
    }
  }, [authStateKey, isAuthLoading, isCustomer, refreshCart, userId]);

  useEffect(() => {
    if (isAuthLoading || !isCustomer || !userId) {
      return undefined;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshCart().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isAuthLoading, isCustomer, refreshCart, userId]);

  const runMutation = useCallback(
    (request) => {
      if (!isCustomer || !userId) {
        return Promise.reject(new Error('Customer authentication is required to update the cart.'));
      }

      if (
        inFlightMutation.current?.userId === userId &&
        inFlightMutation.current.version === requestVersion.current
      ) {
        return Promise.reject(new Error('A cart update is already in progress.'));
      }

      const version = ++requestVersion.current;
      inFlightRead.current = null;
      setMutatingOperation({ userId, version, authStateKey });
      setError('');

      const promise = (async () => {
        try {
          const updatedCart = await request();
          if (version === requestVersion.current) {
            setCart(updatedCart);
            setLoadedForUserId(userId);
          }
          return updatedCart;
        } catch (requestError) {
          if (version === requestVersion.current) {
            setError(getApiErrorMessage(requestError, 'Unable to update your cart.'));
          }
          throw requestError;
        } finally {
          if (inFlightMutation.current?.promise === promise) {
            inFlightMutation.current = null;
            if (version === requestVersion.current) {
              setIsLoading(false);
            }
            if (pendingRefreshForUser.current === userId) {
              pendingRefreshForUser.current = null;
              if (version === requestVersion.current) {
                refreshCart().catch(() => {});
              }
            }
          }
          setMutatingOperation((currentOperation) =>
            currentOperation?.version === version ? null : currentOperation
          );
        }
      })();

      inFlightMutation.current = { userId, version, promise };
      return promise;
    },
    [authStateKey, isCustomer, refreshCart, userId]
  );

  const addItem = useCallback(
    (productId, quantity = 1, packOption = 'single') =>
      runMutation(() => cartApi.addCartItem({ productId, quantity, packOption })),
    [runMutation]
  );
  const updateItem = useCallback(
    (productId, quantity, packOption) =>
      runMutation(() => cartApi.updateCartItem(productId, quantity, packOption)),
    [runMutation]
  );
  const removeItem = useCallback(
    (productId) => runMutation(() => cartApi.removeCartItem(productId)),
    [runMutation]
  );
  const clear = useCallback(() => runMutation(() => cartApi.clearCart()), [runMutation]);

  const hasLoadedCurrentUser = isCustomer && loadedForUserId === userId;
  const visibleCart = hasLoadedCurrentUser ? cart : null;
  const visibleError = hasLoadedCurrentUser ? error : '';
  const visibleLoading =
    isAuthLoading || (isCustomer && (isLoading || !hasLoadedCurrentUser));

  const value = useMemo(
    () => ({
      cart: visibleCart,
      itemCount: visibleCart?.itemCount ?? 0,
      isLoading: visibleLoading,
      isMutating,
      error: visibleError,
      refreshCart,
      addItem,
      updateItem,
      removeItem,
      clear,
    }),
    [
      addItem,
      clear,
      isMutating,
      refreshCart,
      removeItem,
      updateItem,
      visibleCart,
      visibleError,
      visibleLoading,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
