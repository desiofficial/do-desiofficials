# DO — DESI OFFICIALS

The DO storefront is a Cloudflare Worker with static assets, a D1 database, Google sign-in, product inventory, customer checkout, and an administrator control room.

## Repository layout

- `index.html` — storefront and customer shopping experience
- `admin.html` — administrator control room
- `worker.js` — Worker API, authentication, product and order routes
- `dai/engine.mjs` — independent, provider-free DOI language and public-knowledge engine
- `dai/core.js` — permission policy foundation for future authenticated DOI tools
- `assets/images/` — product and brand imagery
- `assets/css/` and `assets/js/` — storefront experience layers
- `migrations/` — ordered D1 schema and payment migrations (0001–0010)
- `seed-preview.sql` — visibly labelled TEST catalogue data for Preview only
- `wrangler.jsonc` — Worker configuration (production D1 and Preview binding)
- `wrangler.preview-migrations.jsonc` — isolated Preview D1 migration target
- `PREVIEW-TESTING.md` — migration, seed, deployment and environment runbook

## Branches

- `main` is the production branch.
- `do-improvements` is the development/Preview branch.
- Test Preview before promoting changes to `main`. Do not deploy production from the development branch.

## Current product direction

DO combines its independent fashion and lifestyle brand with an open seller marketplace. Sellers can create a DO seller ID, build a branded storefront using paid themes and templates, and list products with no per-listing fee. Seller storefront access costs ₹999 per month and DO charges 5% commission on paid product sales. DO is not a delivery partner; sellers remain responsible for fulfilment and customer coordination under the seller policies.

## Tooling and local checks

Node.js 20 or newer, Python 3 with its standard SQLite module, and the pinned Wrangler/Playwright dependencies are required.

```sh
npm install
npm run check
npm run test:migrations
npx wrangler deploy --dry-run
```

The migration tests use temporary in-memory SQLite databases. They cover both a completely empty Preview database and an existing production base schema: 0001 creates the base on empty DB, is a schema/data no-op on an existing base, and 0002–0010 apply cleanly in both cases, including the five-percent seller commission update and optional product back-image field.

## Preview database: required order

The Preview database is `do-desiofficials-test`. The production database is `do-desiofficials-db`. Keep `wrangler.preview-migrations.jsonc` pointed only at the test database.

After authenticating Wrangler with the correct Cloudflare account, run:

```sh
npm run migrate:preview
npm run seed:preview
```

The migration command applies 0001–0010 to Preview. The seed command has a hard-coded safety gate: it verifies the Preview config database name and refuses the production `wrangler.jsonc` path. It inserts three clearly labelled TEST products with the fallback IDs `do-001`, `do-002`, and `do-003`, plus test stock for S, M, L, XL and XXL.

**Never run `seed-preview.sql` against production. Never point `wrangler.preview-migrations.jsonc` at the production database.** The seed data is test-only and should never be promoted to production.

See `PREVIEW-TESTING.md` for the full Preview checkout/payment/admin/expiry verification sequence. For Android-friendly Preview schema updates, use Actions → Apply Preview D1 migrations → Run workflow on `do-improvements`, enter `APPLY PREVIEW MIGRATIONS`, and run only after the quality checks pass. The workflow is hard-gated to `do-desiofficials-test`; it never applies migrations to production. Production migration remains a separate, explicit operation and is not run by this workflow.

## Seller product photo storage

Seller front/back image uploads use Cloudflare R2 through the `DO_MEDIA` binding. Before testing uploads in Preview, create two R2 buckets in the same Cloudflare account: `do-product-media-test` and `do-product-media`. The Wrangler configuration maps Preview to the test bucket and production to the production bucket. Do not copy production seller images into the Preview bucket. Uploads accept JPG, PNG, WebP or AVIF up to 8 MB each. Public image URLs are served by the Worker under `/media/seller/`; sellers must have an approved shop and active ₹999 plan to upload.

Create the buckets from Cloudflare Dashboard → R2 Object Storage → Create bucket, or with `npx wrangler r2 bucket create do-product-media-test` and `npx wrangler r2 bucket create do-product-media` after selecting the correct account.

