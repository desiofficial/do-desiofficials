# DO Search Identity Controller

This project-side controller validates the search identity signals that DO can actually control on its own domain. It does **not** pause Google, control Googlebot outside this domain, remove third-party search results, or guarantee rankings.

## What it checks

- The homepage canonical URL, Open Graph URL, and indexability.
- The homepage Organization and WebSite JSON-LD entities.
- The exact approved DO social profiles in Organization `sameAs` and the footer.
- That the XML sitemap contains only HTTPS URLs on `desiofficials.com`.
- That general search crawlers can access public pages while private application routes remain disallowed.

## Run checks

From the repository root with Node.js 20 or newer:

```sh
node scripts/check-do-search-identity.mjs
```

To additionally inspect the currently deployed production endpoints:

```sh
node scripts/check-do-search-identity.mjs --live
```

The live mode makes read-only GET requests to the DO homepage, sitemap, and robots file. It does not query Google, submit URLs, change Cloudflare settings, or contact third-party profiles.

## Important boundary

A site's `robots.txt`, sitemap, canonical tags, and structured data describe that site's own content and identity. They cannot freeze Google's global crawler or suppress independently owned websites from Google Search. The controller therefore audits DO's own signals and detects accidental links to unapproved social profiles; it is not a search-engine manipulation tool.
