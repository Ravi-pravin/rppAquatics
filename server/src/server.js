import app from './app.js';
import env from './config/env.js';
import { connectToDatabase, disconnectFromDatabase } from './config/db.js';
import { redactSensitiveData } from './utils/redact.js';
import { releaseExpiredReservationsBatch } from './modules/orders/order.service.js';
import { createReservationExpiryScheduler } from './modules/orders/reservationExpiryScheduler.js';

const SHUTDOWN_TIMEOUT_MS = 10000;
const FORCE_EXIT_DELAY_MS = 1000;

let server;
let isShuttingDown = false;
const reservationExpiryScheduler = createReservationExpiryScheduler({
  runBatch: releaseExpiredReservationsBatch,
});

const safeErrorMessage = (error) =>
  redactSensitiveData(error?.message || String(error), [
    env.mongodbUri,
    env.jwtSecret,
    env.razorpayKeySecret,
    env.razorpayWebhookSecret,
  ]);

const closeHttpServer = () =>
  new Promise((resolve, reject) => {
    if (!server || !server.listening) {
      resolve();
      return;
    }

    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });

    server.closeIdleConnections?.();
  });

const shutdown = async (reason, exitCode = 0) => {
  if (isShuttingDown) {
    console.log(`Shutdown already in progress. Ignoring additional ${reason} event.`);
    return;
  }

  isShuttingDown = true;
  console.log(`${reason} received. Starting graceful shutdown...`);

  const timeout = setTimeout(() => {
    console.error('Graceful shutdown timed out. Forcing process exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  try {
    await reservationExpiryScheduler.stop();
    await closeHttpServer();
    console.log('HTTP server closed.');
    await disconnectFromDatabase();
    clearTimeout(timeout);
    console.log('Graceful shutdown complete.');

    process.exitCode = exitCode;

    const forceExitTimer = setTimeout(() => {
      console.error('Process did not exit naturally. Forcing process exit.');
      process.exit(exitCode);
    }, FORCE_EXIT_DELAY_MS);

    forceExitTimer.unref();
  } catch (error) {
    console.error(`Error during graceful shutdown: ${safeErrorMessage(error)}`);
    clearTimeout(timeout);
    process.exit(1);
  }
};

const startServer = async () => {
  try {
    await connectToDatabase();
    reservationExpiryScheduler.start();

    server = app.listen(env.port, () => {
      console.log(`RPP Aquatics API listening on port ${env.port} (${env.nodeEnv})`);
    });

    server.on('error', (error) => {
      console.error(`HTTP server error: ${safeErrorMessage(error)}`);
      void shutdown('HTTP server error', 1);
    });
  } catch (error) {
    console.error(`Failed to start RPP Aquatics API: ${safeErrorMessage(error)}`);
    process.exit(1);
  }
};

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  console.error(`Unhandled promise rejection: ${safeErrorMessage(reason)}`);
  void shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (error) => {
  console.error(
    `Uncaught exception: ${redactSensitiveData(error?.stack || error?.message || String(error), [
      env.mongodbUri,
      env.jwtSecret,
      env.razorpayKeySecret,
      env.razorpayWebhookSecret,
    ])}`
  );
  void shutdown('uncaughtException', 1);
});

void startServer();
