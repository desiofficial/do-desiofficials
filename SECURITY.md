# DO security operations

This document records the intended security posture for Desi Officials. It does not claim that Cloudflare dashboard controls are already enabled.

## Application-level protections

- Keep authentication, payment verification, admin decisions, and business rules inside the Cloudflare Worker.
- Never commit API secrets, OAuth secrets, payment secrets, or personal UPI identifiers.
- Keep API and authentication responses private and non-cacheable.
- Keep admin and studio routes out of search indexes.
- Use HTTPS and HSTS on the canonical domain.
- Keep the Content Security Policy restrictive; review any third-party integration before allowing another origin.
- Treat browser-delivered HTML, CSS, and JavaScript as public. Minification is not a security boundary.

## Cloudflare dashboard checklist

1. In Security / Bots or AI Crawl Control, block AI training crawlers where the account exposes that control. Keep ordinary search crawlers allowed if search discovery is desired.
2. Review managed bot signals before enabling aggressive challenges. Do not challenge verified search crawlers or normal customers indiscriminately.
3. Add rate limits for authentication and write-heavy API endpoints. Start conservatively, monitor false positives, and tune from actual traffic.
4. Challenge or block repeated automated scraping at the edge rather than redirecting clients into loops.
5. Review Security Events after changes and keep a rollback path.

## Suggested initial rate-limit review

- Authentication entry points: begin with a low threshold and a short window; monitor legitimate sign-in attempts before tightening.
- Order, payment, bid, and seller write endpoints: apply per-IP limits and retain application-level validation.
- Public catalogue reads: use a higher threshold and cache only public, non-personal responses where the application explicitly permits it.

Exact thresholds depend on traffic, Cloudflare plan features, and whether shared/mobile carrier IPs cause false positives. Do not copy aggressive limits blindly.

## Verification before production

- Run `npm run check` and the migration tests.
- Test customer login, logout, product browsing, cart, checkout, order lookup, seller flows, and admin access on the preview deployment.
- Confirm API/auth/admin responses have `Cache-Control: no-store, private` and `X-Robots-Tag: noindex, nofollow, noarchive`.
- Confirm HTTPS responses include HSTS.
- Confirm the storefront and Google sign-in still work after browser-isolation headers.
- Do not deploy to production or apply production database migrations as part of this checklist.
