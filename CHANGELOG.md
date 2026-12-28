## 2026-12-28 — Add read-only DO site link audit
- **What:** Add a bounded, same-origin crawler that starts from sitemap.xml, follows local HTML references, checks referenced local files, and reports missing files. It skips protected paths and Worker-generated marketplace routes.
- **Why:** Give DO a repeatable way to spot broken local links and missing assets without crawling private data, external social platforms, or arbitrary devices.
- **Safety:** Local repository files only; no login, external requests, data writes, firewall bypass, or production configuration changes. Findings are warnings so this first audit cannot block existing releases.
- **Files:** scripts/do-site-audit.mjs, package.json, CHANGELOG.md.
- **Regression check:** Run node scripts/do-site-audit.mjs or npm run check; inspect warnings before turning any finding into a release-blocking rule.
- **Rollback:** Revert these three file changes; no runtime storefront or Worker behaviour is changed.

# Changelog

## 2026-12-04 — Phase 3: filter products by available size
- **What:** Add a size filter to the storefront using each product's current per-size stock; unavailable sizes are excluded, and the selection is kept in the shop URL.
- **Why:** Shoppers can narrow the catalogue to sizes they can actually add to the bag, without relying on static size labels.
- **Files:** `app.js`, `scripts/check-project.mjs`, `CHANGELOG.md`.
- **Regression check:** Playwright selects size M, verifies every displayed product has an enabled M quick-add control, and clears the filter again.
- **Rollback:** Revert this commit to remove the size filter; existing category, seller, availability and sort filters remain unchanged.


## 2026-12-04 — Tone down menu membership highlight
- **What:** Replace the solid theme-accent membership panel and neon glow with a muted surface, subtle accent border, and restrained hover state.
- **Why:** The membership callout was overpowering the menu in bright themes; the revised treatment keeps it visible without competing with navigation.
- **Files:** `styles.css`, `CHANGELOG.md`.
- **Regression check:** Review the menu in the default neon theme and a light theme at mobile and desktop widths; confirm text contrast and keyboard focus remain clear.
- **Rollback:** Revert this commit to restore the previous solid-accent panel.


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


## 2026-12-08 — Add DO Identity Controller
- **What:** Add a read-only Node.js audit for DO's canonical homepage, Organization/WebSite structured data, approved social profiles, sitemap host boundary, and crawler policy.
- **Why:** Keep DO's own search identity consistent and detect accidental links to unapproved profiles; this does not control Google's global crawler or rankings.
- **Files:** `scripts/do-identity-controller.mjs`, `DO-SEARCH-IDENTITY.md`, `package.json`, `CHANGELOG.md`.
- **Regression check:** Run `node scripts/do-identity-controller.mjs`; optionally add `--live` to inspect deployed homepage, sitemap and robots endpoints.
- **Rollback:** Revert these additions; no production crawler rules or Cloudflare settings are changed.


## 2026-12-28 — Improve DOI catalogue search precision
- Changed DOI source matching to compare normalized whole tokens rather than arbitrary substrings, preventing short queries such as “tee” from matching unrelated words such as “streetwear”.
- Added regression coverage for false-positive prevention and genuine tee matches.
- Scope: DOI retrieval engine and its tests only; no Worker, payment, account, database, or production changes.
- Validation: GitHub Actions quality workflow for the preceding site-audit commit passed; this DOI change awaits its own workflow result.
- Rollback: revert the DOI engine and test commits together.


## 2026-12-28 — Add seller copy-listing shortcut
- **What:** Sellers can copy an existing listing into a new product draft, carrying over reusable product details, images, category, price and size stock. The new item receives a fresh product record and goes through DO review; the original listing is unchanged.
- **Why:** Reduce repeated typing for colourways, similar products and recurring catalogue items, following Amazon's documented copy-listing pattern.
- **Files:** seller.js, CHANGELOG.md.
- **Safety:** Existing seller authentication, plan checks, server validation and DO review remain in force. No direct publication or payment changes.
- **Validation:** GitHub Actions result for this commit is not yet available; do not treat this change as release-ready until CI and mobile seller-flow checks pass.
- **Rollback:** Revert the seller.js and changelog commits.

## 2026-12-29 — Improve DO product discovery
- **What:** Added offline, deterministic search normalization and typo tolerance, searching across product names, categories, independent seller names and descriptions. Exact product-name matches receive stronger relevance, and the shop ranks relevant results before its existing newest-first fallback.
- **Why:** Help shoppers find products even when they misspell a longer word or remember the seller/category rather than the exact title.
- **Files:** `assets/js/product-search.js`, `app.js`, `index.html`, `scripts/test-product-search.mjs`, `package.json`.
- **Safety:** Runs locally in the browser; no paid AI/API, external search service, customer data collection, payment, order, account, database or production changes.
- **Validation:** Added unit tests to `npm run check`. GitHub Actions validation is running; mobile/browser checks remain required before release.
- **Rollback:** Revert the product-search helper, app integration, script include, test and package script change together.
