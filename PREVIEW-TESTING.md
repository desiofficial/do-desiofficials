# Preview deployment and testing

## Database isolation

- Production database: `do-desiofficials-db`, configured in the top-level `d1_databases` of `wrangler.jsonc`.
- Preview database: `do-desiofficials-test`, configured under `previews.d1_databases`.
- Migration config: `wrangler.preview-migrations.jsonc`, which must target only `do-desiofficials-test`.
- Do not edit the production database binding while preparing or testing Preview.

The production schema export captured on 2026-11-30 contains 18 application tables and 12 named indexes. Cloudflare's internal `_cf_KV` table is intentionally excluded; Cloudflare manages it. `migrations/0001_base_schema.sql` recreates the captured application schema using `IF NOT EXISTS` throughout. On a database that already has these tables and indexes, 0001 is a schema no-op. It does not guess additional columns.

## Tooling and local validation

Use Node.js 20+, Python 3 with standard `sqlite3`, and install dependencies:

```sh
npm install
npm run check
npm run test:migrations
npx wrangler deploy --dry-run
```

The SQLite tests simulate both required paths:
- Empty Preview database: apply 0001, then 0002–0005; expect 26 application tables.
- Existing production base schema: apply 0001 once, preserve a sample record, re-run 0001 and assert the schema/data are unchanged, then apply 0002–0005 and verify the membership UTR backfill.

These tests are local/CI simulations. They do not connect to or alter either Cloudflare database.

## Exact Preview migration and seed order

First confirm the Cloudflare account is authenticated and that `wrangler.preview-migrations.jsonc` still names `do-desiofficials-test` and has the same D1 ID as the Worker Preview binding.

Run these commands from the repository root, in this exact order:

```sh
npm install
npm run check
npm run migrate:preview
npm run seed:preview
npx wrangler preview
```

`npm run migrate:preview` applies migrations 0001–0005 to the isolated Preview D1. `npm run seed:preview` runs a guarded script that refuses the production config and checks the database name is exactly `do-desiofficials-test`. The SQL seed is test-only: it creates/updates three visibly labelled TEST products with IDs `do-001`, `do-002`, and `do-003`, and five sizes of test inventory for each. **Never run `seed-preview.sql` against production.**

## Preview end-to-end verification

On the deployed Preview URL, verify the complete user/admin flow using test-only data and payment references:

1. **Login:** sign in with the Preview Google OAuth callback and confirm the customer account loads.
2. **Checkout:** add a seeded TEST product, select a size with stock, and create an order. Confirm the order and reserved size stock are recorded.
3. **UTR submission:** submit a clearly fake/test 12-digit reference only in Preview; confirm the order moves to payment review and the reference is recorded.
4. **Admin verification:** sign in as a Preview admin and verify the test order using the test review path. Never represent this as a real bank credit.
5. **Expiry:** create another unpaid Preview order and leave its UTR empty. For the full 24-hour rule, wait until the configured threshold and allow the hourly Cron to run; then confirm it expires and stock is released exactly once. An order with a submitted UTR must not auto-expire.

Preview variables/secrets are separate from Production. Configure Preview values for `GOOGLE_CLIENT_ID`, `PAYEE_NAME`, `UPI_PAYEE_NAME`, and secrets `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `UPI_ID`, and `ADMIN_EMAILS`. Configure Turnstile only if the Preview site key and secret are both available. Ensure the Google OAuth client allows the exact Preview callback URL.

## Production migration — only after Preview passes

Do not run this during Preview setup. Once the Preview URL has passed the complete flow above and you explicitly approve the production migration, run the following from the reviewed release branch:

```sh
npx wrangler d1 migrations apply do-desiofficials-db --remote --config wrangler.jsonc
```

Expected production sequence:
- 0001 creates any missing base tables/indexes and is a no-op for the 18 existing application tables and their 12 named indexes.
- 0002 creates `store_orders` and `store_order_items`.
- 0003 creates `product_inventory`.
- 0004 adds the unique store payment-reference index.
- 0005 adds payment hardening columns, guard/rate-limit tables and the shared UTR registry, including membership reference backfill.

The production migration command is documented for the later release step only. It has not been run as part of this work. No production deploy is included here.

## Payment review safety

UPI intent/QR and customer-entered UTRs do not confirm payment. In the bank/UPI merchant app, an administrator must match the exact UTR, amount and credit time before verifying. Do not rely on screenshots or redirects. Paid-order cancellation requires the refund to have been handled and documented.

## Automated checks

GitHub Actions runs the JavaScript/Playwright suite, SQLite migration scenarios, Wrangler JSONC and Preview/production isolation checks, migration presence checks, static asset exclusions, and `wrangler deploy --dry-run`. These validate code and schema logic but do not prove that a Cloudflare Preview has been deployed or that its live Cron/payment integrations work.

## Public assets

Source files, SQL migrations, Wrangler configuration, package files, crawler scripts and CI scripts remain excluded from published static assets through `.assetsignore`.
