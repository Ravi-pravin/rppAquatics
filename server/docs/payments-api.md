# Razorpay Test Mode API

The payment integration is restricted to Razorpay Test Mode. The server derives
the amount and INR currency from the stored order snapshot; no client-supplied
amount, cart total, or redirect result can mark an order paid.

## Local configuration

Copy the placeholders from `.env.example` into the backend's local environment
configuration and set:

- `RAZORPAY_KEY_ID`: a Razorpay **Test Mode** key ID beginning with `rzp_test_`.
- `RAZORPAY_KEY_SECRET`: its Test Mode secret.
- `RAZORPAY_WEBHOOK_SECRET`: the webhook signing secret configured in Razorpay.

Never put either secret in the client environment, source control, or browser
code. The server rejects a key ID that is not prefixed `rzp_test_`. No live
credentials have been used or configured by this implementation.

In the Razorpay dashboard's Test Mode, configure a webhook to the publicly
reachable HTTPS URL ending in `/api/v1/payments/webhook`, and subscribe to
`payment.authorized`, `payment.captured`, `payment.failed`, `refund.created`,
`refund.processed`, and `refund.failed`. A local-only server cannot receive
provider webhooks directly; use only an approved HTTPS development tunnel if
you need to test real webhook delivery. Automated tests mock provider calls
and do not require a tunnel or credentials.

## Customer endpoints

All endpoints require authentication and use the existing CSRF protection.
Order ownership is enforced on both endpoints.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/payments/orders/:id` | Create or reuse a provider payment order. Body: `{ "idempotencyKey": "..." }`. |
| `POST` | `/api/v1/payments/orders/:id/verify` | Verify a signed Razorpay Checkout response against the provider and internal order. |
| `POST` | `/api/v1/payments/webhook` | Receive signed Razorpay payment and refund events; authenticated by the webhook signature, not customer cookies. |

## Admin refund lifecycle

Only authenticated admins with a valid CSRF token may request a refund:

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/admin/orders/:id/refunds` | Request a full or partial refund against the order's single verified captured payment. |

The strict request body is `{ "amountMinor": 1000, "idempotencyKey": "...", "reason": "..." }`.
Amounts are positive safe integer paise. The server verifies the order/payment
association and fetches the provider payment before accepting a request. In a
transaction it reserves the amount against the captured balance, preventing
concurrent requests from refunding more than was captured. A previously used
key with a different amount or reason is rejected. Refund records retain the
requesting admin, amount, reason, provider state, and timestamps.

The refund is submitted through the backend Razorpay API. A successful API
submission remains pending; it does not mark the order refunded. Signed
`refund.created`, `refund.processed`, and `refund.failed` webhook events update
the refund record. Only a verified processed event updates the order to
`partially_refunded` or `refunded`; failed provider requests/events release the
reserved amount. Duplicate events do not apply the amount twice. Older
non-terminal events cannot reverse a processed refund. Contradictory terminal
events are recorded for manual reconciliation and block further refunds.

If a provider request times out or returns an uncorrelated response, its amount
remains reserved and the record is flagged for reconciliation rather than being
submitted again automatically. An admin must reconcile that attempt with the
Razorpay Test Mode dashboard before taking further action. Refund credentials
remain server-side; there are no admin controls for directly changing payment
status.

The server validates the provider order amount and currency against the immutable
internal order total. Checkout verification validates the HMAC signature and
fetches the payment from Razorpay; authorized payments are captured server-side
before the order is committed. A verified capture atomically updates the order,
commits the inventory reservation, records the payment attempt, and removes only
the purchased quantities from the cart.

Payment attempts are idempotent and tied to one customer and one order. Webhook
event IDs are unique; the raw body is signature-checked before parsing, and
duplicate event IDs are not reprocessed. A captured event can safely follow a
failed or authorized event. Mismatched amounts, currency, provider order IDs,
order ownership, duplicate captures, or captures after reservation expiry are
not treated as successful customer payments; they are recorded for manual
reconciliation. The admin order detail page flags attempts requiring review.
There is deliberately no admin control to mark payment successful or directly
change its refund status.

If payment fails, the cart is retained and a new attempt can be started while
the inventory reservation is still valid. Reservations expire after 15 minutes.
If a capture arrives after expiration, the order is not marked paid and an
operator must reconcile the provider transaction; no automatic refund is
attempted.

Shipping and tax remain zero until explicitly configured. The amount is
transmitted in integer paise. Do not change the currency or add client-side
price calculation as a payment source.
