> **Site layout (Dec 2026):** the DO store front is now the homepage (`/` → `index.html`, `app.js`, `store.js`, `styles.css`, `qr.js`, `img/`, `fonts/`).
> The original site lives at **`/classic/`** and is option **09 · Classic DO store** in the menu. The product studio is `/studio.html`;
> payment review stays in the existing admin at `/admin/`. Old `/store/` links redirect to `/`.

# DO Store (`/store/`)

The new DO web store, served by the existing Worker at **/store/** alongside the classic homepage (which is unchanged apart from a "New store" link).

- **Live data:** products from `/api/products`, orders via `/api/order`, Google sign-in via `/auth/google?mode=customer` (popup, then `/api/me`), membership from `/api/membership` + `/api/membership/plans`, bids from `/api/my-bids`.
- **Admin studio:** `/store/admin.html` uses `/api/admin/products` with the admin Google session. Unique DO pieces have one price: the starting bid.
- **Preview mode:** when the API isn't reachable (static hosting) the store runs on a local sample catalogue so everything stays clickable.
- **Fonts:** Clash Display, Satoshi and Zodiak (Fontshare) are self-hosted in `fonts/` because the Worker's Content-Security-Policy only allows same-origin fonts.

## Features
- 9 colour themes and 4 layouts (Drop, Editorial, Hype grid, Swipe), plus "Surprise me".
- Quick search pop-up (press `/`), Saved list (hearts), WhatsApp share, size finder, recently viewed.
- Account: DO ID card, orders and tracking, saved, bids, membership plans with per-month value, saved address.
