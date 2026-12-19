import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWishlistMutationRunner } from '../src/context/wishlistMutationRunner.js';

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('serializes a pending mutation and refreshes the current user after auth invalidation', async () => {
  const initialAuth = {
    authStateKey: 'false:true:user-a',
    isAuthenticated: true,
    userId: 'user-a',
  };
  let currentAuth = initialAuth;
  let requestVersion = 0;
  const applied = [];
  const refreshedUsers = [];
  const runner = createWishlistMutationRunner({
    getCurrentAuthState: () => currentAuth,
    getCurrentVersion: () => requestVersion,
    onRefreshCurrentUser: (authState) => refreshedUsers.push(authState.userId),
  });
  const mutation = deferred();
  const pendingRequest = runner.run({
    userId: 'user-a',
    authStateKey: initialAuth.authStateKey,
    version: ++requestVersion,
    request: () => mutation.promise,
    onSuccess: (result) => applied.push(result),
    onError: () => {},
    onSettled: () => {},
  });

  currentAuth = { authStateKey: 'false:false:', isAuthenticated: false, userId: null };
  requestVersion += 1;
  currentAuth = initialAuth;
  requestVersion += 1;

  await assert.rejects(
    runner.run({
      userId: 'user-a',
      authStateKey: currentAuth.authStateKey,
      version: ++requestVersion,
      request: async () => 'second mutation',
      onSuccess: () => {},
      onError: () => {},
      onSettled: () => {},
    }),
    /already in progress/
  );

  mutation.resolve('old wishlist response');
  await pendingRequest;

  assert.deepEqual(applied, []);
  assert.deepEqual(refreshedUsers, ['user-a']);
  assert.equal(runner.isInFlight(), false);
});

test('cleans up after a synchronous request failure so a later mutation can run', async () => {
  const authState = {
    authStateKey: 'false:true:user-a',
    isAuthenticated: true,
    userId: 'user-a',
  };
  let requestVersion = 0;
  let capturedError = null;
  let settledCurrent = null;
  const runner = createWishlistMutationRunner({
    getCurrentAuthState: () => authState,
    getCurrentVersion: () => requestVersion,
    onRefreshCurrentUser: () => {},
  });

  await assert.rejects(
    runner.run({
      userId: 'user-a',
      authStateKey: authState.authStateKey,
      version: ++requestVersion,
      request: () => {
        throw new Error('request failed');
      },
      onSuccess: () => {},
      onError: (error) => {
        capturedError = error;
      },
      onSettled: ({ wasCurrent }) => {
        settledCurrent = wasCurrent;
      },
    }),
    /request failed/
  );

  assert.equal(capturedError.message, 'request failed');
  assert.equal(settledCurrent, true);
  assert.equal(runner.isInFlight(), false);
  await runner.run({
    userId: 'user-a',
    authStateKey: authState.authStateKey,
    version: ++requestVersion,
    request: async () => 'updated wishlist',
    onSuccess: () => {},
    onError: () => {},
    onSettled: () => {},
  });
  assert.equal(runner.isInFlight(), false);
});
