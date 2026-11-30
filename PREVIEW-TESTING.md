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

- Runtime variables: `UPI_ID` (the business's public payment address; configured by the adult business owner), `PAYEE_NAME`, and `UPI_PAYEE_NAME`.
- Runtime variables: `GOOGLE_CLIENT_ID`.
- Secrets: `GOOGLE_CLIENT_SECRET` and `SESSION_SECRET`.

Keep OAuth credentials and session secrets in Cloudflare, never in GitHub or a Wrangler JSON file. The Google OAuth client must also allow the exact Preview callback URL before Preview sign-in can work. Payment submission in Preview is only a test flow; never treat a redirect, screenshot, or customer-entered reference as proof of payment.

## Automated checks

- `npm run check` validates Worker and inline browser JavaScript syntax, Wrangler JSONC, Preview/production D1 separation, migration presence, and public-asset exclusions.
- `npx wrangler deploy --dry-run` bundles the Worker without publishing it.
- GitHub Actions runs both checks for pushes and pull requests.

A successful dry run is not a Cloudflare deployment. Confirm the actual Preview in Workers Builds before considering it deployed.

## Public assets

The root assets directory is retained for the current site, but source files, SQL migrations, Wrangler configuration, package files, crawler scripts, and CI scripts are excluded through `.assetsignore`.
