import { readFileSync, existsSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { Script } from "node:vm";
import assert from "node:assert/strict";
import { chromium } from "playwright";

for (const file of ["index.html", "admin.html", "worker.js"]) {
  const source = readFileSync(file, "utf8");
  if (file === "worker.js") {
    new Script(source.replace(/\\bexport\\s+default\\s+/, "const __worker = "), { filename: file });
  } else {
    let count = 0;
    for (const [, attrs, code] of source.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)) {
      if (/application\\/(?:ld\\+)?json/i.test(attrs)) continue;
      new Script(code, { filename: file + " inline script " + (++count) });
    }
  }
}
console.log("PASS JavaScript syntax: worker and inline scripts");

const root = resolve(".");
const mime = { ".css":"text/css", ".gif":"image/gif", ".html":"text/html", ".jpg":"image/jpeg", ".js":"text/javascript", ".png":"image/png", ".svg":"image/svg+xml", ".webp":"image/webp" };
const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const target = resolve(root, "." + pathname);
  if (target !== root && !target.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  const file = target === root || pathname.endsWith("/") ? resolve(target, "index.html") : target;
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
});

let browser;
try {
  await new Promise((ok, fail) => { server.once("error", fail); server.listen(0, "127.0.0.1", ok); });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2sAAAAASUVORK5CYII=", "base64");
  await page.route("**/assets/images/unique1/frame-*.webp", route => {
    if (route.request().method() === "HEAD") return route.fulfill({ status: 200, headers: { "content-type": "image/webp" } });
    return route.fulfill({ status: 200, contentType: "image/png", body: pixel });
  });
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/products") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([
      { id:"browser-test-tee", name:"Browser Test Tee", code:"DO-TEST-001", price:1499, desc:"Browser test product", status:"live", sizes:["S","M","L"], stock_by_size:{S:3,M:2,L:1}, images:["assets/images/3.png"] },
      { id:"do-001", name:"Full-Sleeve T-Shirt", code:"DO-001", price:4999, desc:"T-shirt", status:"live", sizes:["S","M","L","XL","XXL"], stock_by_size:{S:3,M:2,L:1}, images:["assets/images/3.png"] },
      { id:"do-002", name:"Joggers", code:"DO-002", price:9999, desc:"Joggers", status:"live", sizes:["S","M","L","XL","XXL"], stock_by_size:{S:3,M:2,L:1}, images:["assets/images/4.png"] },
      { id:"do-003", name:"Signature Hoodie", code:"DO-003", price:11999, desc:"Hoodie", status:"live", sizes:["S","M","L","XL","XXL"], stock_by_size:{S:3,M:2,L:1}, images:["assets/images/5.png"] }
    ]) });
    if (url.pathname === "/api/membership/plans") return route.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({ upi_id:"test@upi", plans:{m1:{label:"Monthly",price:99},m6:{label:"Six months",price:499},m12:{label:"Annual",price:899}} }) });
    return route.fulfill({ status:401, contentType:"application/json", body:JSON.stringify({ error:"Signed out in test" }) });
  });

  await page.goto("http://127.0.0.1:" + server.address().port + "/", { waitUntil:"networkidle" });
  await page.locator("#enter").click();
  await page.locator("#gate").waitFor({ state:"hidden" });
  await page.locator("#productGrid .card").first().waitFor({ state:"visible" });
  assert.equal(await page.locator("#productGrid .card").count(), 4, "Collection products render");

  await page.locator("#productGrid .card").first().click();
  const size = page.locator("#pSizes button:not([disabled])").first();
  await size.click();
  assert.equal(await size.getAttribute("aria-pressed"), "true", "Product size selection works");
  await page.locator("#pAdd").click();
  assert.equal(await page.locator("#cartCount").textContent(), "1", "Add to cart updates cart count");
  assert.equal(await page.locator("#pDlg").evaluate(d => d.open), false, "Add to cart closes product dialog");
  await page.locator("#productGrid .card").first().click();
  await page.locator("#pDlg [data-close]").click();
  assert.equal(await page.locator("#pDlg").evaluate(d => d.open), false, "Dialog X closes product dialog");

  const quick = page.locator('#do-lookbook .lb-buy[data-pid="do-001"]');
  await quick.locator(".lb-size").selectOption("M");
  await quick.locator(".lb-add").click();
  const cart = JSON.parse(await page.evaluate(() => localStorage.getItem("do-cart")));
  assert.ok(cart.some(line => line.id === "do-001" && line.size === "M"), "DO Uniform ADD TO CART works");
  const joggers = page.locator('#do-lookbook .lb-buy[data-pid="do-002"]');
  await joggers.locator(".lb-size").selectOption("L");
  await joggers.locator(".lb-now").click();
  assert.equal(await page.locator("#cDlg").evaluate(d => d.open), true, "DO Uniform BUY NOW opens existing cart/checkout");
  await page.locator("#cDlg [data-close]").click();
  assert.equal(await page.locator("#cDlg").evaluate(d => d.open), false, "Cart dialog X closes");

  const viewer = page.locator("#uniquePh");
  await page.waitForFunction(() => document.querySelector("#uniquePh img")?.src.includes("frame-01.webp"));
  const before = await viewer.locator("img").getAttribute("src");
  const rect = await viewer.boundingBox();
  await page.mouse.move(rect.x + rect.width * .75, rect.y + rect.height * .5);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * .25, rect.y + rect.height * .5, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(oldSrc => document.querySelector("#uniquePh img")?.src !== oldSrc, before);
  assert.match(await viewer.locator("img").getAttribute("src"), /frame-\\d+\\.webp$/, "Dragging changes the active 360 frame");
  assert.deepEqual(errors, [], "No page or console errors during storefront tests");
  console.log("PASS browser: product render, size selection, cart add, dialog X, DO Uniform quick-buy, and 360° drag on local HTTP server");
} finally {
  if (browser) await browser.close();
  if (server.listening) await new Promise(done => server.close(done));
}
