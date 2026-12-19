import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.PORT = '5103';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_scheduler_test';
process.env.JWT_SECRET = 'scheduler-test-only-jwt-secret-value-1234567890';

let createReservationExpiryScheduler;

before(async () => {
  ({ createReservationExpiryScheduler } = await import(
    '../src/modules/orders/reservationExpiryScheduler.js'
  ));
});

describe('reservation expiry scheduler', () => {
  it('prevents overlapping batches and waits for active work during shutdown', async () => {
    let callback;
    let resolveBatch;
    let runCount = 0;
    let cleared = false;
    const pendingBatch = new Promise((resolve) => {
      resolveBatch = resolve;
    });
    const scheduler = createReservationExpiryScheduler({
      runBatch: () => {
        runCount += 1;
        return pendingBatch;
      },
      setIntervalFn: (nextCallback) => {
        callback = nextCallback;
        return { unref() {} };
      },
      clearIntervalFn: () => { cleared = true; },
      logger: { info() {}, error() {} },
    });

    scheduler.start();
    const activeRun = callback();
    const overlappingRun = callback();
    assert.equal(runCount, 1);

    let stopped = false;
    const stopping = scheduler.stop().then(() => { stopped = true; });
    await Promise.resolve();
    assert.equal(cleared, true);
    assert.equal(stopped, false);

    resolveBatch({ checked: 1, released: 1, failures: [] });
    await Promise.all([activeRun, overlappingRun, stopping]);
    assert.equal(stopped, true);
  });

  it('logs a failed batch and permits a later retry', async () => {
    let callback;
    let runCount = 0;
    const errors = [];
    const scheduler = createReservationExpiryScheduler({
      runBatch: async () => {
        runCount += 1;
        if (runCount === 1) throw new Error('temporary database interruption');
        return { checked: 0, released: 0, failures: [] };
      },
      setIntervalFn: (nextCallback) => {
        callback = nextCallback;
        return { unref() {} };
      },
      clearIntervalFn() {},
      logger: { info() {}, error: (message) => errors.push(message) },
    });

    scheduler.start();
    await callback();
    await callback();
    await scheduler.stop();

    assert.equal(runCount, 2);
    assert.match(errors[0], /temporary database interruption/);
  });
});
