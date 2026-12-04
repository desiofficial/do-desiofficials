# Changelog

## 2026-12-04 — Correct storefront search regression fixture
- **What:** Update the live-search browser assertion to expect the actual seeded catalogue product, “Premium Zipper Hoodie”.
- **Why:** The search implementation correctly filters the seeded catalogue; the previous test expected a product name that does not exist in the current seed data, creating a false CI failure.
- **Files:** `scripts/check-project.mjs`, `CHANGELOG.md`.
- **Regression check:** Run `npm run check`; confirm the search result appears after sequentially typing “hoodie” and focus remains on the input.
- **Rollback:** Revert this commit; no storefront runtime code or production data changes are involved.


## 2026-12-04 — Preserve product search input while filtering
- **What:** Keep the collection search input mounted while updating only product results and the visible result count; debounce input updates and respect IME composition.
- **Why:** Rebuilding the entire storefront during typing can interrupt mobile keyboard focus and drop characters.
- **Files:** `app.js`, `scripts/check-project.mjs`.
- **Regression check:** Playwright types and deletes text sequentially at a 390px viewport, checks focus retention, live matching results, URL query state, and quick-search typing.
- **Rollback:** Revert this commit to restore the previous full-page rerender behaviour.

## 2026-12-04 — Align SEO checks with the XML sitemap
- **What:** Remove the stale sitemap.html file read and validate only the published sitemap.xml URLs.
- **Why:** The project intentionally uses sitemap.xml and no longer ships a human-readable sitemap.html page; the stale assertion caused the quality check to fail before the Worker dry run.
- **Files:** scripts/check-project.mjs, CHANGELOG.md.
- **Regression check:** Run npm run check and the GitHub Actions quality workflow; verify all listed sitemap URLs exist in sitemap.xml.
- **Rollback:** Revert this commit to restore the previous SEO assertion.
