# DO homepage and product quick-edit guide

This branch is the safe content-edit workspace: **do-homepage-edit**.
It is based on `do-improvements`. Edit here first; do not edit `main`.

## 1. Change homepage campaign cards and images

Open `homepage-content.js` and edit the `promos` and `editorial` lists.

Each card has:
- `kicker`: small upper label
- `title`: main heading
- `image`: image path in this repository
- `alt`: accessible image description
- `href`: destination when the card is tapped
- `cta`: small action label

Example:
```js
{ kicker: "NEW DROP", title: "Your campaign title", image: "img/hoodie.webp", alt: "Black DO hoodie", href: "#/shop", cta: "Explore ↗" }
```

Keep the surrounding commas and quotation marks. To replace an image, upload the new image into `img/` (or another public folder), then change only the `image` path. Use paths such as `img/new-campaign.webp`, not a GitHub page URL.

The homepage already has separate areas for campaign cards, live product categories, the product rail, editorial cards, Unique DO and account/seller links. Their layout is controlled by `app.js` and `styles.css`; avoid editing those for ordinary content changes.

## 2. Add or update products

Products are not manually duplicated into homepage cards. They come from the DO product catalogue.

For real product data, sign in to the secured admin page on the deployed site:
- Open `https://desiofficials.com/admin.html`
- Sign in with an authorised admin Google account
- Open **Products**
- Choose **New product** or **Edit**
- Add the product name, price, category/tag, image path, description and actual stock by size
- Set visibility to **Live** only when the listing is ready

The homepage automatically reads live products. Use a clear category/tag consistently (for example `Streetwear`, `Essentials`, `Outerwear`) to group related products in the category area. Do not create a new product card in `homepage-content.js`; that file is for campaign/editorial content only.

The admin page writes to the site's existing product API. Editing product data in the deployed admin page is a live catalogue action, not a GitHub preview edit. Use the preview environment first when testing.

## 3. Replace product images

1. Upload the new image to the repository's `img/` folder on this branch.
2. Copy its site path, e.g. `img/black-hoodie.webp`.
3. In the authorised admin Products editor, paste that path into **Image URL** and save.
4. Keep the old image until the new image is visible and confirmed.

## 4. Safe GitHub mobile workflow

1. Open the repository and switch the branch selector to **do-homepage-edit**.
2. Open `homepage-content.js` or upload the new image.
3. Tap the pencil icon to edit, make a small change, and commit to **do-homepage-edit**.
4. Review the preview before merging or copying any changes to `do-improvements`.
5. Never select `main` for these content edits.

## Homepage image map

| Homepage area | Editable source |
|---|---|
| Campaign cards | `homepage-content.js` → `promos` |
| Editorial / story cards | `homepage-content.js` → `editorial` |
| Category cards | Live products grouped by the Product editor's Category / tag |
| Product rail | Live buy-now products from the product catalogue |
| Unique DO feature | First live auction product from the catalogue |
| Main hero cover | `/assets/images/do-cover.png` (pre-existing site asset) |

## Important

- Do not paste private keys, API tokens, Google credentials or payment details into repository files.
- Do not change payment, order, database or authentication code for normal product/content updates.
- Product visibility, stock and pricing must be accurate before setting a listing Live.
- The branch is an editing workspace. It does not publish to the production domain by itself.
