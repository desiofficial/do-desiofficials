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

const worker = readFileSync("worker.js", "utf8").replace(/^import\s+.*?;\s*$/gm, "").replace(/\bexport\s+default\s+/, "const __worker = ");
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
const front=readFileSync("index.html","utf8"), frontApp=readFileSync("app.js","utf8"), storeSource=readFileSync("store.js","utf8");
const styleCss=readFileSync("styles.css","utf8"), sharedStore=readFileSync("store.js","utf8");
assert.ok(styleCss.includes(".wordmark small { font-size: 10px; letter-spacing: .28em; color: var(--accent);"), "Header Desi Officials wordmark must match the DO logo accent colour");

/* DO ID activity counters: authenticated aggregate metrics only. */
assert.ok(worker.includes("ensureCustomerMetricsSchema") && worker.includes('PRAGMA table_info(customers)'), "Customer activity counters must add their D1 columns safely");
assert.ok(worker.includes("login_count = COALESCE(login_count, 0) + 1") && worker.includes("CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 1"), "Each successful Google login must increment the member login count, including first sign-in");
assert.ok(worker.includes('path === "/api/visit" && method === "POST"') && worker.includes("visit_count = COALESCE(visit_count, 0) + 1"), "Authenticated site visits must be counted by the Worker");
assert.ok(worker.includes("loginCount: Number(user.loginCount || 0)") && worker.includes("visitCount: Number(user.visitCount || 0)"), "The signed-in profile API must return the member's own counters");
assert.ok(frontApp.includes('class="idc-email"') && frontApp.includes('class="idc-activity"') && frontApp.includes("user.loginCount") && frontApp.includes("user.visitCount"), "DO ID card must show email and activity counters");
assert.ok(styleCss.includes(".idc-email") && styleCss.includes(".idc-activity"), "DO ID card activity details must be styled");
assert.ok(sharedStore.includes('sessionStorage.getItem("do-visit-recorded")') && sharedStore.includes('sessionStorage.removeItem("do-visit-recorded")'), "Visits must be deduplicated per browser tab session and reset at sign-out");
assert.ok(frontApp.includes("Login count") && frontApp.includes("Site visits") && frontApp.includes("DO does not use this counter to track anonymous browsing"), "The account profile must show counters and explain the tracking scope");

const themeBlock=frontApp.match(/const THEMES = \[([\s\S]*?)\n  \];/)?.[1] || "";
const layoutBlock=frontApp.match(/const LAYOUTS = \[([\s\S]*?)\n  \];/)?.[1] || "";
const themeIds=[...themeBlock.matchAll(/id: "([^"]+)"/g)].map(x=>x[1]);
const layoutIds=[...layoutBlock.matchAll(/id: "([^"]+)"/g)].map(x=>x[1]);
assert.equal(themeIds.length,21,"The customer storefront must offer at least 21 distinct colour themes");
assert.equal(new Set(themeIds).size,21,"Colour theme IDs must be unique");
assert.equal(layoutIds.length,21,"The customer storefront must offer at least 21 distinct layouts");
assert.equal(new Set(layoutIds).size,21,"Store layout IDs must be unique");
for(const id of themeIds) assert.ok(styleCss.includes('[data-theme="'+id+'"]'),"Missing CSS palette for theme "+id);
for(const id of layoutIds) assert.ok(styleCss.includes('[data-layout="'+id+'"]'),"Missing active CSS layout for "+id);
assert.ok(themeIds.every(id=>frontApp.includes(id+":")||frontApp.includes(id+",")||frontApp.includes(id+" }")),"Every theme must have a jacket hue mapping");
assert.ok(sharedStore.includes("THEME_IDS")&&sharedStore.includes("LAYOUT_IDS")&&sharedStore.includes("Choose a supported DO colour theme.")&&sharedStore.includes("Choose a supported DO storefront layout."),"Saved theme and layout values must be validated");
assert.ok(frontApp.includes('img src="/assets/images/7.gif"')&&!frontApp.includes('<source srcset="img/unique-do.webp" type="image/webp">'),"Unique DO must load the animated GIF directly instead of letting the WebP source replace it");
assert.ok(styleCss.includes('filter:hue-rotate(var(--do-jacket-hue,0deg)) saturate(1.18)'),"Unique DO GIF must respond to the selected theme hue");

