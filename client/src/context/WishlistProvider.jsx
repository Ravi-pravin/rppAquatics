import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import * as wishlistApi from '../api/wishlistApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { WishlistContext } from './wishlistContext.js';
import { createWishlistMutationRunner } from './wishlistMutationRunner.js';
import {
  initialWishlistState,
  isCurrentWishlistRequest,
  selectVisibleWishlistState,
  wishlistStateReducer,
} from './wishlistState.js';

export function WishlistProvider({ children }) {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [wishlistState, dispatchWishlistState] = useReducer(
    wishlistStateReducer,
    initialWishlistState
  );
  const [mutationOperation, setMutationOperation] = useState(null);
  const requestVersion = useRef(0);
  const inFlightRead = useRef(null);
  const currentAuthState = useRef(null);
  const latestRefreshWishlist = useRef(null);
  const mutationRunner = useRef(null);
  const pendingRefreshForUser = useRef(null);
  const previousAuthState = useRef(null);
  const userId = user?.id ?? null;
  const authStateKey = `${isAuthLoading}:${isAuthenticated}:${userId ?? ''}`;
  const isMutating = Boolean(
    userId &&
      mutationOperation?.userId === userId
  );

  const refreshWishlist = useCallback(() => {
    if (!isAuthenticated || !userId) {
      return Promise.reject(new Error('Authentication is required to load the wishlist.'));
    }

    const activeMutation = mutationRunner.current?.activeMutation;
    if (activeMutation?.userId === userId) {
      pendingRefreshForUser.current = userId;
      return activeMutation.promise;
    }

    const activeRead = inFlightRead.current;
    if (activeRead?.userId === userId && activeRead.version === requestVersion.current) {
      return activeRead.promise;
    }

    const version = ++requestVersion.current;
    dispatchWishlistState({ type: 'loadStarted', userId });
    const request = { userId, authStateKey, version };

    const promise = wishlistApi
      .getWishlist()
      .then((currentWishlist) => {
        if (isCurrentWishlistRequest(request, requestVersion.current, currentAuthState.current)) {
          dispatchWishlistState({
            type: 'loadSucceeded',
            userId,
            wishlist: currentWishlist,
          });
        }
        return currentWishlist;
      })
      .catch((requestError) => {
        if (isCurrentWishlistRequest(request, requestVersion.current, currentAuthState.current)) {
          dispatchWishlistState({
            type: 'loadFailed',
            userId,
            error: getApiErrorMessage(requestError, 'Unable to load your wishlist.'),
          });
        }
        throw requestError;
      })
      .finally(() => {
        if (inFlightRead.current?.version === version) {
          inFlightRead.current = null;
        }
        if (isCurrentWishlistRequest(request, requestVersion.current, currentAuthState.current)) {
          dispatchWishlistState({ type: 'loadSettled', userId });
        }
      });

    inFlightRead.current = { userId, version, promise };
    return promise;
  }, [authStateKey, isAuthenticated, userId]);

  useLayoutEffect(() => {
    currentAuthState.current = { authStateKey, isAuthenticated, userId };
    latestRefreshWishlist.current = refreshWishlist;
    if (mutationRunner.current === null) {
      mutationRunner.current = createWishlistMutationRunner({
        getCurrentAuthState: () => currentAuthState.current,
        getCurrentVersion: () => requestVersion.current,
        onRefreshCurrentUser: () => {
          latestRefreshWishlist.current?.().catch(() => {});
        },
      });
    }
  }, [authStateKey, isAuthenticated, refreshWishlist, userId]);

  useEffect(() => {
    if (previousAuthState.current === authStateKey) return;

    previousAuthState.current = authStateKey;
    const activeRead = inFlightRead.current;
    if (!isAuthenticated || !userId) {
      requestVersion.current += 1;
      inFlightRead.current = null;
      pendingRefreshForUser.current = null;
    } else if (activeRead && activeRead.userId !== userId) {
      requestVersion.current += 1;
      inFlightRead.current = null;
    }

    if (!isAuthLoading && isAuthenticated && userId) {
      refreshWishlist().catch(() => {});
    }
  }, [authStateKey, isAuthLoading, isAuthenticated, refreshWishlist, userId]);

  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !userId) return undefined;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshWishlist().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isAuthLoading, isAuthenticated, refreshWishlist, userId]);

  const runMutation = useCallback(
    (request) => {
      if (!isAuthenticated || !userId) {
        return Promise.reject(new Error('Authentication is required to update the wishlist.'));
      }

      if (mutationRunner.current.isInFlight()) {
        return Promise.reject(new Error('A wishlist update is already in progress.'));
      }

      const version = ++requestVersion.current;
      inFlightRead.current = null;
      setMutationOperation({ userId, version, authStateKey });
      dispatchWishlistState({ type: 'mutationStarted', userId });

      return mutationRunner.current.run({
        userId,
        authStateKey,
        version,
        request,
        onSuccess: (updatedWishlist) => {
          dispatchWishlistState({
            type: 'mutationSucceeded',
            userId,
            wishlist: updatedWishlist,
          });
        },
        onError: (requestError) => {
          dispatchWishlistState({
            type: 'mutationFailed',
            userId,
            error: getApiErrorMessage(requestError, 'Unable to update your wishlist.'),
          });
        },
        onSettled: ({ wasCurrent }) => {
          setMutationOperation((currentOperation) =>
            currentOperation?.version === version ? null : currentOperation
          );
          if (wasCurrent || !currentAuthState.current.isAuthenticated) {
            dispatchWishlistState({ type: 'loadSettled', userId });
          }
          if (pendingRefreshForUser.current === userId) {
            pendingRefreshForUser.current = null;
            if (wasCurrent) {
              latestRefreshWishlist.current?.().catch(() => {});
            }
          }
        },
      });
    },
    [authStateKey, isAuthenticated, userId]
  );

  const addItem = useCallback(
    (productId) => runMutation(() => wishlistApi.addWishlistItem(productId)),
    [runMutation]
  );
  const removeItem = useCallback(
    (productId) => runMutation(() => wishlistApi.removeWishlistItem(productId)),
    [runMutation]
  );
  const clear = useCallback(() => runMutation(() => wishlistApi.clearWishlist()), [runMutation]);

  const visibleWishlistState = selectVisibleWishlistState(wishlistState, {
    isAuthLoading,
    isAuthenticated,
    userId,
  });
  const visibleWishlist = visibleWishlistState.wishlist;
  const savedProductIds = useMemo(
    () => new Set((visibleWishlist?.items || []).map((item) => item.productId)),
    [visibleWishlist]
  );
  const isSaved = useCallback(
    (productId) => savedProductIds.has(String(productId)),
    [savedProductIds]
  );

  const value = useMemo(
    () => ({
      wishlist: visibleWishlist,
      itemCount: visibleWishlistState.itemCount,
      isLoading: visibleWishlistState.isLoading,
      isMutating,
      error: visibleWishlistState.error,
      refreshWishlist,
      addItem,
      removeItem,
      clear,
      isSaved,
    }),
    [
      addItem,
      clear,
      isMutating,
      isSaved,
      refreshWishlist,
      removeItem,
      visibleWishlistState,
      visibleWishlist,
    ]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}
