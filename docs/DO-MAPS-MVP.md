# DO Maps — nearby clothing discovery

**Route:** `#/maps`  
**APIs:** `GET /api/maps/stores`, `GET /api/maps/nearby?bbox=south,west,north,east`  
**Branch:** `do-improvements` only

## Shopper experience

DO Maps is now a map-first clothing discovery screen. The map occupies the main area; the nearby results panel is secondary. Shoppers can pan and zoom, ask the map to search the visible area, or explicitly share device location to jump to their current area. Nearby results refresh when the map view changes.

Two pin types are shown:
- **Blue pins:** public clothing and fashion shop listings from OpenStreetMap, including `shop=clothes`, `shop=fashion`, and `shop=boutique`.
- **Neon DO pins:** eligible DO seller stores whose owners explicitly published a public shop location.

Selecting a pin or result card opens the matching map popup. Public shop results may include their OSM name, category, brand, public address and website where those tags exist. Missing fields are not invented. Distance is straight-line distance from the shopper's explicitly shared device location, not road distance or travel time.

## Public map data and operational limits

The Worker queries the Private.coffee-hosted Overpass instance for the current map bounding box. The query is allowed only after the shopper zooms into a small area (maximum 0.35 degrees in each dimension); it does not download an entire city or country. Results are cached at the Worker edge for one hour using a rounded bounding-box cache key. Requests are sequential and each upstream request has a timeout.

The selected Overpass instance currently documents commercial use and no fixed request limit, but it is an independently operated community service with no availability guarantee. It can be changed in the Worker without changing the shopper interface. If it is unavailable, DO pins remain usable and the page reports that nearby public listings could not be loaded. This free public data source is suitable for the current preview, not a promise of Google Maps-level completeness, freshness, or uptime.

OpenStreetMap data is community contributed. It may omit shops, contain outdated entries, or have incomplete addresses and brand information. DO does not claim that third-party listings have been independently verified. Map tiles and public shop data carry visible OpenStreetMap attribution; users should not assume that every clothing store in an area is present.

## DO seller eligibility and privacy

A DO shop appears only when:
- the seller is approved by DO;
- the DO Seller plan is active;
- at least one DO-approved product is live in an allowed clothing category;
- the seller explicitly publishes a public shop pin.

Migration `0013_public_shop_map_location.sql` adds optional latitude/longitude and an opt-in flag. In Seller Hub → Shop profile, the seller can capture the device location while physically at the public shop entrance and confirm that the pin is a public storefront—not a home or private pickup address.

The DO public endpoint returns only shop name, slug, city, published coordinates, live clothing product count, and clothing categories. It does not return seller phone, UPI, pincode, customer details, account IDs, or private pickup address. Shopper location is requested only after the shopper presses **Use my location**; it remains in page memory and is not submitted to DO.

## Technology and safeguards

- Leaflet 1.9.4 provides touch-friendly pan, zoom and markers.
- OpenStreetMap standard tiles display geographic context and required attribution.
- Nearby place discovery is proxied through the DO Worker; the browser does not call the public Overpass endpoint directly.
- Bounding boxes are validated and limited before upstream requests.
- Edge cache uses a one-hour lifetime; requests have timeouts and are cancellable when the shopper moves the map or leaves the page.
- Map controls and results are keyboard accessible; resize observers, pending requests and map instances are cleaned up on navigation.
- The public DO directory remains paginated and preserves the approved-seller, active-plan, live-product, allowed-category and public-pin checks.

## Preview rollout

The new D1 columns must be applied to the **Preview D1 database only** using the existing manual workflow **Apply Preview D1 migrations** on branch `do-improvements`, with its exact confirmation phrase. This does not authorize or apply the migration to production D1.

Existing DO sellers will not automatically appear until they deliberately publish a public shop pin. No location is guessed from a city or pickup pincode. No customer or courier tracking is included.

## Known limitations

- Public map coverage is not exhaustive and listing accuracy depends on community-maintained OSM data.
- Public map listings may lack addresses, websites or brand fields.
- Nearby public discovery is currently enabled after zooming into a small map area; wide-area/country-scale searches are deliberately blocked.
- The free upstream service has no SLA; a production-scale service with guaranteed availability would require a maintained data feed or contracted provider.
- Store opening hours and open-now status are not yet available, so DO Maps does not claim a shop is currently open.
