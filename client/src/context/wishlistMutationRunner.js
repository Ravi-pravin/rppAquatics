export function createWishlistMutationRunner({
  getCurrentAuthState,
  getCurrentVersion,
  onRefreshCurrentUser,
}) {
  let activeMutation = null;

  const isCurrent = (mutation) => {
    const authState = getCurrentAuthState();
    return (
      mutation.version === getCurrentVersion() &&
      authState.isAuthenticated &&
      authState.userId === mutation.userId &&
      authState.authStateKey === mutation.authStateKey
    );
  };

  return {
    get activeMutation() {
      return activeMutation;
    },
    isInFlight() {
      return activeMutation !== null;
    },
    run({ userId, authStateKey, version, request, onSuccess, onError, onSettled }) {
      if (activeMutation) {
        return Promise.reject(new Error('A wishlist update is already in progress.'));
      }

      const mutation = { userId, authStateKey, version, promise: null };
      const promise = (async () => {
        try {
          const result = await Promise.resolve().then(request);
          if (isCurrent(mutation)) {
            onSuccess(result);
          }
          return result;
        } catch (error) {
          if (isCurrent(mutation)) {
            onError(error);
          }
          throw error;
        } finally {
          const wasCurrent = isCurrent(mutation);
          if (activeMutation === mutation) {
            activeMutation = null;
          }
          onSettled({ wasCurrent });
          if (!wasCurrent) {
            const currentAuthState = getCurrentAuthState();
            if (currentAuthState.isAuthenticated && currentAuthState.userId) {
              onRefreshCurrentUser(currentAuthState);
            }
          }
        }
      })();
      mutation.promise = promise;
      activeMutation = mutation;
      return promise;
    },
  };
}
