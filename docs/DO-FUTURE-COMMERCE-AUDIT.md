# DO Future Commerce — Implementation Audit

**Date:** 30 December 2026  
**Target branch:** `do-improvements`  
**Production boundary:** `main` is read-only for this assignment. No merge, deployment, payment, or production database action is authorised.

## Executive finding

The repository already contains useful foundations: a Cloudflare Worker + D1 catalogue, seller-owned product listings with DO review, per-size stock, front/back product images, an existing PWA manifest/service worker, and a catalogue search helper. The future-commerce concepts are therefore not a greenfield rewrite.

The most important gap is that the current product model is still a conventional two-image listing. It does not yet provide ordered multi-angle media, a real 360 spin viewer, structured product attributes for richer discovery, or seller-configured fulfilment choices. DO Nearby, delivery-partner operations, social video commerce, creator storefronts, and agent-readable catalogue data must not be presented as live capabilities until their underlying data and workflows exist.

## Verified repository facts

1. The product base schema is defined in `migrations/0001_base_schema.sql`. Products have a primary image field; `migrations/0010_product_back_image.sql` adds the optional rear image.
2. Per-size inventory is stored separately in `product_inventory`, created by `migrations/0003_product_inventory.sql`.
3. Seller listing creation and editing are handled in `worker.js` under `/api/seller/products`. The validation currently accepts `image_url` and `back_image_url`, then writes the product and seller-review record. Existing DO review and seller-plan checks must remain intact.
4. The seller editor in `seller.js` currently exposes front/back image inputs. It does not yet manage an ordered set of image frames.
5. `store.js` maps the API's `image_url` and `back_image_url` into the storefront product model. A future gallery must preserve compatibility with these fields and gracefully fall back to the existing two-image experience.
6. `manifest.webmanifest` and `sw.js` already exist. The PWA work is an audit/hardening task, not a new app rewrite.
7. The product search helper and seller copy-listing work already exist on this branch. Preserve them and their tests.
8. `worker.js` contains payment and membership logic. This assignment does not require payment changes; keep those paths untouched.

## Branch and quality status at audit time

- `do-improvements` is **19 commits ahead and 7 commits behind** `main`; GitHub reports the branches as diverged.
- Do not merge, rebase, force-push, or move commits to `main` as part of this work. The seven commits missing from this branch must be reviewed deliberately before any eventual integration.
- Quality workflow runs #861 and #862 were queued when checked. The earlier #859 and #860 runs failed on the short-token assertion; commit `0235dfba322afb8bd94ba7eb9fd7d190e29288c5` changes the test query from `tee` to `tef`. The new runs must complete successfully before feature work is considered green.
- Existing live production data and secrets are not inspected or changed by this audit.

## Implementation sequence

### Track 1 — Product confidence (first runtime milestone)
- Add a child media table for ordered product frames, with product ownership inherited through the product record, a bounded frame count, stable ordering, and URL validation.
- Extend seller create/edit flows to accept additional real product angles. Keep the existing front/back fields as backward-compatible primary frames.
- Extend public product API responses and storefront rendering to use the ordered gallery.
- Implement a touch-friendly image-spin viewer (swipe/drag, keyboard controls, accessible previous/next buttons, reduced-motion respect, and ordinary-gallery fallback). It must only rotate through seller-supplied photographs; do not invent fabric, fit, or garment details.
- Keep all new media optional. Existing listings must render unchanged.

### Track 2 — Structured catalogue and trust
- Add optional structured fields only after confirming the current schema and validation path: material/fabric, measurements, fit notes, care, colour, size chart, condition, dispatch readiness, and return terms.
- Display only information supplied and confirmed by the seller. Distinguish seller-provided claims from DO-verified checks.
- Make badges evidence-specific (for example, “photos reviewed” only when that review actually occurred); do not create a generic “verified” badge without a defined check.
- Extend search and filters using real fields and deterministic ranking; retain the existing relevance tests.

### Track 3 — PWA and shareable storefront
- Audit manifest, icons, service-worker cache versioning, offline behaviour, install prompt support and update messaging.
- Do not cache private account, order, seller, or payment API responses.
- Confirm seller storefront URLs and metadata are stable and shareable before adding richer social previews.

### Track 4 — DO Nearby (simulation before any real service)
- First add seller-controlled fulfilment options and coarse service areas; do not expose private home addresses.
- Build quote and order-state simulations with test data, idempotency, expiry and audit records. Do not create real delivery assignments or charge delivery fees in this stage.
- Any live pilot requires separate legal review, insurance, adult-only partner eligibility, explicit opt-in, emergency support, fair payout economics, privacy controls and the user's explicit go-ahead.

### Track 5 — DO Live, creator commerce and DOI shopping assistant
- Start with seller-owned short product demonstrations and creator storefront links; label sponsored placement.
- DOI must retrieve real catalogue and stock data, cite the product record in its answer, and clearly say when no matching item is available. It must not fabricate stock, discounts, delivery promises or seller claims.
- Keep video hosting, moderation, copyright and storage costs within a reviewed budget; do not add paid infrastructure without approval.

### Track 6 — Agent-ready catalogue and interoperability
- Publish consistent product URLs and structured metadata from the same verified catalogue data.
- Define APIs for availability, seller, price, measurements, delivery options and returns only when those fields are actually supported.
- Evaluate ONDC or other interoperable networks only after the catalogue and order lifecycle are reliable; avoid duplicating a service that an established network already provides.

## Non-negotiable engineering rules

- Work only on `do-improvements`; no production deployment or merge.
- No payment, membership, UPI, Razorpay, secrets, or checkout edits for these features.
- Explicit D1 migrations; never edit historical migrations that may already have run.
- Preserve seller ownership checks, DO review, seller-plan gates, stock integrity, rate limits, origin checks and terms acceptance.
- Validate and bound all user-supplied URLs and metadata; escape all seller content in the UI.
- Avoid third-party trackers, hidden profiling, public seller home addresses, or continuous location collection.
- Test old listings, new listings, mobile layouts around 360–390px, keyboard accessibility, low-bandwidth fallback, duplicate submissions, invalid media, and failed network requests.
- A feature is not “done” until its automated checks pass and its behaviour has been reviewed in the preview environment.

## Immediate next action

Complete the queued quality runs, then implement Track 1 as one small, backward-compatible vertical slice: migration + server validation/API + seller media editor + public gallery + accessible viewer + tests. Do not start delivery or live video until the product-confidence foundation is proven.
