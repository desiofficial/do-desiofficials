# DO New-Generation Shopping Experiences

This feature layer is integrated into the existing homepage without replacing the
current store, product catalogue, cart, checkout, account or seller flows.

## Files
- \`assets/js/do-experiences.js\` — homepage integration, mood-based discovery and
  links to existing DO capabilities.
- \`assets/css/do-experiences.css\` — responsive, theme-token-aware presentation.
- \`index.html\` — loads the stylesheet and script.
- \`package.json\` — checks the new JavaScript file during \`npm run check\`.

## Experiences
1. **DO Discovery:** mood choices route to matching categories that exist in the
   live homepage catalogue. If no matching category exists, the user is sent to
   all currently published pieces rather than shown invented results.
2. **Custom Studio:** links to the existing \`/studio.html\` product studio.
3. **Drop Radar:** links to the existing Unique DO collection and its live auction
   details/countdown when available.
4. **DO ID Passport:** links to the existing account area. Orders, saved pieces and
   membership remain governed by the current account implementation.
5. **Creator Market:** links to the existing independent-seller filter and seller
   onboarding page.

## Safety and data integrity
This layer does not create sample products, fake stock, seller records, payment
claims, membership entitlements or auction state. Existing routes and APIs remain
the source of truth. No database migration is required.
