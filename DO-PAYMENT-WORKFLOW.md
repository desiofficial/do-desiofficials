# DO Payment & Order Workflow — staged implementation

## Current state

This branch currently uses manual UPI/UTR review for paid memberships and seller plans. Store checkout also accepts UTR submission and admin review. The seller plan page links to a generic Razorpay payment page, so the amount is not locked by DO. Do not treat a browser redirect or a customer-provided UTR as proof of payment.

## Phase 1 foundation added in migration 0006

- `do_payment_transactions`: server-owned expected amount in paise, actual received amount, Razorpay identifiers, customer reference, checkout URL and payment state.
- `do_payment_webhook_events`: unique provider event ID for webhook idempotency and an auditable processing result.
- `store_order_status_history`: append-only order status timeline with actor and source.

This migration is additive. It does not alter existing tables, activate memberships, mark orders paid, or change the current checkout experience.

## Payment rules for the Worker integration

1. The Worker loads the price from server-side plan/product records. Never accept an amount supplied by the browser.
2. Create a Razorpay Payment Link or Order for the exact amount in paise with partial payment disabled.
3. Persist the DO transaction and provider reference before returning the hosted checkout URL.
4. Verify Razorpay webhook signatures using the raw request body and the private `RAZORPAY_WEBHOOK_SECRET`.
5. Deduplicate every event by provider event ID. Repeated webhook deliveries must be harmless.
6. Match provider reference, INR currency, payment status and actual captured amount against the stored expected amount.
7. Exact amount: mark paid and activate the relevant service once.
8. Underpayment: mark underpaid/review; never activate. Show remaining amount only if Razorpay supports a safe additional collection path.
9. Overpayment: mark review; never silently activate or silently retain the excess. Admin handles adjustment/refund.
10. Failed, expired, or merely authorized payments never activate a plan or release an order to fulfilment.
11. Store raw provider payload only if necessary; prefer a digest and minimal identifiers. Never log API secrets or card/bank data.

## Required Cloudflare Worker secrets

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

Set them as Worker secrets, not in GitHub, Wrangler vars, HTML, or JavaScript. Use Razorpay Test Mode credentials and webhook secret first. Production keys must be added separately after end-to-end testing.

## Order lifecycle

Payment status and fulfilment status are separate. A verified payment changes the order to `processing` and appends a status-history row. Seller/admin actions append `packed`, `shipped`, `out_for_delivery`, `delivered`, `cancelled`, or return/refund events. Courier API integration is a later phase; until then, tracking number and carrier are entered by the seller/admin.

## Not enabled by this foundation

The current checkout UI and UTR endpoints are deliberately not switched off by this schema-only stage. Do not claim automatic confirmation is live until the Worker webhook, fixed-price checkout, UI, migration, and test-mode end-to-end tests are complete. Do not merge to `main` or deploy this migration to the production D1 database as part of this stage.
