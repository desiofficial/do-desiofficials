import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { extname, resolve, sep, join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { Script } from "node:vm";
import assert from "node:assert/strict";

function parseJsonc(source, filename) {
  let cleaned = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inString) {
      cleaned += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      cleaned += ch;
    } else if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i++;
      cleaned += "\n";
    } else if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i++;
    } else {
      cleaned += ch;
    }
  }

  let result = "";
  inString = false;
  escaped = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      result += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      result += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (/\s/.test(cleaned[j] || "")) j++;
      if (cleaned[j] === "}" || cleaned[j] === "]") continue;
    }
    result += ch;
  }
  try {
    return JSON.parse(result);
  } catch (error) {
    throw new Error(filename + " is not valid JSONC: " + error.message);
  }
}

function checkInlineScripts(path) {
  const html = readFileSync(path, "utf8");
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (const [, attrs, code] of blocks) {
    if (/application\/(?:ld\+)?json/i.test(attrs)) continue;
    new Script(code, { filename: path + " inline script " + (checked + 1) });
    checked++;
  }
  console.log("PASS " + path + ": " + checked + " inline JavaScript block(s)");
}

const worker = readFileSync("worker.js", "utf8").replace(/\bexport\s+default\s+/, "const __worker = ");
new Script(worker, { filename: "worker.js" });
console.log("PASS worker.js: JavaScript syntax");
assert.ok(worker.includes("product_inventory") && worker.includes("stock_by_size"), "Worker must expose per-size inventory");
assert.ok(worker.includes("Not enough stock for"), "Order creation must reject quantities above available stock");
const adminSource=readFileSync("admin.html","utf8");
assert.ok(adminSource.includes('name="stock_S"') && adminSource.includes('name="stock_One_Size"'), "Admin editor must expose per-size stock fields");
assert.ok(adminSource.includes("body.stock_by_size[size]"), "Admin editor must submit per-size stock to the Worker");

checkInlineScripts("classic/index.html");
checkInlineScripts("index.html");
checkInlineScripts("studio.html");
checkInlineScripts("admin.html");
checkInlineScripts("admin/index.html");


const storefront = readFileSync("classic/index.html", "utf8");
assert.ok(storefront.includes('const $=(s,r=document)=>r.querySelector'), "$ must remain querySelector");
assert.ok(storefront.includes('$$=(s,r=document)=>[...r.querySelectorAll(s)]'), "$$ must remain querySelectorAll");
assert.ok(storefront.includes('$$("a",m).forEach'), "Menu links must use querySelectorAll");
assert.ok(storefront.includes('else if(v===false||v==null)continue;else e.setAttribute(k,v===true?"":v)'), "el() must skip false/null attributes");
assert.ok(storefront.includes('$$("dialog").forEach'), "All dialogs must register close handlers");
assert.ok(storefront.includes('dialog [data-close]'), "Dialog close delegation must be present");
assert.ok(storefront.includes('data-sample="/assets/images/6.jpg"') && storefront.includes('data-sample="/assets/images/7.gif"'), "Both Unique DO sample assets must be wired");
function scanJs(dir){let out=[];for(const entry of readdirSync(dir,{withFileTypes:true})){const p=join(dir,entry.name);if(entry.isDirectory())out=out.concat(scanJs(p));else if(entry.isFile()&&p.endsWith(".js"))out.push(p)}return out}
for(const path of ["classic/index.html","membership.js",...scanJs("assets/js")]){const source=readFileSync(path,"utf8");assert.ok(!/(?<!\$)\$\([^)]*\)\s*\.forEach\s*\(/.test(source),path+" has no direct $().forEach");const re=/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\$\([^)]*\)[\s\S]{0,1200}?\b\1\s*\.forEach\s*\(/;assert.ok(!re.test(source),path+" has no assigned $().forEach")}
const front=readFileSync("index.html","utf8"), frontApp=readFileSync("app.js","utf8");
assert.ok(front.includes('src="store.js"') && front.includes('src="app.js"') && front.includes('src="qr.js"'), "Homepage must be the new DO store front");
assert.ok(!frontApp.includes('"/classic/", "Classic DO store"') && /const MENU = \[[^\n]*"#\/account\/membership"/.test(frontApp), "Main menu must not list the classic store and must offer membership");
assert.ok(front.includes('class="logo-mark"') && front.includes('id="splash"') && readFileSync("styles.css","utf8").includes("img/do-logo-mask.png") && existsSync("img/do-logo-mask.png") && existsSync("img/do-mark-mask.png"), "Header, entry screen and footer must use the uploaded DO logo");
assert.ok(/infinite:\s*\{\s*label:\s*"Join The DO",\s*price:\s*49,\s*lifetime:\s*true/.test(worker) && worker.includes('existing?.membership_level === "infinite"'), "Join The DO must be a ₹49 lifetime plan that never expires");
assert.ok(frontApp.includes('"/api/order/pay"')||readFileSync("store.js","utf8").includes('"/api/order/pay"'), "Store front must submit UTR to the order payment API");
assert.ok(existsSync("store/index.html") && readFileSync("store/index.html","utf8").includes('location.replace("/"'), "Old /store/ links must redirect to the homepage");
console.log("PASS store front: homepage, themed menu without classic store, DO logo, ₹49 Join The DO plan, UPI payment API, /store/ redirect");
console.log("PASS selector regression across storefront, membership and asset scripts");
const mimeTypes = { ".css":"text/css", ".gif":"image/gif", ".html":"text/html", ".jpg":"image/jpeg", ".js":"text/javascript", ".png":"image/png", ".svg":"image/svg+xml" };
const staticCspLine = readFileSync("_headers", "utf8").split("\n").find(line => line.includes("Content-Security-Policy:")) || "";
const staticCsp = staticCspLine.slice(staticCspLine.indexOf(":") + 1).trim();
assert.ok(staticCsp.includes("https://checkout.razorpay.com") && staticCsp.includes("https://api.razorpay.com"), "Browser test server must apply the deployed Razorpay CSP");
const root = resolve(".");
const frameDir=mkdtempSync(join(tmpdir(),"do-unique-frames-"));
const testFrame=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2sAAAAASUVORK5CYII=","base64");
for(let n=1;n<=36;n++)writeFileSync(join(frameDir,"frame-"+String(n).padStart(2,"0")+".webp"),testFrame);
let serveFrames=false;
const server = createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
  const framePrefix="/assets/images/unique1/";
  const frameName=pathname.startsWith(framePrefix)?pathname.slice(framePrefix.length):"";
  if(/^frame-\d{2}\.webp$/.test(frameName)){
    if(!serveFrames){response.writeHead(200,{"X-DO-Frame-Present":"false","Cache-Control":"no-store"}).end();return}
    const frame=join(frameDir,frameName);
    if(!existsSync(frame)){response.writeHead(200,{"X-DO-Frame-Present":"false","Cache-Control":"no-store"}).end();return}
    if(request.method==="HEAD"){response.writeHead(200,{"X-DO-Frame-Present":"true","Cache-Control":"no-store"}).end();return}
    response.writeHead(200,{"Content-Type":"image/png"});
    response.end(readFileSync(frame));return;
  }
  const target = resolve(root, "." + pathname);
  if (target !== root && !target.startsWith(root + sep)) { response.writeHead(403).end("Forbidden"); return; }
  const file = target === root || pathname.endsWith("/") ? resolve(target, "index.html") : target;
  if (!existsSync(file)) { response.writeHead(404).end("Not found"); return; }
  const responseHeaders = { "Content-Type": mimeTypes[extname(file)] || "application/octet-stream" };
  if (pathname === "/") responseHeaders["Content-Security-Policy"] = staticCsp;
  response.writeHead(200, responseHeaders);
  response.end(request.method==="HEAD"?undefined:readFileSync(file));
});

