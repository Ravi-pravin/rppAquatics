export const initialWishlistState = {
  wishlist: null,
  wishlistOwnerUserId: null,
  loadingUserId: null,
  attemptedUserId: null,
  error: '',
  errorUserId: null,
};

export function wishlistStateReducer(state, action) {
  switch (action.type) {
    case 'loadStarted':
      return {
        ...state,
        loadingUserId: action.userId,
        error: '',
        errorUserId: null,
      };
    case 'loadSucceeded':
      return {
        ...state,
        wishlist: action.wishlist,
        wishlistOwnerUserId: action.userId,
        loadingUserId: state.loadingUserId === action.userId ? null : state.loadingUserId,
        attemptedUserId: action.userId,
        error: '',
        errorUserId: null,
      };
    case 'loadFailed':
      return {
        ...state,
        loadingUserId: state.loadingUserId === action.userId ? null : state.loadingUserId,
        attemptedUserId: action.userId,
        error: action.error,
        errorUserId: action.userId,
      };
    case 'mutationStarted':
      return { ...state, error: '', errorUserId: null };
    case 'mutationSucceeded':
      return {
        ...state,
        wishlist: action.wishlist,
        wishlistOwnerUserId: action.userId,
        loadingUserId: state.loadingUserId === action.userId ? null : state.loadingUserId,
        attemptedUserId: action.userId,
        error: '',
        errorUserId: null,
      };
    case 'mutationFailed':
      return { ...state, error: action.error, errorUserId: action.userId };
    case 'loadSettled':
      return {
        ...state,
        loadingUserId: state.loadingUserId === action.userId ? null : state.loadingUserId,
      };
    default:
      return state;
  }
}

export function selectVisibleWishlistState(state, { isAuthLoading, isAuthenticated, userId }) {
  const hasCurrentWishlist =
    isAuthenticated && state.wishlistOwnerUserId === userId;
  const hasAttemptedForUser = state.attemptedUserId === userId;
  const isLoading =
    isAuthLoading ||
    (isAuthenticated &&
      (state.loadingUserId === userId || (!hasCurrentWishlist && !hasAttemptedForUser)));

  return {
    wishlist: hasCurrentWishlist ? state.wishlist : null,
    itemCount: hasCurrentWishlist ? state.wishlist?.itemCount ?? 0 : 0,
    isLoading,
    error: isAuthenticated && state.errorUserId === userId ? state.error : '',
  };
}

export function isCurrentWishlistRequest(request, currentVersion, currentAuthState) {
  return Boolean(
    currentAuthState?.isAuthenticated &&
      request.version === currentVersion &&
      request.userId === currentAuthState.userId &&
      request.authStateKey === currentAuthState.authStateKey
  );
}
