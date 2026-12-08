import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = "https://desiofficials.com";
const APPROVED_SOCIALS = [
  "https://www.instagram.com/desi_officials",
  "https://www.linkedin.com/company/desi-officials",
  "https://www.youtube.com/@desiofficials69"
];

function normalizeUrl(value) {
  const url = new URL(value);
  url.hash = "";
  url.search = "";
  return url.href.replace(/\\/$/, "");
}

function read(path) {
  return readFileSync(path, "utf8");
}

const html = read("index.html");
const sitemap = read("sitemap.xml");
const robots = read("robots.txt");

assert.match(html, /<link\\s+rel=["']canonical["']\\s+href=["']https:\\/\\/desiofficials\\.com\\/["']/i,
  "Homepage must declare the HTTPS canonical domain.");
assert.match(html, /<meta\\s+name=["']robots["']\\s+content=["'][^"']*index[^"']*follow/i,
  "Homepage must remain indexable and followable.");
assert.match(html, /<meta\\s+property=["']og:url["']\\s+content=["']https:\\/\\/desiofficials\\.com\\/["']/i,
  "Open Graph URL must match the canonical homepage.");

const jsonLdMatch = html.match(/<script\\s+type=["']application\\/ld\\+json["']>([\\s\\S]*?)<\\/script>/i);
assert.ok(jsonLdMatch, "Homepage must publish JSON-LD structured data.");
const structured = JSON.parse(jsonLdMatch[1]);
const graph = Array.isArray(structured["@graph"]) ? structured["@graph"] : [structured];
const organization = graph.find(item => item["@type"] === "Organization");
const website = graph.find(item => item["@type"] === "WebSite");
assert.ok(organization, "JSON-LD must identify the DO Organization.");
assert.ok(website, "JSON-LD must identify the DO WebSite.");
assert.equal(organization.name, "DESI OFFICIALS", "Organization name must remain consistent.");
assert.equal(normalizeUrl(organization.url), normalizeUrl(ROOT + "/"), "Organization URL must use the canonical domain.");
assert.equal(normalizeUrl(website.url), normalizeUrl(ROOT + "/"), "WebSite URL must use the canonical domain.");

const actualSocials = (organization.sameAs || []).map(normalizeUrl).sort();
const expectedSocials = APPROVED_SOCIALS.map(normalizeUrl).sort();
assert.deepEqual(actualSocials, expectedSocials,
  "Organization sameAs must contain exactly the three approved DO social profiles.");

const connectSection = html.match(/<h4>Connect<\\/h4>([\\s\\S]*?)<\\/div>/i);
assert.ok(connectSection, "Homepage footer must contain the Connect section.");
for (const social of APPROVED_SOCIALS) {
  assert.ok(connectSection[1].includes(social), "Footer is missing an approved social profile: " + social);
}
assert.ok(!/instagram\\.com\\/(?:desiofficialsstudio|desiofficials_)(?:["'/?#]|$)/i.test(html),
  "Homepage must not link to the unrelated Instagram profile shown in the search screenshot.");

const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\\/loc>/gi)].map(match => match[1].trim());
assert.ok(sitemapLocs.length > 0, "Sitemap must contain at least one URL.");
for (const value of sitemapLocs) {
  const url = new URL(value);
  assert.equal(url.protocol, "https:", "Sitemap URLs must use HTTPS: " + value);
  assert.equal(url.hostname, "desiofficials.com", "Sitemap must contain only the canonical DO host: " + value);
  assert.ok(!/instagram|linkedin|youtube/i.test(url.hostname), "External social profiles do not belong in the sitemap.");
}

assert.match(robots, /User-agent:\\s*\\*[^]*?Allow:\\s*\\//i,
  "General search crawlers must be allowed to access the public site.");
assert.match(robots, /Sitemap:\\s*https:\\/\\/desiofficials\\.com\\/sitemap\\.xml/i,
  "robots.txt must reference the canonical sitemap.");
for (const path of ["/api/", "/auth/", "/admin", "/studio"]) {
  assert.ok(robots.includes("Disallow: " + path), "robots.txt must keep private application paths out of crawler discovery: " + path);
}

console.log("PASS DO Search Identity: canonical homepage, indexability, Organization/WebSite JSON-LD");
console.log("PASS DO Search Identity: exactly three approved social profiles in sameAs and footer");
console.log("PASS DO Search Identity: sitemap contains only HTTPS canonical-domain URLs");
console.log("PASS DO Search Identity: public search crawling remains allowed; private app paths remain disallowed");

if (process.argv.includes("--live")) {
  const [homeResponse, sitemapResponse, robotsResponse] = await Promise.all([
    fetch(ROOT + "/", { redirect: "follow" }),
    fetch(ROOT + "/sitemap.xml", { redirect: "follow" }),
    fetch(ROOT + "/robots.txt", { redirect: "follow" })
  ]);
  assert.ok(homeResponse.ok, "Live homepage request failed: HTTP " + homeResponse.status);
  assert.ok(sitemapResponse.ok, "Live sitemap request failed: HTTP " + sitemapResponse.status);
  assert.ok(robotsResponse.ok, "Live robots.txt request failed: HTTP " + robotsResponse.status);
  assert.equal(new URL(homeResponse.url).origin, ROOT, "Live homepage must resolve to the canonical origin.");
  const liveHtml = await homeResponse.text();
  const liveSitemap = await sitemapResponse.text();
  const liveRobots = await robotsResponse.text();
  assert.match(liveHtml, /<link\\s+rel=["']canonical["']\\s+href=["']https:\\/\\/desiofficials\\.com\\//i,
    "Live homepage canonical tag is missing or incorrect.");
  assert.ok(liveHtml.includes("https://www.instagram.com/desi_officials"), "Live homepage is missing the official Instagram connection.");
  assert.ok(liveHtml.includes("https://www.linkedin.com/company/desi-officials"), "Live homepage is missing the official LinkedIn connection.");
  assert.ok(liveHtml.includes("https://www.youtube.com/@desiofficials69"), "Live homepage is missing the official YouTube connection.");
  assert.match(liveSitemap, /<loc>https:\\/\\/desiofficials\\.com\\//i, "Live sitemap does not contain canonical DO URLs.");
  assert.match(liveRobots, /Sitemap:\\s*https:\\/\\/desiofficials\\.com\\/sitemap\\.xml/i, "Live robots.txt sitemap directive is missing.");
  console.log("PASS live DO Search Identity endpoints: homepage, sitemap.xml, robots.txt");
}