let browser;
try {
  await new Promise((resolveListen, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolveListen); });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  const consoleErrors = [];
  const httpErrors = [];
  page.on("response", response => { if(response.status()>=400)httpErrors.push(response.status()+" "+response.url()) });
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if(url.pathname==="/api/order/lookup")return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({id:"a".repeat(24),status:"processing",payment_status:"paid",expected_amount:1499,created_at:new Date().toISOString(),what_next:"DO is preparing your order."})});
    if(url.pathname==="/api/order"&&route.request().method()==="POST"){
      return route.fulfill({status:201,contentType:"application/json",body:JSON.stringify({id:"b".repeat(24),ts:new Date().toISOString(),total:1499,lines:[],status:"awaiting_payment",upi:{id:"test@example",name:"DO"}})});
    }
    if (url.pathname === "/api/products") return route.fulfill({ status:200, contentType:"application/json", body:JSON.stringify([
      { id:"browser-test-tee", name:"Browser Test Tee", code:"DO-TEST-001", price:1499, desc:"Headless storefront test product", status:"live", sizes:["S","M","L"], stock_by_size:{S:3,M:2,L:1}, images:["assets/images/3.png"] },
      { id:"do-001", name:"Full-Sleeve T-Shirt", code:"DO-001", price:4999, status:"live", sizes:["S","M","L","XL","XXL"], images:["assets/images/3.png"] },
      { id:"do-002", name:"Joggers", code:"DO-002", price:9999, status:"live", sizes:["S","M","L","XL","XXL"], images:["assets/images/4.png"] },
      { id:"do-003", name:"Signature Hoodie", code:"DO-003", price:11999, status:"live", sizes:["S","M","L","XL","XXL"], images:["assets/images/5.png"] }
    ]) });
    if (url.pathname === "/api/membership/plans") return route.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({ plans:{m1:{label:"Monthly",price:99},m6:{label:"Six months",price:499},m12:{label:"Annual",price:899}} }) });
    return route.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({authenticated:false,user:null}) });
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/classic/", { waitUntil:"networkidle" });
  await page.evaluate(()=>{CONFIG.WHATSAPP="919000000000"});
  await page.locator("#enter").click();
  await page.locator("#gate").waitFor({ state:"hidden" });
  await page.locator('#trackOrderForm input[name="order_id"]').fill("a".repeat(24));
  await page.locator('#trackOrderForm input[name="phone_last4"]').fill("1234");
  await page.locator("#trackOrderForm button[type=submit]").click();
  await page.locator("#trackOrderResult").waitFor({state:"visible"});
  assert.match(await page.locator("#trackOrderResult").textContent(),/preparing your order/i,"Public tracking must show what happens next");
  assert.match(await page.locator("#trackOrderResult a").getAttribute("href"),/wa\.me\/919000000000/,"Tracking should offer WhatsApp when configured");
  await page.locator("#productGrid .card").first().waitFor({ state:"visible" });
  assert.equal(await page.locator("#productGrid .card").count(), 4, "Collection grid must render all API products");
  await page.locator("#productGrid .card").first().click();
  const availableSize = page.locator("#pSizes button:not([disabled])").first();
  await availableSize.click();
  assert.equal(await availableSize.getAttribute("aria-pressed"), "true", "A size must become selected");
  await page.locator("#pAdd").click();
  assert.equal(await page.locator("#cartCount").textContent(), "1", "Adding the product must update the cart badge");
  assert.equal(await page.locator("#pDlg").evaluate(dialog => dialog.open), false, "Adding to cart must close the product dialog");
  await page.locator("#cartBtn").click();
  assert.equal(await page.locator("#cDlg").evaluate(dialog => dialog.open), true, "Header cart control must open the cart");
  await page.locator("#cDlg [data-close]").click();
  assert.equal(await page.locator("#cDlg").evaluate(dialog => dialog.open), false, "Cart close control must close the cart");
  await page.locator("#dockCart").click();
  assert.equal(await page.locator("#cDlg").evaluate(dialog => dialog.open), true, "Bottom dock cart control must open the cart");
  await page.locator("#cDlg [data-close]").click();
  assert.equal(await page.locator("#cDlg").evaluate(dialog => dialog.open), false, "Bottom dock cart close control must close the cart");
  await page.locator("#acctBtn").click();
  assert.equal(await page.locator("#aDlg").evaluate(dialog => dialog.open), true, "Account control must open the account dialog");
  await page.locator("#aDlg [data-close]").click();
  assert.equal(await page.locator("#aDlg").evaluate(dialog => dialog.open), false, "Account close control must close the account dialog");
  await page.evaluate(()=>DOMembership.openAuth("signup"));
  await page.locator(".dm-dlg .dm-x").waitFor({state:"visible"});
  await page.locator(".dm-dlg .dm-x").click();
  await page.locator(".dm-dlg").waitFor({state:"detached"});
  assert.equal(await page.locator(".dm-dlg").count(), 0, "Dynamically created YOUR DO ID panel must close and be removed");
  for (const selector of ["#pDlg","#cDlg","#payDlg","#aDlg"]) {
    const dialog=page.locator(selector);
    await dialog.evaluate(node=>node.showModal());
    await dialog.locator("[data-close]").click();
    assert.equal(await dialog.evaluate(node=>node.open),false,selector+" close button must close its dialog");
  }
  // DO Uniform direct-purchase controls: inventory remains database-driven.
  for (const pid of ["do-001","do-002","do-003"]) {
    const box=page.locator('#do-lookbook .lb-buy[data-pid="'+pid+'"]');
    assert.equal(await box.locator(".lb-sold").textContent(),"SOLD OUT",pid+" must show SOLD OUT without inventory");
    assert.equal(await box.locator(".lb-size").isVisible(),false,pid+" size selector must be hidden without inventory");
    assert.equal(await box.locator(".lb-actions button:visible").count(),0,pid+" purchase buttons must be hidden without inventory");
  }
  await page.evaluate(()=>{
    for(const pid of ["do-001","do-002","do-003"]){
      const p=PRODUCTS.find(x=>x.id===pid);
      p.stock_by_size={S:3,M:3,L:3,XL:0,XXL:3};
    }
    renderLookbookBuy();
  });
  const teeBuy=page.locator('#do-lookbook .lb-buy[data-pid="do-001"]');
  await teeBuy.locator(".lb-add").click();
  assert.equal(await page.locator("#toast").textContent(),"Select a size first.","ADD TO CART without a size must show the selection toast");
  await teeBuy.locator(".lb-size").selectOption("M");
  await teeBuy.locator(".lb-add").click();
  const savedCart=JSON.parse(await page.evaluate(()=>localStorage.getItem("do-cart")));
  assert.ok(savedCart.some(line=>line.id==="do-001"&&line.size==="M"&&line.qty===1),"T-shirt M must be added to cart");
  const joggerBuy=page.locator('#do-lookbook .lb-buy[data-pid="do-002"]');
  await joggerBuy.locator(".lb-size").selectOption("L");
  await joggerBuy.locator(".lb-now").click();
  assert.equal(await page.locator("#cDlg").evaluate(dialog=>dialog.open),true,"BUY NOW must open direct checkout");
  assert.equal(await page.locator("#cDlg .dhead h3").textContent(),"DIRECT CHECKOUT","Direct checkout heading must be shown");
  assert.equal(await page.locator("#cTotal").textContent(),"₹9,999","Joggers direct checkout total must be ₹9,999");
  await page.locator("#cDlg [data-close]").click();
  assert.equal(await page.locator("#cDlg").evaluate(dialog=>dialog.open),false,"Direct checkout close control must close the dialog");
  await page.locator("#productGrid .do-mix-add").first().click();
  assert.match(await page.locator("#doMixStatus").textContent(),/1 of 4 pieces selected/,"Collection ADD TO MIX must still work");
  await page.locator("#unique .unique-samples [data-sample]").nth(1).click();
  assert.equal(await page.locator("#uniqueCaption").textContent(), "SAMPLE 02 · NEON TRIM TECH SHELL", "Unique DO sample switch must update caption");
  assert.ok((await page.locator("#uniquePh img").getAttribute("src")).endsWith("assets/images/7.gif"), "Sample 02 must use the animated image");
  await page.locator("#unique .unique-samples [data-sample]").first().click();
  assert.equal(await page.locator("#unique360Status strong").textContent(), "360° COMING SOON", "Missing frames must show the honest fallback");
  assert.equal(await page.locator("#uniquePh img").count(), 1, "Fallback photo remains visible without turntable frames");
  serveFrames=true;
  await page.reload({waitUntil:"load"});
  await page.waitForFunction(() => document.querySelector("#uniquePh img")?.src.includes("frame-"));
  await page.waitForFunction(() => document.querySelector("#unique360Status")?.hidden === true);
  const viewerBox=await page.locator("#uniquePh").boundingBox();
  await page.mouse.move(viewerBox.x+viewerBox.width*.75,viewerBox.y+viewerBox.height*.5);
  await page.mouse.down();
  const beforeFrame=await page.evaluate(()=>uniqueFrameIndex);
  await page.mouse.move(viewerBox.x+viewerBox.width*.25,viewerBox.y+viewerBox.height*.5,{steps:8});
  await page.mouse.up();
  await page.waitForFunction(previous=>uniqueFrameIndex!==previous,beforeFrame);
  assert.notEqual(await page.evaluate(()=>uniqueFrameIndex),beforeFrame,"Dragging must change the 360 frame index over local HTTP");
  // Reset to a known in-stock product so the offline checkout test is independent of earlier cart cases.
  await page.evaluate(()=>{cart=[{id:"browser-test-tee",size:"S",qty:1}];saveCart()});
  // If the order API is unreachable, checkout must not create or label a local order as confirmed.
  await page.locator("#cartBtn").click();
  await page.locator('#checkoutForm input[name="name"]').fill("Test Customer");
  await page.locator('#checkoutForm input[name="phone"]').fill("9876543210");
  await page.locator('#checkoutForm input[name="pin"]').fill("302001");
  await page.locator('#checkoutForm textarea[name="address"]').fill("123 Test Street, Jaipur");
  // Simulate an unreachable API at the fetch boundary without emitting browser network-console noise.
  await page.evaluate(()=>{
    const realFetch=window.fetch.bind(window);
    window.fetch=(input,init={})=>{
      const requestUrl=new URL(typeof input==="string"?input:input.url,location.href);
      if(requestUrl.pathname==="/api/order"&&init.method==="POST")return Promise.reject(new TypeError("Failed to fetch"));
      return realFetch(input,init);
    };
  });
  await page.locator('#checkoutForm button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector("#toast")?.textContent.includes("NOT placed"));
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("do-orders")||"[]").some(o=>o.offline)),false,"Offline fallback must not save a fake manual order");
  assert.deepEqual(pageErrors, [], "The storefront must not raise uncaught page errors");
  assert.deepEqual(consoleErrors, [], "The storefront must not write browser console errors");

  // Main storefront Razorpay flow: flat create response, server verification, and deployed CSP.
  const payPage = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const paymentCspErrors = [];
  let razorpayVerifyCalled = false;
  payPage.on("console", message => {
    if (message.type() === "error" && /content security policy|refused to load/i.test(message.text())) paymentCspErrors.push(message.text());
  });
  payPage.on("pageerror", error => paymentCspErrors.push(error.message));
  await payPage.addInitScript(() => {
    localStorage.setItem("do-orders", JSON.stringify([{
      id: "c".repeat(24), ts: new Date().toISOString(), total: 1499,
      lines: [{ name: "Payment Test Tee", size: "M", qty: 1, price: 1499 }],
      status: "awaiting_payment", hold_minutes: 120,
      upi: { id: "manual-fallback@example", name: "DO" }, live: true
    }]));
    location.hash = "#/order/" + "c".repeat(24);
  });
  await payPage.route("https://checkout.razorpay.com/**", route => route.fulfill({
    status: 200, contentType: "application/javascript",
    body: "window.Razorpay = function(options) { this.on = function() {}; this.open = function() { Promise.resolve().then(function() { options.handler({ razorpay_order_id: 'order_teststub', razorpay_payment_id: 'pay_teststub', razorpay_signature: 'a'.repeat(64) }); }); }; };"
  }));
  await payPage.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/products") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ products: [] }) });
    if (url.pathname === "/api/checkout-config") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ razorpay_enabled: true, razorpay_key_id: "public_key_stub", upi_ready: true, order_hold_minutes: 120 }) });
    if (url.pathname === "/api/order/" + "c".repeat(24)) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "c".repeat(24), status: razorpayVerifyCalled ? "processing" : "awaiting_payment", payment_status: razorpayVerifyCalled ? "paid" : "pending", ts: new Date().toISOString(), hold_minutes: 120 }) });
    if (url.pathname === "/api/order/razorpay/create") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ key_id: "public_key_stub", razorpay_order_id: "order_teststub", amount: 149900, currency: "INR", name: "DESI OFFICIALS", description: "DO order test", prefill: {}, theme: { color: "#b8ff24" } }) });
    if (url.pathname === "/api/order/razorpay/verify") {
      razorpayVerifyCalled = true;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, status: "processing", payment_status: "paid" }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: false, user: null }) });
  });
  await payPage.goto("http://127.0.0.1:" + server.address().port + "/", { waitUntil: "networkidle" });
  await payPage.locator("#rzpBtn").waitFor({ state: "visible" });
  assert.equal(await payPage.locator('a[href="https://razorpay.me/@dodesiofficials"]').count(), 1, "Razorpay.me manual fallback must be present");
  await payPage.locator("details.manual-upi summary").click();
  assert.match(await payPage.locator("details.manual-upi a").getAttribute("href"), /^upi:\/\/pay\?/, "Personal UPI intent must be inside the labelled manual fallback");
  await payPage.locator("#rzpBtn").click();
  await payPage.getByText("Paid · processing", { exact: true }).waitFor({ state: "visible" });
  assert.equal(razorpayVerifyCalled, true, "Razorpay success handler must call server-side verification");
  assert.deepEqual(paymentCspErrors, [], "Main checkout must not emit CSP errors");
  await payPage.close();
  console.log("PASS main storefront Razorpay: Standard Checkout, flat create response, server verification, manual fallbacks and CSP");

  console.log("PASS headless storefront: products, size selection, cart, header/dock controls, account and dialog close controls, Unique DO fallback and samples, no page or console errors");
} finally {
  if (browser) await browser.close();
  if (server.listening) await new Promise(resolveClose => server.close(resolveClose));
  rmSync(frameDir,{recursive:true,force:true});
}

