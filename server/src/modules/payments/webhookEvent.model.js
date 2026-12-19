import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, maxlength: 255 },
    eventType: { type: String, required: true, maxlength: 100 },
    bodyHash: { type: String, required: true, select: false },
    paymentId: { type: String, default: null, maxlength: 100 },
    status: {
      type: String,
      enum: ['processed', 'ignored', 'manual_reconciliation'],
      required: true,
    },
    issue: { type: String, default: null, maxlength: 80 },
    processedAt: { type: Date, required: true },
  },
  { timestamps: true }
);

webhookEventSchema.index({ eventId: 1 }, { unique: true });

const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);

export default WebhookEvent;
