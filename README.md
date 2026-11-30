# DO — DESI OFFICIALS

The DO storefront is a Cloudflare Worker with static assets, a D1 database, Google sign-in, product inventory, customer checkout, and an administrator control room.

## Repository layout

- `index.html` — storefront and customer shopping experience
- `admin.html` — administrator control room
- `worker.js` — Worker API, authentication, product and order routes
- `assets/images/` — product and brand imagery
- `assets/css/` and `assets/js/` — storefront experience layers
- `migrations/` — D1 order and inventory migrations
- `wrangler.jsonc` — production and Preview Worker configuration
- `wrangler.preview-migrations.jsonc` — isolated Preview D1 migration target
- `PREVIEW-TESTING.md` — deployment, migration and environment setup

## Branches

- `main` is the production branch.
- `do-improvements` is the development/Preview branch.
- Test the Preview before promoting changes to `main`. Do not run the production deploy command from the development branch.

## Tooling

Node.js 20 or newer is required. Wrangler is pinned in `package.json`.

```sh
npm install
npm run check
```

To bundle the Worker without publishing it:

```sh
npx wrangler deploy --dry-run
```

## Preview database

The Preview Worker is bound to a separate D1 database. After authenticating Wrangler with the Cloudflare account, apply pending Preview migrations with:

```sh
npm run migrate:preview
```

This command uses `wrangler.preview-migrations.jsonc` and must remain pointed at the test database. Never change it to the production database ID. See `PREVIEW-TESTING.md` for Preview variables, secrets and Google OAuth callback setup.

## Runtime configuration

Configure runtime values in Cloudflare, not in browser code:

- Variables: `GOOGLE_CLIENT_ID`, `PAYEE_NAME`, `UPI_PAYEE_NAME`
- Secrets: `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `UPI_ID`, `ADMIN_EMAILS` (comma-separated administrator emails)
- Optional Turnstile: `TURNSTILE_SECRET` secret plus `TURNSTILE_SITE_KEY` variable.

Preview variables and secrets are configured separately from Production. Keep OAuth credentials and session secrets out of Git. The business owner must manage Cloudflare payment configuration and any future merchant-provider onboarding.

## Orders and payment review

The storefront creates orders using server-side product prices and checks per-size inventory. UPI handoff and customer-entered references do not confirm a payment. An authorised administrator must verify payment against the merchant's actual payment records before approving an order. Do not treat screenshots or redirects as payment confirmation.

## Manual UPI payment runbook

DO currently uses direct UPI intent + QR and manual UTR review. There is no payment gateway or automatic bank confirmation.

### Verify a payment in about 60 seconds

1. Open **Admin → Orders** and note the expected amount, submitted 12-digit UTR, customer phone and submission time.
2. Open the merchant bank / UPI app and search the exact UTR in credited transactions.
3. Match all three: **UTR, exact credited amount, and credit time**. Confirm the payee account is the DO account.
4. Only when all details match, select **Verify**. The order moves to processing. A screenshot or customer message is not proof of credit.
5. If any value does not match, select **Reject**, enter a reason, and contact the customer before taking further payment action.

### Mismatched amounts and refunds

Never verify a partial, excess, missing or mismatched credit. Reject the submitted reference with a clear reason and contact the customer to resolve it. For a paid order, use **Cancel** only after the refund has actually been handled; the admin must enter the refund reference / handling note. Keep the bank transaction record with the order.

### 24-hour expiry

Orders awaiting payment with no submitted UTR expire after 24 hours. The hourly Worker Cron marks them cancelled and restores their reserved stock once. An order with a submitted UTR is never auto-expired; it remains for admin review. Orders created before this hardening migration are marked as legacy (they did not reserve stock), so they are not auto-expired or stock-restored by this release.

## When DO gets a merchant account

Keep the storefront and order state machine. Replace only these payment adapter boundaries:

- Worker getManualUPIPaymentDetails() — create a gateway checkout/session and return the client-safe payment details.
- Browser buildUPIPaymentIntent() — redirect/open the provider checkout instead of constructing a UPI intent.
- Worker paymentReferenceInsertStatement() plus the manual UTR submission path in submitStoreOrderPayment() / submitMembershipPayment() — store provider payment IDs/webhooks instead of customer-entered references.
- Admin decideStoreOrder() / decideMembershipPayment() manual verification steps — consume verified gateway status/webhook data. Keep stock reservation, expiry, audit and fulfilment rules intact.

Do not enable gateway payments until the merchant account, webhook signature verification, refund workflow and reconciliation are configured and tested.

## Automated validation

GitHub Actions runs:

1. Worker and inline browser JavaScript syntax checks
2. Wrangler JSONC and Preview database-isolation checks
3. Migration-file and static-asset exclusion checks
4. Wrangler `deploy --dry-run` bundling validation

A successful dry run validates the local bundle; it does not prove that Cloudflare has deployed the Preview.