assert.ok(storefront.includes('toast("Select a size first.",true)'), "DO Uniform must prompt for a size");
assert.ok(readFileSync("assets/js/storefront-experience.js","utf8").includes('cart?.addEventListener("click",()=>mainCart?.click())'), "Bottom dock cart must use the existing shared cart handler");
assert.ok(storefront.includes('$("#cartBtn").onclick=openCart'), "Header cart must open the cart");
assert.ok(storefront.includes('$("#cDlg .dhead h3").textContent="DIRECT CHECKOUT"'), "BUY NOW must open direct checkout");
assert.ok(storefront.includes("const sourceLines=directCheckoutItems||cart"), "Direct checkout must submit its selected line");
console.log("PASS storefront contracts: direct checkout, cart entry points and size prompt");

/* Payment hardening contracts: source-level checks plus 390px browser coverage above. */
const paymentMigration=readFileSync("migrations/0005_payments_hardening.sql","utf8");
const membershipSource=readFileSync("membership.js","utf8");
assert.ok(worker.includes("UPDATE product_inventory") && worker.includes("SET stock = stock - ?") && worker.includes("stock >= ?"),"Order creation must conditionally reserve stock");
assert.ok(worker.includes("stock_reservation_guard") && worker.includes("await env.DB.batch(statements)"),"Stock reservation and order writes must share an atomic D1 batch");
assert.ok(!worker.includes('DELETE FROM product_inventory WHERE product_id = ?'),"Inventory edits must not delete rows holding order reservations");
assert.ok(worker.includes("stock_released_at IS NULL") && worker.includes("stock_released_at = ?"),"Stock release must be guarded against double restoration");
assert.ok(paymentMigration.includes("DEFAULT 'legacy-not-reserved'") && worker.includes("stock_released_at = 'legacy-not-reserved'"),"Pre-migration orders must not restore stock they never reserved");
assert.ok(paymentMigration.includes("stock_reservation_guard: Not enough stock") && paymentMigration.includes("order_open_limit_guard: maximum three open unpaid orders"),"Reservation and phone-limit guards must return identifiable constraint errors");
assert.ok(worker.includes("payment_reference IS NULL") && worker.includes("datetime(created_at, '+' || COALESCE(hold_minutes, 1440) || ' minutes') < datetime(?)"),"Expiry must target only stale orders without a submitted UTR using each order's stored hold");
assert.ok(worker.includes("async scheduled(") && worker.includes("expireStaleStoreOrders"),"Worker scheduled handler must run order expiry");
assert.ok(worker.includes("order_status === \"cancelled\"") && worker.includes("Only active orders with a submitted UTR can be verified"),"Cancelled orders must not be verified");
assert.ok(worker.includes("paid order can only be cancelled with an explicit refund note"),"Paid-order cancellation must require a refund note");
assert.ok(worker.includes("verified_by = ?") && worker.includes("decided_at = ?") && worker.includes("reject_reason"),"Admin decision audit fields must be written");
assert.ok(worker.includes("normalizeUPIReference") && worker.includes("/^\\d{12}$/"),"Store and membership must share the 12-digit UTR validator");
assert.ok(worker.includes("payment_references") && paymentMigration.includes("utr TEXT PRIMARY KEY"),"Store and membership UTRs must share a unique reference registry");
assert.ok(worker.includes("getOrderHoldMinutes") && worker.includes("ORDER_HOLD_MINUTES") && worker.includes("const holdMinutes = getOrderHoldMinutes(env)") && worker.includes("COALESCE(hold_minutes, 1440)") && worker.includes(": 120;"),"New store orders must record the configured hold while existing orders retain their legacy hold");
assert.ok(worker.includes("payment_app = ?") && worker.includes("payment_time = ?") && worker.includes("payer_last4 = ?"),"Optional UPI reconciliation details must be stored with the submitted UTR");
assert.ok(readFileSync("migrations/0006_store_payment_metadata.sql","utf8").includes("ADD COLUMN payment_app") && readFileSync("migrations/0006_store_payment_metadata.sql","utf8").includes("DEFAULT 1440"),"Store payment metadata migration must preserve old 24-hour holds and add payment details");
assert.ok(worker.includes("getManualUPIPaymentDetails") && worker.includes("paymentReferenceInsertStatement") && readFileSync("classic/index.html","utf8").includes("buildUPIPaymentIntent"),"UPI adapter functions must isolate payment handoff and reference registration");
assert.ok(worker.includes("rateLimitRequest") && worker.includes("RATE_LIMITER") && worker.includes("rate_limit_events"),"IP rate limiting must support Cloudflare binding and D1 fallback");
assert.ok(worker.includes("Too many order attempts") && worker.includes("Too many payment submissions") && worker.includes("}, 429)"),"Abuse controls must return friendly 429 responses");
assert.ok(worker.includes("WHERE product_id = ? AND size = ? AND stock >= ?") && worker.includes("stock_reservation_guard"),"Two concurrent orders for the final unit must be serialized by the conditional decrement and transaction guard");
assert.ok(worker.includes('payment_status !== "submitted" || !order.payment_reference'),"Admin verification must require a submitted UTR");
assert.ok(worker.includes("verifyTurnstileIfEnabled") && worker.includes("TURNSTILE_SECRET"),"Turnstile must be optional and secret-gated");
assert.ok(worker.includes("phone_last4") && worker.includes("substr(customer_phone, -4)"),"Public order lookup must require matching phone last four");
assert.ok(worker.includes("ADMIN_EMAILS") && !worker.includes("const ADMIN_EMAILS = ["),"Admin allowlist must come from environment, not source");
assert.ok(!worker.includes("/api/db-check"),"Database introspection endpoint must be removed");
assert.ok(worker.includes("Content-Security-Policy") && worker.includes("X-Content-Type-Options") && worker.includes("X-Frame-Options") && worker.includes("Referrer-Policy") && worker.includes("Permissions-Policy"),"All Worker responses must receive security headers");
assert.ok(readFileSync("_headers","utf8").includes("Content-Security-Policy") && readFileSync("_headers","utf8").includes("X-Frame-Options"),"Static assets must receive security headers through the Cloudflare _headers file");
assert.ok(worker.includes("HttpOnly; Secure; SameSite=Lax"),"Session cookies must remain HttpOnly, Secure and SameSite");
assert.ok(!/UPI_ID\s*:\s*["'][^"']+/.test(readFileSync("classic/index.html","utf8")),"UPI address must not be hardcoded in static source");
assert.ok(!/"UPI_ID"\s*:/.test(readFileSync("wrangler.jsonc","utf8")),"UPI_ID must be supplied from Cloudflare secrets, not Wrangler source");
assert.ok(readFileSync("admin.html","utf8").includes("Match UTR + exact amount + credit time"),"Admin payment checklist must be visible");
assert.ok(readFileSync("admin/index.html","utf8").includes("Copy UTR"),"Admin index must include copyable UTR");
assert.ok(membershipSource.includes("COPY UPI ID") && membershipSource.includes("submitButton.disabled") && membershipSource.includes("[0-9]{12}"),"Membership payment must share the 12-digit UTR UI and avoid duplicate submits");
assert.ok(readFileSync("classic/index.html","utf8").includes("Ordering temporarily unavailable — your order was NOT placed"),"Offline checkout must clearly state that no order was placed");
const wranglerPaymentConfig=parseJsonc(readFileSync("wrangler.jsonc","utf8"),"wrangler.jsonc");
assert.ok(wranglerPaymentConfig.triggers?.crons?.includes("0 * * * *"),"Hourly order expiry cron must be configured");
assert.equal(String(wranglerPaymentConfig.vars?.ORDER_HOLD_MINUTES),"120","Default store order hold must be 120 minutes");
console.log("PASS payment hardening contracts: reservations, expiry, state machine, rate limits, UTR uniqueness, admin review, tracking and security");
assert.ok(worker.includes("async function createRazorpayOrder") && worker.includes("async function verifyRazorpayPayment"), "Razorpay order creation and verification endpoints must exist");
assert.ok(worker.includes("crypto.subtle.verify") && worker.includes("payment?.status !== \"captured\"") && worker.includes("payment?.order_id !== razorpayOrderId"), "Razorpay HMAC, captured status and order association must be verified server-side");
assert.ok(worker.includes("RAZORPAY_KEY_SECRET") && worker.includes("/api/order/razorpay/create") && worker.includes("/api/order/razorpay/verify"), "Razorpay secrets and routes must remain server-side");
assert.ok(readFileSync("classic/index.html","utf8").includes("PAY SECURELY · UPI / CARD / NETBANKING") && readFileSync("classic/index.html","utf8").includes("loadRazorpay"), "Store checkout must offer Razorpay Standard Checkout");

const mainAppSource = readFileSync("app.js", "utf8");
const storeLayerSource = readFileSync("store.js", "utf8");
const checkoutHeaders = readFileSync("_headers", "utf8");
new Script(mainAppSource, { filename: "app.js" });
new Script(storeLayerSource, { filename: "store.js" });
assert.ok(mainAppSource.includes("S.razorpayCreate(o.id)") && mainAppSource.includes("S.razorpayVerify(o.id, resp)"), "Main storefront must create and server-verify Razorpay payments");
assert.ok(mainAppSource.includes("Pay via Razorpay.me") && mainAppSource.includes("Manual UPI fallback"), "Main storefront must show Razorpay.me and clearly label personal UPI as manual fallback");
assert.ok(storeLayerSource.includes("async razorpayCreate(id)") && storeLayerSource.includes("async razorpayVerify(id, resp)"), "Store adapter must expose Razorpay create and verify methods");
assert.ok(checkoutHeaders.includes("script-src") && checkoutHeaders.includes("https://checkout.razorpay.com") && checkoutHeaders.includes("https://api.razorpay.com"), "Static CSP must allow Razorpay checkout resources");
assert.ok(!mainAppSource.includes("const DO_UPI_ID") && !readFileSync("classic/index.html", "utf8").includes("const DO_UPI_ID"), "Personal UPI identifier must not be hardcoded in frontend text");
assert.ok(!mainAppSource.includes("localhost") && !worker.includes("localhost"), "Production storefront and Worker must not hardcode localhost API URLs");
const trackedPaymentFiles = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
assert.ok(!trackedPaymentFiles.some(path => path.split("/").some(part => part === ".env" || part.startsWith(".env.") || part === ".dev.vars" || part.startsWith(".dev.vars."))), "No environment secret file may be tracked");
for (const path of trackedPaymentFiles) {
  const bytes = readFileSync(path);
  if (bytes.includes(0)) continue;
  const source = bytes.toString("utf8");
  assert.ok(!/rzp_test_[A-Za-z0-9]{10,}/.test(source) && !/rzp_live_[A-Za-z0-9]{10,}/.test(source), "No complete Razorpay key may be committed: " + path);
  assert.ok(!/RAZORPAY_KEY_SECRET\s*[:=]\s*["'][^"']{12,}["']/.test(source), "No Razorpay secret value may be committed: " + path);
}


const config = parseJsonc(readFileSync("wrangler.jsonc", "utf8"), "wrangler.jsonc");
assert.ok(worker.includes("X-DO-Frame-Present") && worker.includes("env.ASSETS.fetch(request)"), "Worker must probe frame assets without browser-side 404s");
assert.ok(config.assets?.run_worker_first?.includes("/assets/images/unique1/*"), "Unique DO frame HEAD probes must run through the Worker asset binding");
const migrationConfig = parseJsonc(
  readFileSync("wrangler.preview-migrations.jsonc", "utf8"),
  "wrangler.preview-migrations.jsonc"
);
const productionDb = config.d1_databases?.find(db => db.binding === "DB");
const previewDb = config.previews?.d1_databases?.find(db => db.binding === "DB");
const migrationDb = migrationConfig.d1_databases?.find(db => db.binding === "PREVIEW_DB");

assert.ok(productionDb?.database_id, "Production D1 binding is missing");
assert.ok(previewDb?.database_id, "Preview D1 binding is missing");
assert.notEqual(productionDb.database_id, previewDb.database_id, "Preview must not share the production D1 database");
assert.equal(previewDb.database_id, migrationDb?.database_id, "Preview binding and migration config must target the same D1 database");
assert.equal(previewDb.database_name, migrationDb?.database_name, "Preview binding and migration config database names must match");
assert.equal(migrationDb?.migrations_dir, "migrations", "Preview migration directory must be explicit");
console.log("PASS Wrangler configs: isolated Preview D1 and migration target match");

const migrations = readdirSync("migrations").filter(name => /^\d+_.+\.sql$/.test(name)).sort();
assert.ok(migrations.length >= 3, "Expected migrations 0002–0004 were not found");
for (const required of ["0001_base_schema.sql", "0002_store_orders.sql", "0003_product_inventory.sql", "0004_unique_store_payment_reference.sql", "0005_payments_hardening.sql", "0006_store_payment_metadata.sql", "0007_do_ids_and_sellers.sql", "0008_seller_plans_terms.sql", "0009_razorpay_checkout.sql"]) {
  assert.ok(migrations.includes(required), "Missing migration: " + required);
  readFileSync("migrations/" + required, "utf8");
}
console.log("PASS D1 migrations: " + migrations.join(", "));
const baseSchema = readFileSync("migrations/0001_base_schema.sql", "utf8");
assert.ok((baseSchema.match(/CREATE TABLE IF NOT EXISTS/g) || []).length === 18, "0001 must define all 18 captured application tables");
assert.ok((baseSchema.match(/CREATE (?:UNIQUE )?INDEX IF NOT EXISTS/g) || []).length === 12, "0001 must define all 12 captured named indexes");
assert.ok(!/CREATE TABLE IF NOT EXISTS\\s+_cf_KV/i.test(baseSchema), "Cloudflare-managed _cf_KV must not be provisioned by an application migration");
const previewSeed = readFileSync("seed-preview.sql", "utf8");
assert.ok(previewSeed.includes("[TEST] Full-Sleeve T-Shirt") && previewSeed.includes("[TEST] Joggers") && previewSeed.includes("[TEST] Signature Hoodie"), "Preview seed must use visibly labelled TEST products");
assert.ok(previewSeed.includes("'do-001'") && previewSeed.includes("'do-002'") && previewSeed.includes("'do-003'"), "Preview seed must match fallback catalogue IDs");
const seedRunner = readFileSync("scripts/seed-preview.mjs", "utf8");
assert.ok(seedRunner.includes("do-desiofficials-test") && seedRunner.includes("wrangler.preview-migrations.jsonc") && seedRunner.includes("SAFETY STOP"), "Preview seed runner must enforce its database target");
execFileSync("python3", ["scripts/test-migrations.py"], { stdio: "inherit" });


const ignore = readFileSync(".assetsignore", "utf8");
for (const entry of ["node_modules/", ".github/", "scripts/", "migrations/", "package.json", "wrangler*.jsonc", "*.sql"]) {
  assert.ok(ignore.split(/\r?\n/).includes(entry), "Static asset ignore rule missing: " + entry);
}
console.log("PASS asset exclusions: build files and database migrations are not published as site assets");

// Regression suite updated for the public tracking test after the welcome gate.

/* Admin-only studio, Sell on DO seller hub, DO2026 IDs and Unique DO 7.gif bid stage. */
for (const p of ["/studio", "/studio.html", "/studio/", "/store/admin", "/store/admin.html"]) {
  assert.ok(config.assets?.run_worker_first?.includes(p), "Studio path must run through the Worker gate: " + p);
}
assert.ok(worker.includes("STUDIO_PATHS.has(path)") && worker.includes("return studioGate(request, env)") && worker.includes('"/admin/?next=studio"'), "Studio must be gated server-side for admins only");
assert.ok(!front.includes("Admin studio") && front.includes('href="/seller.html"'), "Footer must not advertise the admin studio and must link Sell on DO");
assert.ok(frontApp.includes('"/seller.html", "Sell on DO"'), "Menu must offer Sell on DO");
assert.ok(readFileSync("studio.js","utf8").includes('location.replace("/admin/?next=studio")'), "Studio must also check admin role in the browser");
assert.ok(worker.includes('MEMBER_ID_PREFIX = "DO2026-"') && worker.includes("do_sequences") && worker.includes("member_id_history"), "DO IDs must be sequential DO2026-N with history kept");
for (const f of ["seller.html", "seller.js", "seller.css", "img/unique-do.webp", "img/unique-do-poster.webp", "migrations/0007_do_ids_and_sellers.sql", "migrations/0008_seller_plans_terms.sql", "terms.html"]) assert.ok(existsSync(f), "Missing " + f);
{
  const w = readFileSync("worker.js", "utf8");
  assert.ok(w.includes('function doUpiId(env) { return String(env.UPI_ID || "").trim(); }') && !w.includes("const DO_UPI_ID"), "Manual UPI ID must come only from the Cloudflare secret, never source");
  assert.ok(w.includes('const mode = String(env.RAZORPAY_MODE || "").trim().toLowerCase()') && w.includes('mode === "test" ? "rzp_test_"') && w.includes('mode === "live" ? "rzp_live_"'), "Razorpay key mode must match the configured test/live environment");
  assert.ok(w.includes('const rupees = Number(order.total_amount)') && w.includes('const amount = rupees * 100') && w.includes('Number.isSafeInteger(rupees)'), "Razorpay amount must be validated from the server order in rupees and converted to paise");
  assert.ok(w.includes('upi: doUpiId(env) ? getManualUPIPaymentDetails(env, total, "DO ORDER " + id) : null'), "Order creation must not depend on manual UPI being configured");
  assert.ok(w.includes('https://checkout.razorpay.com') && w.includes('https://api.razorpay.com') && w.includes('https://lumberjack.razorpay.com'), "Worker CSP must allow Razorpay Checkout and API traffic");
  assert.ok(w.includes('path === "/api/order/razorpay/create" && method === "POST"') && w.includes('path === "/api/order/razorpay/verify" && method === "POST"') && w.includes('if (!checkOrigin(request))'), "Razorpay API routes must enforce same-origin POST requests");
  assert.match(w, /seller_m1: \{[^}]*price: 999/, "DO Seller plan must be ₹999");
  assert.ok(w.includes("api\\/shops") && w.includes("TERMS_REQUIRED_ERROR"), "Seller shops and terms enforcement must exist");
  for (const f of ["store.js", "membership.js", "seller.js"]) assert.ok(readFileSync(f, "utf8").includes("accept_terms"), f + " must send accept_terms");
  assert.ok(readFileSync("terms.html", "utf8").includes("Rakesh Kumar"), "Terms must name the owner");
}
assert.ok(frontApp.includes("img/unique-do.webp") && frontApp.includes("/assets/images/7.gif") && readFileSync("store.js","utf8").includes('"/api/bids"'), "Unique DO bid stage must use 7.gif and place bids in-store");
assert.ok(worker.includes('"/api/admin/sellers"') && adminSource.includes("loadSellers") && readFileSync("admin/index.html","utf8").includes("loadSellers"), "Admin panels must review sellers and listings");
assert.ok(readFileSync("seller.html","utf8").includes('src="/seller.js"') || readFileSync("seller.html","utf8").includes('src="seller.js"'), "Seller hub must load seller.js");
console.log("PASS seller hub: admin-only studio gate, Sell on DO menu, DO2026 IDs, seller/listing review, 7.gif bid stage");
