# Preview testing

The `do-improvements` branch uses the isolated Cloudflare D1 database `do-desiofficials-test` for Worker Previews.

- Production remains on `main` and uses `do-desiofficials-db`.
- Preview builds must use the `previews.d1_databases` binding in `wrangler.jsonc`.
- Do not apply migrations to the production database while validating this branch.
- Do not merge this branch until checkout and order-review flows have been tested against the test database.
