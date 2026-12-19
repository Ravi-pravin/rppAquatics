import env from '../../config/env.js';
import { redactSensitiveData } from '../../utils/redact.js';

const DEFAULT_INTERVAL_MS = 60 * 1000;

export const createReservationExpiryScheduler = ({
  runBatch,
  intervalMs = DEFAULT_INTERVAL_MS,
  logger = console,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
}) => {
  let timer = null;
  let inFlight = null;
  let stopped = true;

  const run = async () => {
    if (stopped) return null;
    if (inFlight) return inFlight;

    inFlight = (async () => {
      try {
        const result = await runBatch();
        for (const failure of result.failures || []) {
          const safeMessage = redactSensitiveData(failure.message, [
            env.mongodbUri,
            env.jwtSecret,
            env.razorpayKeySecret,
            env.razorpayWebhookSecret,
          ]);
          logger.error(
            `Reservation release failed for order ${failure.orderId} (${failure.statusCode}): ${safeMessage}`
          );
        }
        if (result.released > 0) {
          logger.info(`Released ${result.released} expired inventory reservation(s).`);
        }
        return result;
      } catch (error) {
        const safeMessage = redactSensitiveData(
          error?.message || String(error),
          [
            env.mongodbUri,
            env.jwtSecret,
            env.razorpayKeySecret,
            env.razorpayWebhookSecret,
          ]
        );
        logger.error(`Reservation expiry batch failed: ${safeMessage}`);
        return null;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  };

  return {
    start() {
      if (timer) return;
      stopped = false;
      void run();
      timer = setIntervalFn(() => void run(), intervalMs);
      timer?.unref?.();
    },
    async stop() {
      stopped = true;
      if (timer) {
        clearIntervalFn(timer);
        timer = null;
      }
      if (inFlight) await inFlight;
    },
  };
};
