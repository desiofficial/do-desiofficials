# Preview deployment and testing

## Environment isolation

- Production uses the D1 database configured at the top level of `wrangler.jsonc`.
- Worker Previews use the separate `do-desiofficials-test` database under `previews.d1_databases`.
- `wrangler.preview-migrations.jsonc` points migration commands at that same test database.
- Never use the production database ID in the Preview migration configuration.
- The `main` branch and production database are not changed by Preview migration commands.

## Wrangler version

The repository pins Wrangler `4.135.0` in `package.json`, the minimum version required by Cloudflare Worker Previews. Workers Builds reads the Wrangler version from this package file. Preview builds use Cloudflare's default `npx wrangler preview` command.

## Apply Preview database migrations

Run this from the repository root after installing dependencies and confirming the Cloudflare account is authenticated:

```sh
npm install
npm run migrate:preview
```

This command uses `wrangler.preview-migrations.jsonc` and targets only the isolated Preview D1 database. It applies pending files in `migrations/` (currently the store-order and per-size inventory migrations). Do not replace the config path or database ID with production values.

The existing catalogue, customer, and membership tables are part of the pre-existing D1 schema; these two storefront migrations add order and inventory tables and do not recreate the core schema.

## Preview runtime settings

Cloudflare Worker Previews do not inherit production variables or secrets automatically. Configure the following in the Worker's **Previews Base** settings (or for this Preview specifically):

- Runtime variables: `PAYEE_NAME`, `UPI_PAYEE_NAME`, and `GOOGLE_CLIENT_ID`.
- Secrets: `UPI_ID`, `ADMIN_EMAILS` (comma-separated administrator emails), `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET`.
- Optional Turnstile: `TURNSTILE_SECRET` secret and `TURNSTILE_SITE_KEY` public variable; set both to enable the challenge.

Keep OAuth credentials and session secrets in Cloudflare, never in GitHub or a Wrangler JSON file. The Google OAuth client must also allow the exact Preview callback URL before Preview sign-in can work. Payment submission in Preview is only a test flow; never treat a redirect, screenshot, or customer-entered reference as proof of payment.

## Payment configuration and migrations

Keep the UPI payee address out of source control. Configure these values in Cloudflare Worker settings (Production and Previews separately):

- Secrets: UPI_ID, ADMIN_EMAILS (comma-separated authorised administrator emails), SESSION_SECRET, GOOGLE_CLIENT_SECRET.
- Variables: GOOGLE_CLIENT_ID, PAYEE_NAME, UPI_PAYEE_NAME.
- Optional Turnstile: set both secret TURNSTILE_SECRET and public variable TURNSTILE_SITE_KEY. Turnstile is enforced only when the secret is set.
- Optional Workers Rate Limiting binding: expose a binding named RATE_LIMITER with the .limit({ key }) API. If it is not configured, the Worker uses the D1 rate_limit_events table.
- The hourly expiry Cron is declared in wrangler.jsonc.

Apply migrations in this order, first to the isolated Preview database and test the Preview, then to Production:

```sh
npm run migrate:preview
# After Preview validation and approval:
npx wrangler d1 migrations apply do-desiofficials-db --remote --config wrangler.jsonc
```

Migration 0005_payments_hardening.sql adds nullable audit fields, stock-release metadata, reservation guards, rate-limit storage and the shared unique UTR registry. Existing store orders receive the legacy-not-reserved marker so this release cannot incorrectly restock them; new orders explicitly start with a null marker and reserve stock atomically.

### Manual UPI payment runbook

1. In Admin → Orders, open the submitted order and note the expected amount, 12-digit UTR and submitted time.
2. In the bank / UPI app, locate the credited transaction and match the exact UTR, amount and credit time. Confirm the DO payee account.
3. Verify only if all three match. Never rely on a screenshot alone.
4. For a mismatch, reject with a reason and contact the customer. For a paid order, cancel only after the refund is actually handled and record the refund reference / note.
5. Unpaid orders without a submitted UTR expire after 24 hours; stock is restored once. Orders with a submitted UTR are not auto-expired.

### When DO gets a merchant account

Swap the payment adapters getManualUPIPaymentDetails(), browser buildUPIPaymentIntent(), and paymentReferenceInsertStatement(); then replace the manual review paths in submitStoreOrderPayment(), submitMembershipPayment(), decideStoreOrder() and decideMembershipPayment() with verified provider/webhook events. Keep stock, expiry and order state rules unchanged.

## Automated checks

- `npm run check` validates Worker and inline browser JavaScript syntax, Wrangler JSONC, Preview/production D1 separation, migration presence, and public-asset exclusions.
- `npx wrangler deploy --dry-run` bundles the Worker without publishing it.
- GitHub Actions runs both checks for pushes and pull requests.

A successful dry run is not a Cloudflare deployment. Confirm the actual Preview in Workers Builds before considering it deployed.

## Public assets

The root assets directory is retained for the current site, but source files, SQL migrations, Wrangler configuration, package files, crawler scripts, and CI scripts are excluded through `.assetsignore`.
