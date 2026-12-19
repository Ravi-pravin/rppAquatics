import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  initialWishlistState,
  isCurrentWishlistRequest,
  selectVisibleWishlistState,
  wishlistStateReducer,
} from '../src/context/wishlistState.js';

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function authenticate(userId) {
  return {
    authStateKey: `false:true:${userId}`,
    isAuthenticated: true,
    userId,
  };
}

function visible(state, authState) {
  return selectVisibleWishlistState(state, {
    isAuthLoading: false,
    ...authState,
  });
}

test("a failed user B refresh does not expose user A's wishlist", () => {
  let state = wishlistStateReducer(initialWishlistState, {
    type: 'loadSucceeded',
    userId: 'user-a',
    wishlist: { items: [{ productId: 'a-product' }], itemCount: 1 },
  });
  state = wishlistStateReducer(state, { type: 'loadStarted', userId: 'user-b' });
  state = wishlistStateReducer(state, {
    type: 'loadFailed',
    userId: 'user-b',
    error: 'Unable to load your wishlist.',
  });

  assert.equal(visible(state, authenticate('user-b')).wishlist, null);
  assert.equal(visible(state, authenticate('user-b')).itemCount, 0);
  assert.equal(visible(state, authenticate('user-b')).error, 'Unable to load your wishlist.');
  assert.equal(state.wishlistOwnerUserId, 'user-a');
});

test('a stale B response cannot replace A state after a rapid A-to-B-to-A switch', async () => {
  let state = wishlistStateReducer(initialWishlistState, {
    type: 'loadSucceeded',
    userId: 'user-a',
    wishlist: { items: [{ productId: 'a-product' }], itemCount: 1 },
  });
  const pending = deferred();
  const request = {
    userId: 'user-b',
    authStateKey: authenticate('user-b').authStateKey,
    version: 2,
  };
  let currentVersion = request.version;
  let currentAuthState = authenticate('user-b');
  const response = pending.promise.then((wishlist) => {
    if (isCurrentWishlistRequest(request, currentVersion, currentAuthState)) {
      state = wishlistStateReducer(state, {
        type: 'loadSucceeded',
        userId: request.userId,
        wishlist,
      });
    }
  });

  state = wishlistStateReducer(state, { type: 'loadStarted', userId: 'user-b' });
  currentAuthState = authenticate('user-a');
  currentVersion += 1;
  pending.resolve({ items: [{ productId: 'b-product' }], itemCount: 1 });
  await response;

  assert.deepEqual(visible(state, authenticate('user-a')).wishlist, {
    items: [{ productId: 'a-product' }],
    itemCount: 1,
  });
  assert.equal(visible(state, authenticate('user-b')).wishlist, null);
});

test('a pending read cannot repopulate wishlist data after logout', async () => {
  let state = wishlistStateReducer(initialWishlistState, {
    type: 'loadSucceeded',
    userId: 'user-a',
    wishlist: { items: [{ productId: 'old-product' }], itemCount: 1 },
  });
  state = wishlistStateReducer(state, { type: 'loadStarted', userId: 'user-a' });
  const pending = deferred();
  const request = {
    userId: 'user-a',
    authStateKey: authenticate('user-a').authStateKey,
    version: 3,
  };
  let currentVersion = request.version;
  let currentAuthState = authenticate('user-a');
  const response = pending.promise.then((wishlist) => {
    if (isCurrentWishlistRequest(request, currentVersion, currentAuthState)) {
      state = wishlistStateReducer(state, {
        type: 'loadSucceeded',
        userId: request.userId,
        wishlist,
      });
    }
  });

  currentAuthState = { authStateKey: 'false:false:', isAuthenticated: false, userId: null };
  currentVersion += 1;
  pending.resolve({ items: [{ productId: 'late-product' }], itemCount: 1 });
  await response;

  assert.equal(
    selectVisibleWishlistState(state, {
      isAuthLoading: false,
      isAuthenticated: false,
      userId: null,
    }).wishlist,
    null
  );
  assert.equal(state.wishlist.items[0].productId, 'old-product');
});
