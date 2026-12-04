# Changelog

## 2026-12-04 — Preserve product search input while filtering
- **What:** Keep the collection search input mounted while updating only product results and the visible result count; debounce input updates and respect IME composition.
- **Why:** Rebuilding the entire storefront during typing can interrupt mobile keyboard focus and drop characters.
- **Files:** `app.js`, `scripts/check-project.mjs`.
- **Regression check:** Playwright types and deletes text sequentially at a 390px viewport, checks focus retention, live matching results, URL query state, and quick-search typing.
- **Rollback:** Revert this commit to restore the previous full-page rerender behaviour.