## Runtime configuration

Configure runtime values in Cloudflare, not in browser code:

- Variables: `GOOGLE_CLIENT_ID`, `PAYEE_NAME`, `UPI_PAYEE_NAME`
- Secrets: `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `UPI_ID`, `ADMIN_EMAILS` (comma-separated administrator emails)
- Optional Turnstile: `TURNSTILE_SECRET` secret plus `TURNSTILE_SITE_KEY` variable.
- Optional email delivery: `RESEND_API_KEY` secret and `RESEND_FROM_EMAIL` variable. The sender must be a domain/address verified in Resend.

Preview variables and secrets are configured separately from Production. Keep OAuth credentials, session secrets and email API keys out of Git.

### Careers and email notifications

The DO Careers form accepts applications only from people aged 18 or older, validates the submitted fields on the Worker, limits repeated submissions and sends the application to `desiofficials@gmail.com`. It does not store uploaded documents or ask for identity/financial documents. The form will remain unavailable until the email provider is configured.

The same optional email integration notifies the DO inbox when a customer cancels an unpaid order. The order cancellation itself still works if email delivery is not configured, but the email notification will not be sent. Set `RESEND_API_KEY` as a Cloudflare Worker **Secret** (never as a public variable), and set `RESEND_FROM_EMAIL` to a sender address/domain that Resend has verified. DNS records alone do not create an API key or prove that the sender is verified. Configure Preview and Production separately.

## Orders and payment methods

The storefront creates orders using server-side product prices and checks per-size inventory. DO uses the hosted Razorpay payment page `https://razorpay.me/@dodesiofficials` and the static QR at `/img/do-upi-qr.webp`. Customers pay the exact amount shown by DO, include the order / plan reference in the payment note where possible, and submit the 12-digit UTR. DO manually checks the credited transaction before approving an order or membership. The hosted link and static QR do not automatically confirm an order-specific amount or reference.

### Payment verification

Only manually verified credited transactions are approved. Do not rely on the retired Standard Checkout API flow for this hosted-link workflow.

## Manual UPI payment runbook

DO uses the Razorpay hosted payment page and static QR. Customers may complete payment with a supported UPI app, then submit the UTR for manual reconciliation. The hosted page / static QR does not automatically update an order.

### Verify a payment

1. Open **Admin → Orders** and note the expected amount, submitted 12-digit UTR, customer phone and submission time.
2. Open the Razorpay merchant dashboard / settlement transaction view and search the exact UTR in credited transactions.
3. Match the UTR, exact credited amount and credit time; confirm the payee is the DO Razorpay account.
4. Only when all details match, select **Verify**. A screenshot or customer message is not proof of credit.
5. If any value does not match, select **Reject**, enter a reason, and contact the customer before taking further payment action.

### Mismatched amounts and refunds

Never verify a partial, excess, missing or mismatched credit. Reject the submitted reference with a clear reason and contact the customer. For a paid order, use **Cancel** only after the refund has actually been handled; record the refund reference / handling note.

### 24-hour expiry

Orders awaiting payment with no submitted UTR expire after 24 hours. The hourly Worker Cron marks them cancelled and restores their reserved stock once. An order with a submitted UTR is never auto-expired; it remains for admin review. Orders created before the hardening migration are marked as legacy and are not stock-restored by this release.

## When DO gets a merchant account

Keep the storefront and order state machine. Replace the hosted payment-link handoff and manual UTR review adapter with verified order-linked provider checkout / webhook events. Keep stock reservation, expiry, audit and fulfilment rules intact. Do not enable gateway payments until merchant onboarding, webhook signature verification, refunds and reconciliation are configured and tested.

## Automated validation

GitHub Actions runs JavaScript syntax checks, Playwright storefront checks, SQLite migration scenarios, Wrangler configuration/Preview isolation checks, static-asset exclusion checks, and a Wrangler `deploy --dry-run` bundle check. A dry run does not publish the Worker.
