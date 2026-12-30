# DO 360 Commerce Loop — Product & Engineering Blueprint
**Status:** Discovery / architecture baseline  
**Branch:** `do-improvements` only  
**Date:** 30 December 2026  
**Production:** No production, payment, database, or deployment changes authorised by this document.

## 1. The idea in one sentence

**DO connects a seller's own doorstep to a nearby buyer's doorstep, with rich product viewing, simple seller tools, and an optional verified local-delivery network.**

Working product name: **DO 360**. Working local fulfilment name: **DO Nearby**. Names are provisional.

The defensible idea is not one isolated feature. It is the complete loop:

1. A seller creates a product once, from their own shop/home/workshop.
2. The listing carries trustworthy photos, optional 360-degree views, exact size/stock, price, seller identity, dispatch origin area and fulfilment choices.
3. A nearby buyer discovers it and sees the product, seller, delivery fee and expected fulfilment method before paying.
4. The seller accepts and prepares the order.
5. The order can travel by the seller's own courier, India Post/another supported carrier, or a separately verified adult local delivery partner.
6. Delivery status and proof close the loop; the seller gets paid under DO's existing approved payment flow, and the delivery partner receives the disclosed delivery payout under a compliant settlement arrangement.
7. Buyer feedback, delivery reliability and seller quality improve future discovery—without secretly manipulating rankings.

## 2. What the past, present and next era tell us

### Past: centralised catalogues and warehouses
Traditional marketplaces made online catalogues and payments convenient, but many small sellers still need to learn listing, advertising, packaging, dispatch and customer support. Central warehouses and national couriers are useful for long distances, but are not always the best answer for a product already available a few streets away.

### Present: open commerce and local fulfilment
India's commerce ecosystem is moving toward wider seller participation and interoperable logistics. The Government reported 1.16 lakh+ retail sellers live on ONDC across 630+ cities/towns as of 9 December 2025. ONDC's FY 2026–27 Q2 bulletin describes 75+ logistics providers, 40+ digitised fleet operators and 80K+ merchant outlets using the network. A December 2026 Business Standard report says ONDC's DigiDukaan work has expanded to Jaipur. This means DO should build a useful local experience and keep future interoperability possible, rather than assume it can win by being another closed catalogue.

### Next: product confidence plus fulfilment choice
Apparel research supports testing richer visualisation, but it does not justify promising that 3D always increases sales or reduces returns. A 2026 meta-analysis covers 111 experiments and 298 effect sizes and explicitly notes mixed results across extended-reality formats. Earlier virtual-fitting research reports benefits in particular contexts, while other studies show outcomes depend on design and user confidence. Therefore DO should measure whether 360 views help real buyers—not force expensive 3D on every seller.

## 3. DO's differentiating product system

### A. DO Seller Desk — list from the seller's own door
- Phone-first onboarding and a short guided listing flow.
- Reuse/copy a listing, save drafts, and later support structured bulk upload with row-level errors.
- Capture product condition, accurate measurements, fabric, fit, care, size-wise stock, dispatch readiness and return terms.
- Seller chooses which fulfilment options they can actually support.
- Seller controls stock and order acceptance; DO review and current seller-plan gates remain intact.
- A seller may offer local collection or local delivery only after setting a real dispatch area and service hours.

### B. DO 360 View — see the garment, not a marketing illusion
Build in layers:
1. **Now:** dependable front/back/detail gallery using existing image fields.
2. **First 360 release:** a lightweight image-spin viewer from a seller-uploaded, ordered set of angle photos (for example, 8–24 frames). Swipe/drag rotates the garment. No AI-generated details; preserve original image files and labels.
3. **Later:** optional model/mannequin or AR try-on only after a separate privacy, consent, accuracy and cost review.

Important product truth: a 360 spin shows the garment from multiple angles; it does not prove body fit, fabric feel, colour under every light, or a perfect size match. Always retain measurements, fabric notes, size chart and ordinary photos. Provide a normal-gallery fallback on low-end phones and slow connections.

### C. DO Nearby — seller doorstep to buyer doorstep
Order lifecycle proposal:
- `requested` → `seller_accepted` → `ready_for_pickup` → `delivery_assigned` → `picked_up` → `out_for_delivery` → `delivered`
- Exception states: `seller_rejected`, `assignment_expired`, `delivery_failed`, `cancelled`, `returned`, `disputed`.

