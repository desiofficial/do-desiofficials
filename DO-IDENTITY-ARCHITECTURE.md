# DO Identity & Store Connection — Architecture Audit

Audit date: 2026-12-16  
Audited branch: `do-improvements`  
Audited commit: `baf31c886f9bd1f91250aff1f9a62a72a3414895`

This document records the current implementation before adding identity, store-following, map discovery, or shipment-tracking features. It is an audit and design boundary, not a claim that those future features are already implemented.

## 1. Current identity model

| Concept | Current implementation | Intended role |
|---|---|---|
| Customer database key | Random `customers.id` | Private, stable internal customer key |
| Google identity | `customers.collector_id` | Provider subject used to recognise a Google account; must remain private |
| DO Member ID | `customers.member_id`, formatted `DO2026-N` | Human-readable DO account identifier |
| Seller key | Random `sellers.id` | Private internal seller record key |
| Seller ownership | `sellers.customer_id` (unique) | One seller application/shop per customer account |
| Public shop address | Unique `sellers.shop_slug` | Human-readable storefront route |

The customer and seller records already exist. Seller products link through `seller_products.seller_id`; seller plans and seller presentation settings are also separate records.

## 2. Existing capabilities

- Google OAuth sign-in creates or updates a customer record.
- A customer receives a Member ID; existing IDs are backfilled with an ID-history record.
- The signed-in customer can view their DO ID and aggregate login/visit counters.
- A customer can apply to become a seller.
- Seller approval, listing review, seller plans, five-percent commission, and fulfilment records already exist.
- Public product data can be associated with an approved seller and its public shop slug.
- The Worker uses D1; product images can use the configured R2 bucket.

## 3. Important boundaries

1. **Do not replace Member IDs.** Keep the existing customer primary key and Member ID stable. New features should reference the internal customer key in database relationships and display the Member ID only where appropriate.
2. **Do not make a second login system.** Extend the current Google-authenticated session and customer model rather than creating parallel accounts.
3. **A seller is not a separate human identity.** A seller profile is a role/business profile owned by a customer account. A person should not need a second DO account to shop and sell.
4. **A Store ID is not yet a first-class public identifier.** The current shop slug is the public route and seller UUID is internal. A future public Store ID should be stable, unique, non-secret, and separate from the editable shop name/slug.
5. **Keep private seller details private.** Phone, exact pincode, UPI ID, GSTIN, and internal review notes must never appear in public shop responses. Before new public endpoints are added, audit every call site of the existing seller response serializer and split public and owner-only response shapes if needed.
6. **Do not track people by default.** Store discovery can use a seller's voluntarily supplied public city/area. A shopper's precise location must be optional, permission-based, and unnecessary for ordinary browsing.
7. **Shipment tracking is not live-person tracking.** Future order tracking should use seller-entered courier details or an authorised carrier integration, with access limited to the relevant order participants.

## 4. Risks to resolve before feature implementation

- The Worker contains a runtime `DO_SCHEMA_SQL` bootstrap that duplicates much of migration `0007`. Keeping both schema definitions aligned is a maintenance risk.
- The migration directory contains two different files beginning with `0009_` (Razorpay checkout and seller commission). Confirm the migration runner's ordering and applied history before adding another migration; do not rename or rewrite already-applied migrations casually.
- `ensureDOSchema` currently logs and absorbs bootstrap errors. Callers may then fail later with a less useful database error. This should be reviewed and covered by tests before relying on it for new identity tables.
- The current customer-to-seller relationship is one-to-one. If the product vision later requires one account to manage multiple stores, that cardinality must be deliberately migrated rather than assumed.
- Seller profile response fields include business contact/payment/tax information. Existing call sites must remain owner-authenticated; a future public store API must use a strict public allow-list.
- No customer-to-store follow/favourite relationship, store discovery coordinates, public Store ID, or consent record for location use was found in the audited identity/seller schema.

## 5. Recommended next architecture

Build in small, backward-compatible steps:

### Step A — Stabilise identity contracts
- Document the current customer/session/member-ID contract.
- Add automated tests for stable Member IDs, seller ownership checks, and public-vs-private seller fields.
- Make schema bootstrap failures visible instead of silently continuing.
- Confirm the actual D1 migration history and remove ambiguity from future migration numbering without altering historical files.

### Step B — Introduce first-class Store identity
- Add a dedicated immutable public Store ID to each seller/store record.
- Keep the internal seller primary key private.
- Keep the public slug editable with collision-safe redirects/aliases.
- Preserve the current one-store-per-customer rule unless the business explicitly chooses multi-store ownership.

### Step C — Shopper ↔ Store connection
- Add a customer/store relationship table with a unique pair constraint.
- Support follow/unfollow and saved stores without exposing customer contact details.
- Make counts aggregate; do not publish a list of followers by default.
- Enforce ownership and access checks on every write/read route.

### Step D — Store discovery and maps
- Start with seller-selected public city/area.
- Add optional map coordinates only with clear seller consent and an edit/remove control.
- Do not collect shopper location unless a map action specifically needs it; request browser permission at that moment and provide a manual area search alternative.

### Step E — Order tracking
- Use order ID + seller fulfilment + carrier tracking reference.
- Keep customer address/contact visible only to the customer, DO staff with a business need, and the assigned seller after the order reaches the authorised fulfilment stage.
- Never expose another customer's order through a Store ID or public URL.

## 6. Scope of this audit

Read-only review of the `do-improvements` repository files and migrations. No database was queried or changed, no production data was accessed, no secrets were read, no Cloudflare deployment was performed, and `main` was not modified.
