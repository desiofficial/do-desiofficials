# DO — DESI OFFICIALS

The DO storefront is a Cloudflare Worker with static assets, a D1 database, Google sign-in, product inventory, customer checkout, and an administrator control room.

## Repository layout

- `index.html` — storefront and customer shopping experience
- `admin.html` — administrator control room
- `worker.js` — Worker API, authentication, product and order routes
- `assets/images/` — product and brand imagery
- `assets/css/` and `assets/js/` — storefront experience layers
- `migrations/` — ordered D1 schema and payment migrations (0001–0005)
- `seed-preview.sql` — visibly labelled TEST catalogue data for Preview only
- `wrangler.jsonc` — Worker configuration (production D1 and Preview binding)
- `wrangler.preview-migrations.jsonc` — isolated Preview D1 migration target
- `PREVIEW-TESTING.md` — migration, seed, deployment and environment runbook

## Branches

- `main` is the production branch.
- `do-improvements` is the development/Preview branch.
- Test Preview before promoting changes to `main`. Do not deploy production from the development branch.

## Tooling and local checks

Node.js 20 or newer, Python 3 with its standard SQLite module, and the pinned Wrangler/Playwright dependencies are required.

```sh
npm install
npm run check
npm run test:migrations
npx wrangler deploy --dry-run
```

The migration tests use temporary in-memory SQLite databases. They cover both a completely empty Preview database and an existing production base schema: 0001 creates the base on empty DB, is a schema/data no-op on an existing base, and 0002–0005 apply cleanly in both cases.

## Preview database: required order

The Preview database is `do-desiofficials-test`. The production database is `do-desiofficials-db`. Keep `wrangler.preview-migrations.jsonc` pointed only at the test database.

After authenticating Wrangler with the correct Cloudflare account, run:

```sh
npm run migrate:preview
npm run seed:preview
```

The migration command applies 0001–0005 to Preview. The seed command has a hard-coded safety gate: it verifies the Preview config database name and refuses the production `wrangler.jsonc` path. It inserts three clearly labelled TEST products with the fallback IDs `do-001`, `do-002`, and `do-003`, plus test stock for S, M, L, XL and XXL.

**Never run `seed-preview.sql` against production. Never point `wrangler.preview-migrations.jsonc` at the production database.** The seed data is test-only and should never be promoted to production.

See `PREVIEW-TESTING.md` for the full Preview checkout/payment/admin/expiry verification sequence and the separate production migration command. Production migration is a later, explicit operation after Preview has passed; it is not run by these scripts.

## Runtime configuration

Configure runtime values in Cloudflare, not in browser code:

- Variables: `GOOGLE_CLIENT_ID`, `PAYEE_NAME`, `UPI_PAYEE_NAME`, `RAZORPAY_KEY_ID`, `RAZORPAY_MODE`
- Secrets: `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `UPI_ID` (manual UPI fallback only), `ADMIN_EMAILS` (comma-separated administrator emails), `RAZORPAY_KEY_SECRET`
- Optional Turnstile: `TURNSTILE_SECRET` secret plus `TURNSTILE_SITE_KEY` variable.

Set the Razorpay variables separately for Preview and Production in **Cloudflare Dashboard → Workers & Pages → do-desiofficials → Settings → Variables and Secrets**:
- Preview: `RAZORPAY_MODE=test`, a matching test `RAZORPAY_KEY_ID`, and its matching `RAZORPAY_KEY_SECRET` as an encrypted Secret.
- Production: `RAZORPAY_MODE=live`, a matching live `RAZORPAY_KEY_ID`, and its matching `RAZORPAY_KEY_SECRET` as an encrypted Secret.
- The Worker fails closed if the mode and public key prefix do not match. The browser receives only the public Key ID; the secret is used only by `worker.js`.
- Configure `UPI_ID` as an encrypted Secret only if you want the personal UPI account available as a clearly labelled manual fallback. The VPA is not hardcoded in source.

Preview variables and secrets are configured separately from Production. Keep OAuth credentials, session secrets, UPI identifiers and payment secrets out of Git. Rotate any Razorpay secret previously shared in chat before setting these values.

## Orders and payment review

The storefront creates orders using server-side product prices and checks per-size inventory. UPI handoff and customer-entered references do not confirm a payment. An authorised administrator must verify payment against the merchant's actual payment records before approving an order. Do not treat screenshots or redirects as payment confirmation.

## Manual UPI payment runbook

DO currently uses direct UPI intent + QR and manual UTR review. There is no payment gateway or automatic bank confirmation.

### Verify a payment

1. Open **Admin → Orders** and note the expected amount, submitted 12-digit UTR, customer phone and submission time.
2. Open the merchant bank / UPI app and search the exact UTR in credited transactions.
3. Match the UTR, exact credited amount and credit time; confirm the payee account is the DO account.
4. Only when all details match, select **Verify**. A screenshot or customer message is not proof of credit.
5. If any value does not match, select **Reject**, enter a reason, and contact the customer before taking further payment action.

### Mismatched amounts and refunds

Never verify a partial, excess, missing or mismatched credit. Reject the submitted reference with a clear reason and contact the customer. For a paid order, use **Cancel** only after the refund has actually been handled; record the refund reference / handling note.

### 24-hour expiry

Orders awaiting payment with no submitted UTR expire after 24 hours. The hourly Worker Cron marks them cancelled and restores their reserved stock once. An order with a submitted UTR is never auto-expired; it remains for admin review. Orders created before the hardening migration are marked as legacy and are not stock-restored by this release.

## When DO gets a merchant account

Keep the storefront and order state machine. Replace the UPI handoff and manual UTR review adapters with verified provider checkout/webhook events. Keep stock reservation, expiry, audit and fulfilment rules intact. Do not enable gateway payments until merchant onboarding, webhook signature verification, refunds and reconciliation are configured and tested.

## Automated validation

GitHub Actions runs JavaScript syntax checks, Playwright storefront checks, SQLite migration scenarios, Wrangler configuration/Preview isolation checks, static-asset exclusion checks, and a Wrangler `deploy --dry-run` bundle check. A dry run does not publish the Worker.


## Razorpay storefront checkout

Razorpay Standard Checkout is the primary payment method for store orders. It supports the payment methods enabled for the merchant account, including UPI (intent and QR), cards and netbanking. The frontend creates a Razorpay order only by sending the DO order ID; the Worker reads the saved order total from D1, validates it as whole rupees, converts it to paise, and creates an INR provider order. The browser receives only the public Key ID, provider order ID, amount in paise and checkout display fields.

After checkout, the Worker verifies the HMAC SHA-256 signature over `razorpay_order_id|razorpay_payment_id`, fetches the payment directly from Razorpay, checks the linked provider order, exact paise amount, INR currency and captured status, and only then marks the D1 order paid/processing. A browser callback or redirect alone never confirms payment.

The Razorpay.me profile link is a no-backend alternative and requires manual confirmation against the receipt/payment ID. The personal UPI QR and UPI intent are displayed only inside a clearly labelled manual fallback; customers submit a 12-digit UTR and the DO team checks the actual bank credit. They are not the primary payment path. Membership and seller-plan subscriptions still use their separate manual UPI approval flows and are not yet connected to Standard Checkout.

The Worker endpoints are `POST /api/order/razorpay/create` and `POST /api/order/razorpay/verify`. Apply `migrations/0009_razorpay_checkout.sql` to Preview D1, test it fully, and only then apply it to Production D1. Never commit a Razorpay secret, UPI ID, `.env`, or `.dev.vars` file.
