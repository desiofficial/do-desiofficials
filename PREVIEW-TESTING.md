# Preview deployment and testing

## Database isolation

- Production database: `do-desiofficials-db`, configured in the top-level `d1_databases` of `wrangler.jsonc`.
- Preview database: `do-desiofficials-test`, configured under `previews.d1_databases`.
- Migration config: `wrangler.preview-migrations.jsonc`, which must target only `do-desiofficials-test`.
- Do not edit the production database binding while preparing or testing Preview.

The production schema export captured on 2026-11-30 contains 18 application tables and 12 named indexes. Cloudflare's internal `_cf_KV` table is intentionally excluded; Cloudflare manages it. `migrations/0001_base_schema.sql` recreates the captured application schema using `IF NOT EXISTS` throughout. On a database that already has these tables and indexes, 0001 is a schema no-op. It does not guess additional columns.

## Payment hold configuration

New unpaid store orders record the `ORDER_HOLD_MINUTES` Worker variable at creation; the default is 120 minutes (2 hours). Existing orders keep their original 24-hour hold through the migration default, so this release does not shorten reservations already in progress. The hourly Cron Trigger processes eligible unpaid orders on its next run. Orders with a submitted UTR are excluded from automatic expiry. The production Wrangler config sets the default for new orders to 120 minutes.

## Tooling and automated validation

Use Node.js 20+, Python 3 with standard `sqlite3`, and install dependencies:

```sh
npm install
npm run check
npm run test:migrations
npx wrangler deploy --dry-run
```

The SQLite tests simulate both required paths:
- Empty Preview database: apply 0001, then 0002–0006; expect 26 application tables.
- Existing production base schema: apply 0001 once, preserve a sample record, re-run 0001 and assert the schema/data are unchanged, then apply 0002–0006 and verify the membership UTR backfill.

These tests are local/CI simulations. They do not connect to or alter either Cloudflare database.

## Exact Preview setup and deployment order

1. In Cloudflare, configure the **Preview** variables `GOOGLE_CLIENT_ID`, `PAYEE_NAME`, and `UPI_PAYEE_NAME`; configure Preview secrets `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `UPI_ID`, and `ADMIN_EMAILS`. Preview values are separate from Production. Configure `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` only when both are available.
2. Ensure the Google OAuth client allows the exact callback URL for the Preview hostname.
3. Confirm `wrangler.preview-migrations.jsonc` names `do-desiofficials-test` and has the same D1 ID as the Worker's Preview D1 binding.
4. From the repository root, run:

```sh
npm install
npm run check
npm run migrate:preview
npm run seed:preview
npx wrangler preview
```

`npm run migrate:preview` applies migrations 0001–0006 only to the isolated Preview D1. `npm run seed:preview` runs a guarded script that refuses the production config and checks the database name is exactly `do-desiofficials-test`. The SQL seed creates/updates three visibly labelled TEST products with IDs `do-001`, `do-002`, and `do-003`, and five sizes of test inventory for each. **Never run `seed-preview.sql` against production.**

`npx wrangler preview` creates/updates the Cloudflare Worker Preview and prints its URL. This is a Preview deployment, not a production deployment. Check that the Preview is bound to `do-desiofficials-test` before testing.

## Preview end-to-end verification

On the deployed Preview URL, verify the user/admin flow using test-only data and payment references:

1. **Login:** sign in with the Preview Google OAuth callback and confirm the customer account loads.
2. **Checkout:** add a seeded TEST product, select a size with stock, and create an order. Confirm the order and reserved size stock are recorded.
3. **UTR submission:** submit a clearly fake/test 12-digit reference only in Preview; confirm the order moves to payment review and the reference is recorded.
4. **Admin verification:** sign in as a Preview admin and verify the test order using the test review path. Never represent this as a real bank credit.
5. **Unpaid-order expiry limitation:** Cloudflare Cron Triggers do **not** invoke a Preview Worker's `scheduled()` handler. Therefore the hourly expiry job cannot be verified by waiting for Cron on the Preview URL. The expiry function is covered by code/CI checks, but a live scheduled invocation still needs a separate safe test. Do not enable a test endpoint or run a production Cron test as part of Preview verification.

The automated browser suite runs at a 390px viewport and asserts no browser page errors or console errors. It does not replace the live Preview login, D1, UPI app or admin checks.

## Production release order — only after Preview passes

Do not run these steps during Preview setup. After the Preview checks pass and you explicitly approve the production migration:

1. Confirm Production has the required variables `GOOGLE_CLIENT_ID`, `PAYEE_NAME`, `UPI_PAYEE_NAME` and secrets `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `UPI_ID`, `ADMIN_EMAILS` configured.
2. From the reviewed release branch, run the production migration:

```sh
npx wrangler d1 migrations apply do-desiofficials-db --remote --config wrangler.jsonc
```

3. Confirm migration completion. Migration 0001 should be a no-op for the 18 existing application tables and 12 named indexes; 0002–0006 add the storefront order, inventory, payment-hardening and payment-metadata schema.
4. You merge PR #13 yourself. Do not merge it before Preview and migration checks are accepted.
5. Confirm the configured Cloudflare deployment pipeline has deployed the merged `main` revision successfully before any live-site test.
6. Have the authorised adult/account owner perform and reconcile any real-money live UPI test against the actual credited transaction. A UPI handoff or submitted UTR is not proof of payment.

The production migration command is documented for the later release step only. It has not been run as part of this work. No production deploy or PR merge is included here.

## Payment review safety

UPI intent/QR and customer-entered UTRs do not confirm payment. An authorised administrator must match the exact UTR, amount and credit time against the actual credited transaction before verifying. Do not rely on screenshots or redirects. Paid-order cancellation requires the refund to have been handled and documented.

## Automated checks

GitHub Actions runs `npm run check`, including the JavaScript/Playwright suite, the 390px mobile viewport checks, SQLite migration scenarios, Wrangler JSONC and Preview/production isolation checks, migration presence checks, and static asset exclusions. It also runs `npx wrangler deploy --dry-run` to bundle the Worker without publishing it. These checks do not prove that a Cloudflare Preview has been deployed or that live Google OAuth, D1, UPI or scheduled integrations work.

## Public assets

Source files, SQL migrations, Wrangler configuration, package files, crawler scripts and CI scripts remain excluded from published static assets through `.assetsignore`.
