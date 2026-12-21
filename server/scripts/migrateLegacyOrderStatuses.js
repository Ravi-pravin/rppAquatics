/**
 * Optional migration helper to backfill the new `status` (and `statusHistory`)
 * field onto legacy orders created under the old payment/fulfillment schema.
 *
 * Safe by default: runs in DRY-RUN mode unless `--apply` is explicitly passed.
 * Never deletes orders or removes legacy fields.
 *
 * Usage:
 *   node scripts/migrateLegacyOrderStatuses.js           # dry run (read-only)
 *   node scripts/migrateLegacyOrderStatuses.js --apply   # backfill missing `status`
 */
import env from '../src/config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../src/config/db.js';
import Order, {
  resolveOrderHistory,
  resolveOrderStatus,
} from '../src/modules/orders/order.model.js';
import { redactSensitiveData } from '../src/utils/redact.js';

const apply = process.argv.includes('--apply');

const run = async () => {
  await connectToDatabase();

  const legacyOrders = await Order.collection
    .find({ status: { $exists: false } })
    .toArray();

  console.log(
    `Found ${legacyOrders.length} legacy order(s) without a status field (${apply ? 'APPLY' : 'DRY-RUN'}).`
  );

  let updated = 0;

  for (const rawOrder of legacyOrders) {
    const mappedStatus = resolveOrderStatus(rawOrder);
    const mappedHistory = resolveOrderHistory(rawOrder);
    console.log(
      `  ${rawOrder.orderNumber || rawOrder._id}: fulfillment=${rawOrder.fulfillmentStatus ?? 'none'}, payment=${rawOrder.paymentStatus ?? 'none'} -> status=${mappedStatus}`
    );

    if (apply) {
      const updateDoc = { status: mappedStatus };
      if (!Array.isArray(rawOrder.statusHistory) && mappedHistory.length > 0) {
        updateDoc.statusHistory = mappedHistory;
      }

      const result = await Order.collection.updateOne(
        { _id: rawOrder._id, status: { $exists: false } },
        { $set: updateDoc }
      );
      if (result.modifiedCount === 1) updated += 1;
    }
  }

  console.log(
    apply
      ? `Migration complete. Updated ${updated} order(s).`
      : 'Dry run complete. No database changes were made. Pass --apply to write.'
  );
};

try {
  await run();
} catch (error) {
  console.error(
    `Legacy order migration failed: ${redactSensitiveData(error?.message || String(error), [
      env.mongodbUri,
      env.jwtSecret,
    ])}`
  );
  process.exitCode = 1;
} finally {
  await disconnectFromDatabase().catch(() => {});
}
