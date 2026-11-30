# DO — Perplexity Build

A new storefront and admin product studio for DO, built alongside the existing site. Nothing outside this folder was changed.

- `index.html` + `app.js` — storefront: home, shop with search/filter/sort, product page with live size stock and "Find my size", bag drawer, checkout, lookbook, themes and ideas page.
- `admin.html` + `admin.js` — product studio: Buy now vs Unique DO toggle, size-stock grid, image picker/upload, duplicate, live/draft toggle, live preview card.
- `store.js` — data layer. On the Cloudflare Worker it uses the existing `/api/products`, `/api/order` and `/api/admin/products` routes (same D1 data, same admin login). Opened as a static preview, it runs in demo mode with a local catalogue.
- `styles.css` — four themes (Frequency, Studio, Pink City, Chrome) as CSS variables.

On the deployed Worker it lives at `/perplexity-build/` and `/perplexity-build/admin.html`.

Buy-now products are saved with an automatic 10-year listing window so the Worker's existing auction-date validation passes without the admin entering dates.

## v2 — consistent prices, more themes, layouts and DO ID accounts

- One price everywhere: Unique DO pieces always show "Starting bid" (or "Current bid") from `starting_price`; buy-now items show their fixed price. Admin hides the Price field for Unique DO and saves price = starting bid.
- 9 colour themes: Frequency, Studio, Pink City, Chrome, Diwali Gold, Monsoon, Holi, Concrete, Night Market.
- 4 storefront layouts: Drop, Editorial, Hype grid (with drop countdown), Swipe (scroll rails). Pick from the palette button in the header or `#/themes`.
- Account button in the header (and in the mobile menu) for sign in / sign out. Live sign-in uses `/auth/google?mode=customer` in a popup and polls `/api/me`.
- `#/account` — DO ID card, orders & tracking, bids, membership plans, saved address and style.