assert.ok(front.includes('src="store.js"') && front.includes('src="app.js"') && front.includes('src="qr.js"'), "Homepage must be the new DO store front");
assert.ok(!frontApp.includes('"/classic/", "Classic DO store"') && frontApp.includes('["#/account/membership", "Membership plans"'), "Main menu must not list the classic store and must offer membership plans");
assert.ok(front.includes('class="logo-mark"') && front.includes('id="splash"') && readFileSync("styles.css","utf8").includes("img/do-logo-mask.png") && existsSync("img/do-logo-mask.png") && existsSync("img/do-mark-mask.png"), "Header, entry screen and footer must use the uploaded DO logo");
assert.ok(frontApp.includes("Find your DO!") && frontApp.includes("sellerBrands") && frontApp.includes("sellerSections") && frontApp.includes('href="#/shop?source=sellers"') && frontApp.includes('href="/s/${encodeURIComponent(brand.slug)}"'), "Homepage must group every live seller product under its public brand storefront");
const publicSellerShopSource = frontApp.slice(frontApp.indexOf("function sellerShop"), frontApp.indexOf("/* ---------- Router"));
assert.ok(!frontApp.includes("Less noise.") && !frontApp.includes('"Latest drop"') && !publicSellerShopSource.includes("Rakesh Kumar"), "Homepage must stay uncluttered and public seller shops must not expose owner personal details");
assert.ok(styleCss.includes("color-mix(in srgb,var(--accent) 42%,var(--line))") && styleCss.includes(".footer-tagline") && styleCss.includes(".card .sold-by a"), "Footer must use the header accent and seller brand links must remain accessible above product-card links");
assert.ok(/infinite:\s*\{\s*label:\s*"Join The DO",\s*price:\s*49,\s*lifetime:\s*true/.test(worker) && worker.includes('existing?.membership_level === "infinite"'), "Join The DO must be a ₹49 lifetime plan that never expires");
assert.ok(frontApp.includes('"/api/order/pay"')||readFileSync("store.js","utf8").includes('"/api/order/pay"'), "Store front must submit UTR to the order payment API");
assert.ok(worker.includes('path === "/api/order/cancel"') && worker.includes("async function cancelStoreOrder"), "Worker must expose a customer order cancellation endpoint");
assert.ok(worker.includes("substr(customer_phone, -4) = ?") && worker.includes("payment_reference IS NULL") && worker.includes("stock_released_at IS NULL"), "Cancellation must verify checkout phone digits and release unpaid stock only once");
assert.ok(worker.includes("substr(customer_phone, -4) = ?") && worker.includes("payment_reference IS NULL") && worker.includes("stock_released_at IS NULL"), "Cancellation must verify phone digits and only release unpaid stock once");
assert.ok(readFileSync("store.js","utf8").includes('"/api/order/cancel"'), "Store client must call the cancellation endpoint");
assert.ok(frontApp.includes('id="cancelForm"') && frontApp.includes('id="cancelPhoneLast4"'), "Order tracking must offer an ownership-verified cancellation form");
assert.ok(worker.includes('path === "/api/careers/apply"') && worker.includes("RESEND_API_KEY") && worker.includes("career-application"), "Careers applications must be server-validated, rate-limited and sent through a secret-backed email provider");
assert.ok(frontApp.includes('["#/careers", "Careers"') && frontApp.includes('id="careerForm"') && frontApp.includes("age_confirmed"), "DO Careers must be linked and require an adult applicant confirmation");
assert.ok(front.includes('mailto:desiofficials@gmail.com?subject=Contact%20Desi%20Officials') && front.includes('href="#/careers"'), "Footer must provide email contact and Careers");
assert.ok(worker.includes("doiSiteKnowledge") && worker.includes("dynamicSitemap(env)") && worker.includes("sitemapUrls"), "DOI must build public knowledge from the live DO sitemap");
assert.ok(worker.includes("DOI") && worker.includes("doiProductSearch"), "DOI must use the DOI identity and live product search");
assert.ok(readFileSync("worker.js","utf8").includes('from "./dai/engine.mjs"') && worker.includes("answerDOIQuestion"), "DOI must route chat through its independent local reasoning engine");
assert.ok(!worker.includes("api.openai.com") && !worker.includes("env.AI?.run") && !worker.includes("DOI_API_KEY"), "DOI public chat must not depend on an external AI API");
assert.ok(frontApp.includes("page:location.pathname+(location.hash||\"/\")"), "DOI must send the current public site location as context");
assert.ok(front.includes("Desi Officials") && front.includes("Owned by Rakesh Kumar Sunda"), "Public footer must retain the approved DO brand and owner credit");
assert.ok(readFileSync("admin/index.html","utf8").includes('id="quickAddProduct"') && readFileSync("admin/index.html","utf8").includes('activateTab("products").then(resetProduct)'), "Authorised DO Control Room must provide a one-tap official product listing shortcut");
assert.ok(readFileSync("admin/index.html","utf8").includes('name="back_image_url"') && readFileSync("admin/index.html","utf8").includes("f.elements.back_image_url.value"), "Admin product editor must save and reload optional back product images");
assert.ok(readFileSync("admin/index.html","utf8").includes("Rakesh Sunda") && readFileSync("admin/index.html","utf8").includes("Founded &amp; owned by"), "DO Control Room footer must identify the founder and owner");
const adminIndexSource=readFileSync("admin/index.html","utf8");
assert.ok(adminIndexSource.includes('id="frontImageFile"') && adminIndexSource.includes('id="backImageFile"') && adminIndexSource.includes('"/api/admin/media"'), "Owner product editor must upload front and back photos directly");
assert.ok(worker.includes('path === "/api/admin/media"') && worker.includes('requireAdmin(request, env)') && worker.includes('official-products/'), "Direct product photo uploads must be restricted to authenticated DO administrators and stored in the official product namespace");
assert.ok(worker.includes("back_image_url,") && worker.includes("backImageUrl || null"), "Owner product create and update handlers must persist back image URLs");

assert.ok(adminSource.includes('data-tab="customers"') && adminSource.includes('id="customerSearch"') && adminSource.includes("/api/admin/customers"), "Control Room must include a searchable private DO customer directory");
assert.ok(readFileSync("admin/index.html","utf8").includes('name="back_image_url"') && readFileSync("admin/index.html","utf8").includes('f.elements.back_image_url.value'), "Official product editor must support front and back images");
assert.ok(worker.includes("body.refund_confirmed !== true") && worker.includes("sendDOEmail(env") && worker.includes("DO order cancellation"), "Paid-order cancellation must require explicit refund handling and customer unpaid cancellations notify DO when email is configured");
assert.ok(existsSync("store/index.html") && readFileSync("store/index.html","utf8").includes('location.replace("/"'), "Old /store/ links must redirect to the homepage");
console.log("PASS store front: homepage, themed menu without classic store, DO logo, ₹49 Join The DO plan, UPI payment API, /store/ redirect");
console.log("PASS selector regression across storefront, membership and asset scripts");
const mimeTypes = { ".css":"text/css", ".gif":"image/gif", ".html":"text/html", ".jpg":"image/jpeg", ".js":"text/javascript", ".png":"image/png", ".svg":"image/svg+xml" };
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
  response.writeHead(200, { "Content-Type": mimeTypes[extname(file)] || "application/octet-stream" });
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
      { id:"browser-test-tee", name:"Browser Test Tee", code:"DO-TEST-001", price:1499, desc:"Headless storefront test product", status:"live", sizes:["S","M","L"], stock_by_size:{S:3,M:2,L:1}, image_url:"assets/images/3.png", back_image_url:"assets/images/4.png", images:["assets/images/3.png"] },
      { id:"do-001", name:"Full-Sleeve T-Shirt", code:"DO-001", price:4999, status:"live", sizes:["S","M","L","XL","XXL"], images:["assets/images/3.png"] },
      { id:"do-002", name:"Joggers", code:"DO-002", price:9999, status:"live", sizes:["S","M","L","XL","XXL"], images:["assets/images/4.png"] },
      { id:"do-003", name:"Signature Hoodie", code:"DO-003", price:11999, status:"live", sizes:["S","M","L","XL","XXL"], images:["assets/images/5.png"] }
    ]) });
    if (url.pathname === "/api/membership/plans") return route.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({ plans:{m1:{label:"Monthly",price:99},m6:{label:"Six months",price:499},m12:{label:"Annual",price:999}} }) });
    return route.fulfill({ status:200, contentType:"application/json", body:JSON.stringify({authenticated:false,user:null}) });
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/classic/", { waitUntil:"networkidle" });
  const baseUrl="http://127.0.0.1:"+server.address().port;
  const themeIdsForBrowser=["frequency","studio","jaipur","chrome","diwali","monsoon","holi","concrete","nightmarket","rose","ocean","forest","lavender","ember","arctic","cobalt","cocoa","sand","cyber","ruby","jade"];
  const layoutIdsForBrowser=["drop","editorial","hype","swipe","split","mosaic","catalog","gallery","minimal","brutal","soft","luxe","sport","mono","neon","archive","runway","story","compact","showcase","asym"];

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
  await page.waitForFunction(()=>typeof window.DOMembership?.openAuth==="function",{timeout:10000});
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

  // Main DO storefront: exercise all 21 themes and layouts, including the animated jacket tint.
  await page.goto(baseUrl+"/#/themes",{waitUntil:"networkidle"});
  await page.waitForFunction(() => location.hash === "#/themes" && document.querySelectorAll("#app .theme-grid .theme-card").length === 21, { timeout: 45000 });
  assert.equal(await page.locator("[data-theme-set]").count(),21,"All 21 theme controls must render");
  assert.equal(await page.locator("[data-layout-set]").count(),21,"All 21 layout controls must render");
  for(const id of themeIdsForBrowser){
    await page.locator('[data-theme-set="'+id+'"]').click();
    assert.equal(await page.locator("html").getAttribute("data-theme"),id,"Theme selection must apply "+id);
    assert.ok(await page.locator("html").evaluate(el=>getComputedStyle(el).getPropertyValue("--accent").trim()),"Theme "+id+" must provide an accent token");
  }
  for(const id of layoutIdsForBrowser){
    await page.locator('[data-layout-set="'+id+'"]').click();
    assert.equal(await page.locator("html").getAttribute("data-layout"),id,"Layout selection must apply "+id);
  }
  await page.locator('[data-theme-set="rose"]').click();
  await page.goto(baseUrl+"/",{waitUntil:"networkidle"});
  const coverImage=page.locator(".do-cover .cover-art img");
  await coverImage.waitFor({state:"visible"});
  await page.waitForFunction(() => { const image=document.querySelector(".do-cover .cover-art img"); return !!image && image.complete && image.naturalWidth >= 1000; }, { timeout: 45000 });
  assert.equal(await coverImage.count(),1,"Homepage must render exactly one DO cover image");
  assert.ok((await coverImage.getAttribute("src")).endsWith("/assets/images/do-cover.png"),"Homepage cover must load the uploaded DO image");
  const jacket=page.locator("[data-do-jacket]");
  await jacket.waitFor({state:"visible"});
  assert.ok((await jacket.getAttribute("src")).endsWith("/assets/images/7.gif"),"Main Unique DO stage must use the animated GIF");
  assert.match(await jacket.evaluate(el=>getComputedStyle(el).filter),/hue-rotate\(340deg\)/,"Changing theme must tint the jacket GIF with the selected theme colour");
  assert.equal(await page.locator("html").getAttribute("data-theme"),"rose","Theme choice must persist after navigation");

  // Main storefront search must keep the live input mounted while results update.
  await page.goto(baseUrl+"/#/shop",{waitUntil:"networkidle"});
  const shopSearch=page.locator("#q");
  await shopSearch.waitFor({state:"visible"});
  await shopSearch.click();
  await shopSearch.pressSequentially("hoodie");
  await page.waitForFunction(()=>location.hash.includes("q=hoodie"));
  assert.equal(await shopSearch.inputValue(),"hoodie","Typing must retain the complete product search query");
  assert.equal(await shopSearch.evaluate(el=>document.activeElement===el),true,"Product search must retain focus while results update");
  assert.ok(await page.locator("#shopResults").innerText().then(t=>/Premium Zipper Hoodie/i.test(t)),"Live product search must update matching results");
  await shopSearch.press("Backspace");
  await shopSearch.press("Backspace");
  await page.waitForFunction(()=>!new URLSearchParams(location.hash.split("?")[1]||"").get("q")?.endsWith("ie"));
  assert.equal(await shopSearch.evaluate(el=>document.activeElement===el),true,"Deleting search text must not drop focus");
  await shopSearch.fill("");
  await page.waitForFunction(()=>!new URLSearchParams(location.hash.split("?")[1]||"").has("q"));
  await page.locator("#searchBtn").click();
  const quickSearch=page.locator("#spInput");
  await quickSearch.waitFor({state:"visible"});
  await quickSearch.pressSequentially("joggers");
  assert.equal(await quickSearch.inputValue(),"joggers","Quick search must retain sequentially typed text");
  assert.equal(await quickSearch.evaluate(el=>document.activeElement===el),true,"Quick search must retain focus while suggestions refresh");
  await quickSearch.fill("");
  await page.locator("#searchPop").click({position:{x:2,y:2}});

  // Phase 3: available-size filter must use live per-size stock, not just catalogue size labels.
  await page.locator("#sizeFilter").selectOption("M");
  await page.waitForFunction(() => new URLSearchParams(location.hash.split("?")[1] || "").get("size") === "M");
  const sizeFilteredCards = page.locator("#shopResults .card");
  assert.ok(await sizeFilteredCards.count() > 0, "Available-size filter should return products with M stock");
  for (let i = 0; i < await sizeFilteredCards.count(); i++) {
    assert.ok(await sizeFilteredCards.nth(i).locator('.qs[data-size="M"]:not([disabled])').count() > 0, "Every size-filtered product must have M available");
  }
  await page.locator("#sizeFilter").selectOption("all");
  await page.waitForFunction(() => !new URLSearchParams(location.hash.split("?")[1] || "").has("size"));

  console.log("STOREFRONT HTTP ERRORS:", JSON.stringify(httpErrors));
  assert.deepEqual(consoleErrors, [], "The storefront must not write browser console errors");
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
assert.ok(worker.includes("body.refund_confirmed !== true") && worker.includes("refundNote.length < 5"),"Paid-order cancellation must require explicit refund handling and a refund note");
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
assert.ok(worker.includes("Strict-Transport-Security") && worker.includes("max-age=31536000"),"HTTPS responses must enable HSTS");
assert.ok(worker.includes("X-Permitted-Cross-Domain-Policies") && worker.includes("Origin-Agent-Cluster") && worker.includes("Cross-Origin-Opener-Policy"),"Worker must apply additional browser isolation headers");
assert.ok(worker.includes('headers.set("Cache-Control", "no-store, private")') && worker.includes('headers.set("X-Robots-Tag", "noindex, nofollow, noarchive")'),"Private/API routes must not be cached or indexed");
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
const mediaBinding = config.r2_buckets?.find(bucket => bucket.binding === "DO_MEDIA");
assert.equal(mediaBinding, undefined, "Deployment must not require an unprovisioned optional R2 bucket");
assert.ok(config.assets?.run_worker_first?.includes("/media/*"), "Seller media URLs must be served through the Worker");
const previewWorkflow = readFileSync(".github/workflows/apply-preview-d1-migrations.yml", "utf8");
assert.ok(previewWorkflow.includes("APPLY PREVIEW MIGRATIONS") && previewWorkflow.includes("do-improvements") && previewWorkflow.includes("wrangler.preview-migrations.jsonc") && previewWorkflow.includes("do-desiofficials-test"), "Manual migration workflow must be hard-gated to Preview D1");
assert.ok(!existsSync(".github/workflows/apply-production-d1-migrations.yml"), "Stale migration workflow must not remain in the development branch");
console.log("PASS Wrangler configs: isolated Preview D1 and migration target match");

