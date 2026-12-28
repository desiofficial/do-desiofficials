import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";

const ROOT = resolve(".");
const ORIGIN = "https://desiofficials.com";
const MAX_PAGES = 500;
const sitemap = readFileSync("sitemap.xml", "utf8");
const robots = readFileSync("robots.txt", "utf8");

assert.match(sitemap, /<urlset\\b/i, "sitemap.xml must contain a urlset.");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\\/loc>/gi)].map(m => m[1].trim());
assert.ok(sitemapUrls.length, "sitemap.xml must contain at least one URL.");

const disallowed = [...robots.matchAll(/^Disallow:\\s*(\\S+)/gim)].map(m => m[1]);
const protectedPath = path => ["/api/", "/auth/", "/admin", "/studio", "/store/admin"]
  .some(prefix => path === prefix || path.startsWith(prefix + "/") || path.startsWith(prefix));

function localFileFor(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return null; }
  if (decoded.includes("\\0")) return null;
  const target = resolve(ROOT, "." + decoded);
  if (target !== ROOT && !target.startsWith(ROOT + sep)) return null;
  if (existsSync(target) && statSync(target).isDirectory()) return resolve(target, "index.html");
  if (decoded.endsWith("/")) return resolve(target, "index.html");
  return /\\.[a-z0-9]{1,8}$/i.test(decoded) ? target : null;
}

const queue = [];
for (const value of sitemapUrls) {
  const url = new URL(value);
  assert.equal(url.origin, ORIGIN, "Sitemap URL must stay on the canonical DO host: " + value);
  assert.equal(url.protocol, "https:", "Sitemap URLs must use HTTPS: " + value);
  queue.push(url.href);
}

const visited = new Set();
const missing = new Set();
while (queue.length && visited.size < MAX_PAGES) {
  const href = queue.shift();
  const page = new URL(href);
  const key = page.origin + page.pathname;
  if (visited.has(key)) continue;
  visited.add(key);

  const file = localFileFor(page.pathname);
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    if (page.pathname === "/" || /\\.html?$/i.test(page.pathname)) missing.add(page.pathname);
    continue;
  }
  if (!/\\.html?$/i.test(file)) continue;

  const html = readFileSync(file, "utf8");
  const refs = [...html.matchAll(/(?:href|src|poster)\\s*=\\s*["']([^"'<>]+)["']/gi)].map(m => m[1].trim());
  for (const ref of refs) {
    if (!ref || /^(?:#|data:|javascript:|mailto:|tel:|blob:)/i.test(ref) || /\\$\\{|<|>/i.test(ref)) continue;
    let target;
    try { target = new URL(ref, page); } catch { continue; }
    if (target.origin !== ORIGIN || protectedPath(target.pathname)) continue;
    if (disallowed.some(prefix => prefix !== "/" && (target.pathname === prefix || target.pathname.startsWith(prefix)))) continue;
    if (/^\\/(?:products|s|category)\\//.test(target.pathname)) continue; // Worker-generated marketplace routes.
    const targetFile = localFileFor(target.pathname);
    if (!targetFile) continue; // Extensionless Worker routes are not filesystem paths.
    if (!existsSync(targetFile) || !statSync(targetFile).isFile()) {
      missing.add(target.pathname);
      continue;
    }
    if (/\\.html?$/i.test(targetFile)) queue.push(target.href);
  }
}

console.log("DO SITE AUDIT — read-only, same-origin, local files only");
console.log("Sitemap pages visited: " + visited.size + (queue.length ? " (page cap reached; more links remain)" : ""));
console.log("Unresolved local file references: " + missing.size);
for (const path of [...missing].slice(0, 80)) console.warn("WARN missing local file: " + path);
if (missing.size > 80) console.warn("WARN and " + (missing.size - 80) + " more.");
console.log("PASS audit completed without external crawling, authentication, or changes to site data.");