The buyer sees a fulfilment choice before checkout:
- Seller's own courier / India Post / supported carrier.
- DO Nearby, only when seller, buyer address and an eligible delivery partner are all inside the enabled pilot area.
- Seller pickup, if offered.

A local delivery partner is not automatically assigned merely because they have WhatsApp or the app. They must explicitly opt in, be eligible, be available, accept the trip, and receive the pickup and drop details needed for that trip only.

### D. Fuel contribution and delivery payout
Do **not** implement an open-ended “whatever fuel cost the rider claims” field. It is hard to audit and invites disputes. Pilot a transparent quote:
- Show the route distance estimate, calculation basis, total delivery charge and partner payout before the buyer confirms.
- Use a published, versioned fuel benchmark and vehicle category; calculate from a mapped route rather than a straight line.
- Prevent detours and repeated distance recalculation from increasing payout after acceptance.
- Keep any service/handling component separate and clearly labelled; do not disguise it as fuel.
- Record quoted distance, accepted quote, route version, status timestamps and dispute outcome.
- Decide who pays the delivery fee (buyer, seller, or a clearly disclosed split) before order placement.
- Do not promise a specific per-kilometre rate until a Jaipur pilot measures actual fuel, waiting, parking, phone/data, maintenance and fair partner earnings.

A fuel-only reimbursement can underpay a person because vehicle wear, time, insurance and safety also cost money. DO should not build a model that rewards speeding, unsafe shortcuts, or excessive working hours.

## 4. Trust, safety, legal and privacy gates

These are launch blockers, not optional later polish:

- **Adult-only pilot:** until local counsel confirms the precise legal position and operational safeguards, DO Nearby delivery participation is limited to verified adults (18+). Do not recruit minors for delivery work or ask them to ride/transport goods.
- Verify identity, address, eligibility, applicable driving licence, vehicle registration, PUC and insurance for the vehicle used; verify background/antecedent requirements where applicable. Re-check expiry. Collect only what is legally necessary, store securely, restrict staff access and publish retention/deletion rules.
- Confirm Rajasthan and central aggregator, labour/social-security, motor-vehicle, insurance, tax, consumer-protection and local licensing obligations with qualified counsel before operating. The Rajasthan Motor Vehicles Aggregator Scheme Rules, 2025 have a scope threshold and specific duties; counsel must determine whether DO's proposed model is covered and when.
- A delivery-partner app must have emergency contact, incident reporting, support escalation, fair cancellation rules and a clear dispute process. Never use unrealistic delivery timers or punish a partner for refusing an unsafe trip.
- Use trip-scoped location sharing: only after a partner accepts, only during the active delivery, and stop after completion/cancellation. Do not continuously track people in the background.
- Mask phone numbers where practical; do not expose a seller's home address publicly. Reveal the exact pickup address only to the assigned partner for the accepted order.
- Provide transparent seller identity, total price, delivery fee, estimated delivery window, returns/refunds, grievance contact and product information.
- Never store customer payment credentials or create a wallet/escrow casually. Keep DO's existing payment flow untouched; any split settlement or partner payout needs a compliant payment-provider design and legal review.
- From 1 January 2027, the announced Consumer Protection (E-Commerce) Amendment Rules 2026 are due to take effect. Review the final notified text and update seller disclosures, sponsored-result labels, grievance handling, consent and dark-pattern checks before launch.

## 5. App and access strategy

DO already has a web app manifest and standalone display configuration. The practical first step is to make the mobile website a reliable **installable PWA** with a clear “Install DO” path where the browser supports it. This reaches users from a website link without waiting for an app-store release.

A Play Store app is a later distribution package, not a shortcut around engineering or compliance. First stabilise the PWA and shared account/order APIs; then decide whether a trusted Android wrapper or native app is justified. Do not promise “available on Play Store” until a signed app has passed Play review and is actually published. WhatsApp can distribute a DO link and order notifications with consent; it should not be treated as the app, identity system or source of truth.

## 6. Architecture direction (do not implement all at once)