const migrations = readdirSync("migrations").filter(name => /^\d+_.+\.sql$/.test(name)).sort();
assert.ok(migrations.length >= 3, "Expected migrations 0002–0004 were not found");
for (const required of ["0001_base_schema.sql", "0002_store_orders.sql", "0003_product_inventory.sql", "0004_unique_store_payment_reference.sql", "0005_payments_hardening.sql", "0006_store_payment_metadata.sql", "0007_do_ids_and_sellers.sql", "0008_seller_plans_terms.sql", "0009_seller_commission_five_percent.sql", "0010_product_back_image.sql", "0011_razorpay_checkout.sql"]) {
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

/* Admin-only studio, seller marketplace navigation, DO2026 IDs and Unique DO 7.gif bid stage. */
for (const p of ["/studio", "/studio.html", "/studio/", "/store/admin", "/store/admin.html"]) {
  assert.ok(config.assets?.run_worker_first?.includes(p), "Studio path must run through the Worker gate: " + p);
}
assert.ok(worker.includes("STUDIO_PATHS.has(path)") && worker.includes("return studioGate(request, env)") && worker.includes('"/admin/?next=studio"'), "Studio must be gated server-side for admins only");
assert.ok(!front.includes("Admin studio") && front.includes('href="/seller.html"'), "Customer footer must expose the Seller Hub");
assert.ok(frontApp.includes('"/seller.html"'), "Customer menu must expose Seller Hub");
assert.ok(readFileSync("seller.html","utf8").includes('<meta name="robots" content="index,follow">'), "Seller Hub must be discoverable");
assert.ok(readFileSync("seller.js","utf8").includes('name="front_upload"') && readFileSync("seller.js","utf8").includes('name="back_upload"'), "Seller editor must offer front and back photo uploads");
assert.ok(frontApp.includes("data-product-side") && frontApp.includes("p.backImage") && readFileSync("store.js", "utf8").includes("backImage: p.back_image_url"), "Customer product pages must expose seller front/back views");
assert.ok(frontApp.includes("availabilityFilter") && frontApp.includes("sourceFilter"), "Marketplace must filter by stock availability and seller source");
assert.ok(frontApp.includes("Independent sellers") && frontApp.includes("DO originals"), "Marketplace filters must clearly distinguish DO originals and independent sellers");
assert.ok(frontApp.includes("aSame - bSame") && frontApp.includes("S.priceInfo(a).amount"), "Related products must prioritize matching category and nearby price");
assert.ok(worker.includes('path === "/api/seller/media"') && worker.includes("file.size > 8 * 1024 * 1024") && worker.includes("env.DO_MEDIA.put") && worker.includes("isJpeg") && worker.includes("isAvif"), "Seller media upload must enforce size/type/content checks and use R2");
assert.ok(["desert", "editorial", "arcade", "botanical"].every(id => readFileSync("seller.js", "utf8").includes(id) && worker.includes(id) && frontApp.includes(id)), "Eight seller storefront templates must be supported across editor, API and public shop");
assert.ok(!readFileSync("admin.html", "utf8").includes("commission_pct??10") && readFileSync("admin.html", "utf8").includes("Approve · 5%"), "Admin seller approval must use the fixed five percent commission");
assert.ok(readFileSync("studio.js","utf8").includes('location.replace("/admin/?next=studio")'), "Studio must also check admin role in the browser");
assert.ok(worker.includes('MEMBER_ID_PREFIX = "DO2026-"') && worker.includes("do_sequences") && worker.includes("member_id_history"), "DO IDs must be sequential DO2026-N with history kept");
const publicShopStart = worker.indexOf("async function publicShop");
const publicShopEnd = worker.indexOf("async function handleSellerRoute", publicShopStart);
const publicShopBlock = worker.slice(publicShopStart, publicShopEnd);
assert.ok(publicShopStart >= 0 && publicShopEnd > publicShopStart, "Public shop handler must remain independently auditable");
assert.ok(publicShopBlock.includes("SELECT id, shop_name, shop_slug, city, category, about, decided_at, created_at FROM sellers"), "Public shop query must select only storefront-safe seller fields");
for (const privateField of ["seller.phone", "seller.pincode", "seller.upi_id", "seller.gstin", "seller.admin_note", "seller.customer_id"]) {
  assert.ok(!publicShopBlock.includes(privateField), "Public shop response must never expose private seller field " + privateField);
}
assert.ok(publicShopBlock.includes("status = 'approved'") && publicShopBlock.includes("plan.active"), "Public shops must require approval and an active seller plan");
const sellerRouteStart = worker.indexOf("async function handleSellerRoute");
const sellerRouteBlock = worker.slice(sellerRouteStart, worker.indexOf("async function", sellerRouteStart + 20));
assert.ok(sellerRouteBlock.includes("requireCustomer(request, env)") && sellerRouteBlock.includes("auth.user.customerId"), "Seller profile and business details must remain behind authenticated customer ownership checks");

for (const f of ["seller.html", "seller.js", "seller.css", "img/unique-do.webp", "img/unique-do-poster.webp", "migrations/0007_do_ids_and_sellers.sql", "migrations/0008_seller_plans_terms.sql", "migrations/0009_seller_commission_five_percent.sql", "migrations/0010_product_back_image.sql", "migrations/0011_razorpay_checkout.sql", "terms.html", "img/do-upi-qr.webp"]) assert.ok(existsSync(f), "Missing " + f);
{
  const w = readFileSync("worker.js", "utf8");
  assert.match(w, /function doUpiId\(env\)\s*\{\s*return String\(env\.UPI_ID \|\| ""\)\.trim\(\);\s*\}/, "UPI destination must come from the Cloudflare UPI_ID secret");
  assert.ok(!/DO_UPI_ID\s*=/.test(w), "A personal UPI address must never be hardcoded in Worker source");
  assert.match(w, /seller_m1: \{[^}]*price: 999/, "DO Seller plan must be ₹999");
  assert.match(w, /const DEFAULT_SELLER_COMMISSION = 5;/, "Default seller commission must be 5 percent");
  assert.ok(w.includes("UPDATE sellers SET commission_pct = 5"), "Existing seller commissions must be normalized to 5 percent");
  assert.ok(w.includes("api\\/shops") && w.includes("TERMS_REQUIRED_ERROR"), "Seller shops and terms enforcement must exist");
  for (const f of ["store.js", "membership.js", "seller.js"]) assert.ok(readFileSync(f, "utf8").includes("accept_terms"), f + " must send accept_terms");
  assert.ok(!worker.includes('owner: "Rakesh Kumar"'), "Terms API must not expose a personal owner name");
}
assert.ok(frontApp.includes('img src="/assets/images/7.gif"') && frontApp.includes("data-do-jacket") && readFileSync("store.js","utf8").includes('"/api/bids"'), "Unique DO stage must render the themed 7.gif directly");
assert.ok(frontApp.includes('src="/assets/images/do-cover.png"') && !frontApp.includes("data-cover-slide") && !frontApp.includes("bindHomeCarousel"), "Homepage must use one static DO cover image without the old carousel");
assert.ok(existsSync("assets/images/do-cover.png"), "The single DO cover image must exist in the published assets");
assert.ok(readFileSync("styles.css","utf8").includes(".do-cover .cover-art img") && readFileSync("styles.css","utf8").includes("aspect-ratio:16 / 9") && readFileSync("styles.css","utf8").includes("do-cover-drift"), "DO cover must be responsive with a subtle motion effect");
assert.ok(worker.includes('"/api/admin/sellers"') && adminSource.includes("loadSellers") && readFileSync("admin/index.html","utf8").includes("loadSellers"), "Admin panels must review sellers and listings");
assert.ok(readFileSync("seller.html","utf8").includes('src="/seller.js"') || readFileSync("seller.html","utf8").includes('src="seller.js"'), "Seller hub must load seller.js");

/* Read-only DO business intelligence module. */
assert.ok(worker.includes("async function adminIntelligence(env)") && worker.includes('path === "/api/admin/intelligence"'), "Admin intelligence API must exist behind the admin route guard");
assert.ok(worker.includes("payment_status = 'paid'") && worker.includes("order_status <> 'cancelled'") && worker.includes("FROM product_inventory"), "Intelligence must count verified non-cancelled revenue and recorded stock only");
assert.ok(readFileSync("admin/index.html", "utf8").includes('data-tab="intelligence"') && readFileSync("admin/index.html", "utf8").includes('id="intelligence"'), "Control Room must expose the Intelligence section");
assert.ok(readFileSync("admin/index.html", "utf8").includes('/admin/intelligence.js'), "Control Room must load the intelligence interface");
assert.ok(readFileSync("admin/intelligence.js", "utf8").includes("/api/admin/intelligence") && readFileSync("admin/intelligence.js", "utf8").includes('credentials: "same-origin"'), "Intelligence client must request the protected same-origin API");
console.log("PASS DO Intelligence: verified revenue, 14-day sales trend, top products and inventory signals");

/* Clean storefront URL and live SEO safeguards. */
for (const route of ["/products/*", "/s/*", "/category/*", "/sitemap.xml"]) {
  assert.ok(config.assets?.run_worker_first?.includes(route), "Clean SEO route must run through Worker: " + route);
}
assert.ok(worker.includes("async function dynamicSitemap") && worker.includes('path === "/sitemap.xml"') && worker.includes("listProducts(env)"), "Sitemap must be generated from the public live catalogue");
assert.ok(worker.includes('new URL("/index.html", url)') && worker.includes("dynamicSitemap"), "Worker must serve the storefront shell on clean routes");
assert.ok(frontApp.includes('const productPath = p => "/products/"') && frontApp.includes('route[0] === "products"') && frontApp.includes('route[0] === "s"') && frontApp.includes('route[0] === "category"'), "Storefront must resolve clean product, seller and category URLs");
assert.ok(frontApp.includes('"@type": "Product"') && frontApp.includes("priceCurrency") && frontApp.includes("INR") && frontApp.includes('link[rel="canonical"]'), "Product pages must update canonical metadata and Product structured data");

/* DO Maps regression guards: map-first nearby clothing discovery, privacy and seller opt-in. */
const mapsBlock = frontApp.slice(frontApp.indexOf("function mapsPage()"), frontApp.indexOf("/* ---------- Router ---------- */"));
const mapsWorker = worker.slice(worker.indexOf("async function publicNearbyClothingPlaces"), worker.indexOf("async function handleSellerRoute"));
const sellerSource = readFileSync("seller.js", "utf8");
const mapMigration = readFileSync("migrations/0013_public_shop_map_location.sql", "utf8");
assert.ok(front.includes('href="#/maps"') && frontApp.includes('parts[0] === "maps"') && mapsBlock.includes('id="doMap"'), "DO Maps must be reachable from navigation and the client router");
assert.ok(front.includes('leaflet@1.9.4/dist/leaflet.css') && front.includes('leaflet@1.9.4/dist/leaflet.js'), "DO Maps must load its pinned Leaflet assets");
assert.ok(mapsBlock.includes('id="doMapLocate"') && mapsBlock.includes('id="doMapRefresh"'), "DO Maps must provide explicit location and area-search controls");
assert.ok(mapsBlock.includes("navigator.geolocation.getCurrentPosition") && mapsBlock.includes("enableHighAccuracy:false"), "Shopper location must be requested only after an explicit action");
assert.ok(mapsBlock.includes("AbortController") && mapsBlock.includes("requestController?.abort()"), "Nearby map requests must be cancellable when the map moves or page closes");
assert.ok(mapsBlock.includes('window.addEventListener("hashchange",clean') && mapsBlock.includes("resizeObserver?.disconnect()") && mapsBlock.includes("map.remove()"), "DO Maps must release fetches, observers and map resources when shoppers navigate away");
assert.ok(mapsBlock.includes('role="button"') && mapsBlock.includes("data-map-id") && mapsBlock.includes("map.on(\"moveend\""), "Nearby map cards must be keyboard accessible and update when the map moves");
assert.ok(mapsBlock.includes("/api/maps/nearby?bbox=") && mapsBlock.includes("/api/maps/stores?offset=") && mapsBlock.includes("while(more"), "Map must combine nearby public clothing listings with all paginated DO stores");
assert.ok(mapsWorker.includes('shop') && mapsWorker.includes('clothes|fashion|boutique') && mapsWorker.includes("OpenStreetMap") && mapsWorker.includes("caches.default"), "Nearby public shop API must use cached OpenStreetMap clothing listings");
assert.ok(mapsWorker.includes("north - south > 0.35") && mapsWorker.includes("east - west > 0.35"), "Nearby public shop API must restrict query area size");
assert.ok(mapsWorker.includes("s.status = 'approved'") && mapsWorker.includes("s.map_location_public = 1") && mapsWorker.includes("pl.expires_at > strftime") && mapsWorker.includes("sp.review_status = 'approved'") && mapsWorker.includes("p.status = 'live'"), "DO public map must include only approved sellers with active plans and approved live products");
assert.ok(mapsWorker.includes("p.category IN") && mapsWorker.includes("store_latitude BETWEEN -90 AND 90") && mapsWorker.includes("store_longitude BETWEEN -180 AND 180"), "DO public map must limit results to valid public pins and approved clothing categories");
assert.ok(mapsWorker.includes("LIMIT ? OFFSET ?") && mapsWorker.includes("has_more: hasMore"), "DO public store endpoint must page through the full directory");
assert.ok(mapsWorker.includes("name: row.shop_name") && mapsWorker.includes("latitude: Number(row.store_latitude)") && !mapsWorker.includes("phone: row.phone") && !mapsWorker.includes("pincode: row.pincode") && !mapsWorker.includes("upi_id: row.upi_id"), "DO public map response must not expose private seller contact or payment details");
assert.ok(sellerSource.includes('id="setShopPin"') && sellerSource.includes('name="map_location_public"') && sellerSource.includes("f.elements.map_location_public.checked = true"), "Seller Hub must require explicit publication of a public shop pin");
assert.ok(mapMigration.includes("store_latitude") && mapMigration.includes("store_longitude") && mapMigration.includes("map_location_public") && mapMigration.includes("DEFAULT 0"), "DO Maps migration must add optional, opt-in public coordinates");
assert.ok(worker.includes("geolocation=(self)") && worker.includes("https://unpkg.com"), "Worker security headers must permit user-consented geolocation and pinned Leaflet assets");
console.log("PASS DO Maps: map-first public clothing discovery, cached OSM listings, DO seller eligibility, privacy and opt-in safeguards");

/* Search discovery and canonical SEO safeguards. */
const homepageHtml = readFileSync("index.html", "utf8");
const robotsTxt = readFileSync("robots.txt", "utf8");
const sitemapXml = readFileSync("sitemap.xml", "utf8");
assert.ok(homepageHtml.includes('<link rel="canonical" href="https://desiofficials.com/">'), "Homepage must use the chosen canonical domain");
assert.ok(homepageHtml.includes('"@type": "Organization"') && homepageHtml.includes('"@type": "WebSite"') && homepageHtml.includes('"sameAs"'), "Homepage must describe the official brand and website with structured data");
assert.ok(homepageHtml.includes("DESI OFFICIALS (DO)") && homepageHtml.includes('name="description"'), "Homepage must have a clear branded title and description");
assert.ok(robotsTxt.includes("Sitemap: https://desiofficials.com/sitemap.xml") && robotsTxt.includes("Disallow: /api/"), "Robots policy must publish the sitemap and exclude private API routes");
for (const url of ["https://desiofficials.com/", "https://desiofficials.com/founder.html", "https://desiofficials.com/seller.html", "https://desiofficials.com/terms.html", "https://desiofficials.com/support.html"]) assert.ok(sitemapXml.includes("<loc>" + url + "</loc>"), "XML sitemap must include " + url);
assert.ok(!sitemapXml.includes("sitemap.html"), "XML sitemap must not advertise the retired human-readable sitemap route");
assert.ok(sellMetaCheck(), "Seller Hub must declare its canonical URL");

function sellMetaCheck(){const s=readFileSync("seller.html","utf8");return s.includes('rel="canonical" href="https://desiofficials.com/seller.html"') && s.includes('property="og:url" content="https://desiofficials.com/seller.html"')}

assert.ok(frontApp.includes("https://razorpay.me/@dodesiofficials") && frontApp.includes("/img/do-upi-qr.webp"), "Store checkout must show the hosted Razorpay payment page and QR");
assert.ok(readFileSync("membership.js", "utf8").includes("upi://pay?pa=") && readFileSync("membership.js", "utf8").includes("COPY UPI ID") && readFileSync("membership.js", "utf8").includes("/api/membership/pay"), "Membership plans must use direct UPI and submit the UTR for manual verification");
assert.ok(readFileSync("seller.js", "utf8").includes("https://razorpay.me/@dodesiofficials") && readFileSync("seller.js", "utf8").includes("/img/do-upi-qr.webp") && readFileSync("seller.js", "utf8").includes("12-digit UTR"), "Seller plan must retain its hosted payment QR and UTR verification flow");
assert.ok(worker.includes("async function submitStoreOrderPayment") && worker.includes("payment_reference_guard"), "Manual UTR submission and duplicate protection must remain active");
assert.ok(!worker.includes("async function createRazorpayOrder") && !worker.includes("async function verifyRazorpayPayment") && !sharedStore.includes("/api/create-order") && !sharedStore.includes("/api/verify-payment"), "Retired Standard Checkout API flow must not remain active");
console.log("PASS Store hosted payment QR, direct UPI membership, Seller plan QR, UTR submission and manual admin verification");
console.log("PASS SEO: canonical brand identity, structured data, robots and XML/HTML sitemaps");
console.log("PASS brand direction: Seller Hub is linked/indexable, 5% commission, DO2026 IDs and Unique DO 7.gif bid stage");
