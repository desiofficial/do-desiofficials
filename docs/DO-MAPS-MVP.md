# DO Maps — first discovery release

**Route:** `#/maps`  
**API:** `GET /api/maps/stores`  
**Branch:** `do-improvements` only

## What shoppers see

DO Maps is a shopper-facing discovery map for clothing stores that are actually participating in DO. The left-side menu includes **DO Maps**, the desktop navigation includes it, and the home-page **Find your DO!** directory links to the map.

The first release is intentionally limited to these clothing categories: T-shirts, Shirts, Hoodies & sweatshirts, Jackets, Joggers & track pants, Jeans & cargos, and Co-ord sets. Accessories, footwear, auctions, draft listings, and unrelated map businesses are excluded.

A shop appears only when all of these are true:
- the seller is approved by DO;
- the DO Seller plan is active;
- at least one product is live and DO-approved in an allowed clothing category;
- the seller explicitly publishes a public shop pin.

## Public shop pin and privacy

The existing seller record had city and pickup pincode, but no public storefront coordinates. DO Maps must not guess a shop entrance from a postal code or expose the private pickup address.

Migration `0013_public_shop_map_location.sql` adds optional latitude/longitude and an explicit opt-in flag. In Seller Hub → Shop profile, the seller can capture the device location while physically at the public shop entrance, review the coordinates, and explicitly confirm that the pin is a public shop location—not a home or private pickup address. Unchecking the opt-in removes the pin from the public map.

The public endpoint returns only shop name, slug, city, coordinates that the seller chose to publish, live clothing product count, and clothing categories. It does not return phone, UPI, pincode, customer details, seller account IDs, or private pickup address.

Shopper location is requested only after the shopper presses **Use my location**. It is kept in page memory and used to calculate distances and filter stores by the selected radius; it is not submitted to DO or saved. If permission is denied, shoppers can still browse the public store pins.

## Map technology

- Leaflet 1.9.4 for touch-friendly pan/zoom and store markers.
- OpenStreetMap standard tiles with visible attribution.
- The map uses DO's active theme tokens and a restrained dark/neon treatment.
- The map remains separate from order tracking, delivery-partner tracking, and live location sharing. Those are not part of this release.

## Preview rollout

The new D1 columns must be applied to the **Preview D1 database only** using the existing manual workflow **Apply Preview D1 migrations** on branch `do-improvements`, with its exact confirmation phrase. This does not authorize or apply the migration to production D1.

Existing sellers will not automatically appear on the map. Each seller must deliberately add and publish a public shop pin. This is intentional: the current database has no trustworthy public storefront coordinates.

## Known first-release boundaries

- No store will be placed using only its city or pickup pincode.
- The map does not show non-DO shops or general clothing businesses.
- It does not expose customer or courier locations.
- Distance is straight-line distance from the shopper's current device location, not road distance or a travel-time estimate.
- A seller-provided public pin is not represented as independently verified by DO.
- The map does not promise that a store is open at this moment; store hours are not yet part of the seller data model.