Keep the existing Cloudflare Worker + D1 foundation and isolate new capabilities:
- `catalogue/media`: product media metadata, ordered angle frames, media validation and image delivery.
- `seller/drafts`: server-backed draft records only after ownership, quota, expiry and validation rules are designed.
- `fulfilment/options`: seller-enabled methods and service-area configuration.
- `nearby/quotes`: route quote, versioned fare calculation and expiry; no assignment before order confirmation.
- `delivery/partners`: adult eligibility, document expiry, availability and opt-in.
- `delivery/jobs`: state machine, atomic assignment, pickup/drop proof and dispute audit.
- `notifications`: consent-based WhatsApp/SMS/email adapter; never make notification delivery the order database.
- `analytics`: aggregate conversion, on-time rate, cancellations, complaints and seller earnings; minimise personal data.

Use explicit migrations, ownership checks, idempotency keys, rate limits, audit records and automated tests. New delivery routes must not change the current checkout or payment code until a separately reviewed integration is ready.

## 7. Rollout: prove the loop in one neighbourhood

### Phase 0 — foundation (current)
- Keep the existing seller-copy and relevance-search work on `do-improvements`.
- Map existing schema, media endpoints, checkout, seller order flow and PWA support.
- Add tests and this blueprint; no production changes.

### Phase 1 — product confidence
- Introduce seller drafts only after local storage/server quota and recovery design.
- Add 360 image-frame metadata and viewer behind a feature flag.
- Pilot with a small set of seller-owned garments and measure image load time, viewer use, add-to-cart, conversion, support complaints and returns.

### Phase 2 — local fulfilment simulation
- Add seller dispatch-area configuration and a buyer-visible “local delivery may be available” indication without taking a delivery order.
- Simulate route quotes and assignment with test accounts; no real riders, payments or customer addresses.
- Test stale quotes, unavailable partners, cancellations, duplicate clicks and network loss.

### Phase 3 — closed adult pilot
- Only after legal sign-off, insurance, verification, support and compliant settlement are ready.
- One small Jaipur service zone, limited order volume, adult verified partners, explicit opt-in, no speed promises.
- Start with a few participating sellers; measure actual trip costs and partner net earnings.

### Phase 4 — expand and interoperate
- Expand only when service quality and unit economics are proven.
- Evaluate ONDC integration or other open logistics interfaces rather than rebuilding capabilities that already exist.
- Consider Play Store distribution only after PWA usage demonstrates a reason for a native app.

## 8. Success measures and stop conditions

Measure the full loop, not downloads alone:
- Seller time to publish a correct listing; listing approval rate; stock accuracy.
- Product-page engagement and 360-view completion; conversion compared with the same products without 360.
- Delivery quote acceptance, assignment time, on-time rate, failed deliveries, disputes and refunds.
- Partner gross payout **and estimated net earnings after costs**, plus safety incidents and cancellation fairness.
- Buyer repeat purchase, complaints, return reasons and satisfaction.
- Platform contribution margin per completed order.

Stop or redesign the pilot if partner net earnings are unfair, insurance/compliance is unclear, location privacy cannot be protected, delivery failures rise, or the service depends on unsafe speed.

## 9. Research and policy references

- Government of India / PIB, ONDC seller participation (16 Dec 2025): https://www.pib.gov.in/PressReleasePage.aspx?PRID=2204664
- ONDC Pulse FY 2026–27 Q2 (logistics network metrics and India Post expansion): https://www.ondc.org/public/assets/newsletters/ondc-pulse-2026-27-q2.pdf
- Business Standard, ONDC 2.0 / DigiDukaan expansion including Jaipur (15 Dec 2026): https://www.business-standard.com/industry/news/ondc-2-0-road-map-direct-line-to-sellers-as-focus-shifts-to-kirana-supply-126121501627_1.html
- Government of India / PIB, Consumer Protection (E-Commerce) Amendment Rules 2026 and 1 Jan 2027 commencement: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2308759
- Uhlendorf-Leo et al., meta-analysis of 111 XR retail experiments (Dec 2026): https://www.sciencedirect.com/science/article/pii/S0167811626000297
- Systematic review of virtual fitting rooms (2024): https://www.sciencedirect.com/science/article/pii/S2543925123000347
- KAIST-hosted study on 3D virtual try-on (2020; context-specific results): https://pure.kaist.ac.kr/en/publications/effects-of-3d-virtual-try-on-on-online-sales-and-customers-purcha/

## 10. Immediate engineering rule

This blueprint is not permission to merge, deploy, alter the live database, change payment logic, or recruit delivery partners. Every runtime feature gets its own inspected implementation plan, migration review, automated tests and preview evidence on `do-improvements`. Production remains unchanged until the owner explicitly approves a proven release.
