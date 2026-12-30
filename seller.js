/* DO Seller Hub — "Sell on DO". Any DO ID holder can apply; the DO team approves shops and listings. */
(function () {
  "use strict";
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inr = n => "₹" + Number(n || 0).toLocaleString("en-IN");
  const fmtDate = v => v ? new Date(String(v).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? "" : "Z")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
  const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];
  const CATEGORIES = ["T-shirts", "Shirts", "Hoodies & sweatshirts", "Jackets", "Joggers & track pants", "Jeans & cargos", "Co-ord sets", "Accessories", "Footwear", "Other"];
  const ICON = {
    dash: '<path d="M4 13h7V4H4zM13 20h7v-9h-7zM13 4v5h7V4zM4 20h7v-5H4z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    orders: '<path d="M3 7h11v10H3zM14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
    pay: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
    shop: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
    plan: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
    collab: '<path d="M4 20c0-6 4-10 8-10s8 4 8 10M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0"/><path d="M2 12l4 2M22 12l-4 2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
  const NAV = [["dashboard", "Dashboard", "dash"], ["plan", "DO Seller plan", "plan"], ["collab", "Collab theme", "collab"], ["listings", "Listings", "list"], ["new", "Add listing", "add"], ["orders", "Orders", "orders"], ["payments", "Payments", "pay"], ["profile", "Shop profile", "shop"], ["help", "Help & policies", "help"]];

  let state = { me: null, seller: null, stats: null, customer: null, products: null, orders: null, plan: null, collab: null, offer: null, terms: null };
  const SELLER_PLAN_KEY = "seller_m1";
  const planActive = () => !!state.plan?.active;
  const TEMPLATES = { frequency: ["Frequency", "#07090a", "#f2f6ea", "Neon on black, DO signature"], studio: ["Studio White", "#f4f2ee", "#111111", "Gallery white, quiet luxury"], heritage: ["Desi Heritage", "#2a0f12", "#fbecd6", "Maroon and gold, Rajasthani pattern"], chrome: ["Midnight Chrome", "#0d1020", "#e8ecff", "Deep navy with a metallic sheen"], desert: ["Desert Modern", "#261b13", "#fff0d8", "Warm sand, terracotta and craft"], editorial: ["Editorial", "#f7f4ed", "#24201d", "Magazine-inspired minimal layout"], arcade: ["Arcade Neon", "#160d25", "#f6edff", "Electric purple and digital accents"], botanical: ["Botanical", "#10251c", "#e6f4e8", "Forest green and natural tones"] };
  const SWATCHES = ["#c6ff1a", "#ff3d7f", "#ffb020", "#3dd6ff", "#9b7bff", "#ff5a36", "#e9d8a6", "#ffffff"];
  const termsBox = (name, extra) => `<label class="check full terms"><input type="checkbox" name="${name}" required> <span>I have read and accept the <a class="sh-link" href="/terms.html" target="_blank" rel="noopener">DO Terms &amp; Conditions</a>${extra || ""}. All rights in the DO name, logo, designs, collab templates and site data belong to Desi Officials; misuse can lead to legal action.</span></label>`;

  function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "sh-toast show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = "sh-toast", 3200); }
  async function api(path, opts = {}) {
    const r = await fetch(path, { credentials: "same-origin", cache: "no-store", ...opts, headers: { "content-type": "application/json", ...(opts.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || "Request failed (" + r.status + ")"); e.status = r.status; e.fields = d.fields; throw e; }
    return d;
  }
  const pill = (v, label) => { const k = String(v || "").toLowerCase(); const c = ["approved", "live", "paid", "delivered", "shipped"].includes(k) ? "ok" : ["review", "pending", "submitted", "awaiting_payment", "packed", "processing"].includes(k) ? "wait" : ["rejected", "cancelled", "paused", "payment_rejected", "withdrawn"].includes(k) ? "bad" : ""; return `<span class="pill ${c}">${esc(label || k.replaceAll("_", " ") || "—")}</span>`; };
  const field = (name, label, value = "", attrs = "", hint = "") => `<label class="fld"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}><small class="hint">${hint}</small><small class="err" data-err="${name}"></small></label>`;
  function showErrors(form, fields = {}) { $$("[data-err]", form).forEach(el => { el.textContent = fields[el.dataset.err] || ""; el.closest(".fld")?.classList.toggle("bad", !!fields[el.dataset.err]); }); const first = Object.keys(fields)[0]; if (first) form.elements[first]?.focus?.(); }

  /* ---------- Data ---------- */
  async function loadMe() {
    try { const who = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" }).then(r => r.json()).catch(() => null); if (!who?.authenticated) return false; } catch { }
    try { const d = await api("/api/seller/me"); state.customer = d.customer; state.seller = d.seller; state.stats = d.stats; state.plan = d.plan; state.collab = d.collab; state.offer = d.offer; state.terms = d.terms; return true; }
    catch (e) { if (e.status === 401) return false; throw e; }
  }
  async function loadProducts() { state.products = (await api("/api/seller/products")).products || []; }
  async function loadOrders() { state.orders = (await api("/api/seller/orders")).orders || []; }

  /* ---------- Shell ---------- */
  function topBar() {
    const c = state.customer;
    $("#topRight").innerHTML = c
      ? `<a class="sh-link hide-sm" href="/">DO store</a><span class="sh-id" title="Your DO ID">${esc(c.member_id || "DO ID")}</span><span class="sh-user hide-sm">${esc(c.name || c.email)}</span><button class="sh-btn ghost sm" type="button" id="signOut">Sign out</button>`
      : `<a class="sh-link" href="/">Back to DO store</a>`;
    $("#signOut")?.addEventListener("click", async () => { try { await api("/auth/logout", { method: "POST", body: "{}" }); } catch { } location.href = "/seller.html"; });
  }
  function sideNav(active) {
    const s = state.seller, st = state.stats || {};
    const badge = { listings: st.in_review, orders: st.to_ship };
    $("#side").hidden = false; $("#navBtn").hidden = false; $("#shell").classList.add("has-side");
    $("#side").innerHTML = `<div class="sh-shop"><span class="sh-avatar">${esc((s.shop_name || "D").slice(0, 1).toUpperCase())}</span><div><b>${esc(s.shop_name)}</b><small>${pill(s.status, s.status === "approved" ? "Active shop" : s.status)}</small></div></div>
      <ul>${NAV.map(([id, label, ic]) => `<li><a href="#/${id}" ${id === active ? 'aria-current="page"' : ""}>${icon(ic)}<span>${label}</span>${badge[id] ? `<em>${badge[id]}</em>` : ""}</a></li>`).join("")}</ul>
      <a class="sh-side-foot" href="#/plan"><span>DO Seller plan</span><b>${planActive() ? "Active · until " + fmtDate(state.plan.expires_at) : state.plan?.pending_payments ? "Payment in review" : "Not active · ₹999 / month"}</b><small>${Number(s.commission_pct)}% commission per sale. DO collects payment by UPI and settles to ${esc(s.upi_id)}.</small></a>`;
  }
  function closeNav() { document.body.classList.remove("nav-open"); $("#scrim").hidden = true; $("#navBtn").setAttribute("aria-expanded", "false"); }
  $("#navBtn").addEventListener("click", () => { const open = !document.body.classList.contains("nav-open"); document.body.classList.toggle("nav-open", open); $("#scrim").hidden = !open; $("#navBtn").setAttribute("aria-expanded", String(open)); });
  $("#scrim").addEventListener("click", closeNav);
  $("#side").addEventListener("click", e => { if (e.target.closest("a")) closeNav(); });

  /* ---------- Public landing ---------- */
  function landing() {
    return `<section class="sh-hero"><div>
        <p class="eyebrow">Sell on DO</p>
        <h1>Your label.<br><span>DO's crowd.</span></h1>
        <p class="lede">Open a shop on DO — Desi Officials with the same DO ID you shop with. List your streetwear with ₹0 listing fees, build a branded store and reach shoppers across India. The store plan is ₹999 per 30 days plus 5% commission on paid sales.</p>
        <div class="row"><a class="sh-btn" href="/auth/google?mode=seller">Start selling · sign in with Google</a><a class="sh-btn ghost" href="#how">How it works</a></div>
        <ul class="sh-perks"><li><b>₹0</b><span>Listing fee</span></li><li><b>₹999</b><span>Store plan / 30 days</span></li><li><b>5%</b><span>Commission per paid sale</span></li><li><b>UPI</b><span>Verified payments</span></li></ul>
      </div>
      <div class="sh-hero-art" aria-hidden="true"><div class="sh-mock"><div class="sh-mock-top"><i></i><i></i><i></i></div><div class="sh-mock-kpis"><span><small>Net earnings</small><b>₹48,320</b></span><span><small>To ship</small><b>6</b></span><span><small>Live</small><b>18</b></span></div><div class="sh-mock-bars">${[40, 62, 48, 80, 66, 92, 74].map(h => `<i style="height:${h}%"></i>`).join("")}</div><p>Sample dashboard</p></div></div>
    </section>
    <section class="sh-sec" id="how"><h2>How selling on DO works</h2>
      <ol class="sh-steps">
        <li><b>Sign in with your DO ID</b><span>Use Google sign-in. Every DO account gets a member number like DO2026-1.</span></li>
        <li><b>Apply and activate</b><span>Shop name, pickup city, phone and payout UPI ID. Accept the DO Terms and buy the ₹999 DO Seller plan.</span></li>
        <li><b>List your products</b><span>Add front and back photos, price, MRP and stock by size. Listing fee is ₹0. The DO team checks each listing before it goes live.</span></li>
        <li><b>Ship and get paid</b><span>Buyers pay DO by UPI. Once DO verifies the payment you see the address, ship it and DO settles your earnings.</span></li>
      </ol></section>
    <section class="sh-sec"><h2>Questions</h2><div class="sh-faq">
      <details><summary>Who can sell on DO?</summary><p>Anyone with a DO ID and original products: independent labels, print shops, thrift curators and makers. Copies of other brands are not allowed.</p></details>
      <details><summary>What does it cost?</summary><p>Product listing fee is ₹0. The DO Seller plan costs ₹999 for 30 days and unlocks your public shop page, templates and seller tools. DO charges 5% commission on each paid product sale.</p></details>
      <details><summary>What is a collab theme?</summary><p>A shop page design with the DO logo next to your label's name: pick a template, your accent colour, a headline and a tagline. The DO logo is licensed to you only inside your DO shop page while your plan is active (see the <a class="sh-link" href="/terms.html#collab">Terms</a>).</p></details>
      <details><summary>Who handles payments?</summary><p>Buyers pay DO through UPI and the DO team verifies each payment. You never have to chase a buyer for money.</p></details>
      <details><summary>Can I sell Unique DO auction pieces?</summary><p>Unique DO one-of-ones are DO's own drops. Sellers list regular buy-now products.</p></details>
    </div></section>`;
  }

  /* ---------- Application ---------- */
  function applyForm(s = {}) {
    const rejected = s.status === "rejected";
    return `<section class="sh-card narrow">
      <p class="eyebrow">Step 2 of 3 · Shop application</p>
      <h1 class="h1">${rejected ? "Update your application" : "Open your DO shop"}</h1>
      <p class="muted">Signed in as <b>${esc(state.customer?.name || "")}</b> · DO ID <b class="mono">${esc(state.customer?.member_id || "")}</b></p>
      ${rejected && s.admin_note ? `<div class="note bad"><b>DO team note:</b> ${esc(s.admin_note)}</div>` : ""}
      <form id="applyForm" class="grid2" novalidate>
        ${field("shop_name", "Shop name", s.shop_name, 'required maxlength="60" placeholder="e.g. Pink City Prints"', "Shown to buyers on every product.")}
        <label class="fld"><span>Main category</span><select name="category">${CATEGORIES.map(c => `<option ${c === s.category ? "selected" : ""}>${c}</option>`).join("")}</select><small class="err" data-err="category"></small></label>
        ${field("phone", "Mobile number", s.phone, 'required inputmode="numeric" maxlength="13" placeholder="98XXXXXXXX" autocomplete="tel"', "DO calls this number about orders.")}
        ${field("upi_id", "UPI ID for payouts", s.upi_id, 'required placeholder="name@okaxis" autocapitalize="off"', "Your earnings are settled here.")}
        ${field("city", "Pickup city", s.city, 'required maxlength="60" placeholder="Jaipur" autocomplete="address-level2"')}
        ${field("pincode", "Pickup pincode", s.pincode, 'required inputmode="numeric" maxlength="6" placeholder="302001" autocomplete="postal-code"')}
        ${field("gstin", "GSTIN (optional)", s.gstin, 'maxlength="15" placeholder="08ABCDE1234F1Z5" autocapitalize="characters"', "Leave empty if you sell below the GST limit.")}
        <label class="fld full"><span>About your label</span><textarea name="about" maxlength="600" rows="3" placeholder="What do you make? Where is it made?">${esc(s.about || "")}</textarea></label>
        <label class="check full"><input type="checkbox" name="agree" required> <span>I sell only original products and will ship paid orders within 2 days.</span></label>
        ${termsBox("accept_terms", " for sellers, including the ₹999 / month DO Seller plan and commission")}
        <div class="full row"><button class="sh-btn" type="submit">${rejected ? "Send again for review" : "Submit application"}</button><a class="sh-btn ghost" href="#/help">Read the policies</a></div>
      </form></section>`;
  }
  function bindApply() {
    const f = $("#applyForm"); if (!f) return;
    $("#setShopPin")?.addEventListener("click", () => {
      const status = $("#shopPinStatus");
      if (!navigator.geolocation) { status.textContent = "Location is not available on this device/browser."; return; }
      status.textContent = "Requesting location permission…";
      navigator.geolocation.getCurrentPosition(position => {
        f.elements.store_latitude.value = position.coords.latitude.toFixed(6);
        f.elements.store_longitude.value = position.coords.longitude.toFixed(6);
        f.elements.map_location_public.checked = true;
        status.textContent = "Pin captured. Save profile to publish this shop location.";
      }, error => {
        status.textContent = error.code === 1 ? "Location permission was denied. You can enter coordinates manually." : "Could not get location. Try again outdoors or enter coordinates manually.";
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    });
    f.addEventListener("submit", async e => {
      e.preventDefault(); if (wizardStep !== 4) { toast("Complete the four listing steps before submitting.", true); return; } showErrors(f);
      if (!f.elements.agree.checked) { toast("Please confirm you sell original products.", true); return; }
      if (f.elements.accept_terms && !f.elements.accept_terms.checked) { toast("Please accept the DO Terms & Conditions.", true); return; }
      const body = Object.fromEntries(new FormData(f)); delete body.agree;
      if (f.elements.accept_terms) body.accept_terms = true;
      const btn = $("button[type=submit]", f); btn.disabled = true;
      try { const d = await api("/api/seller/apply", { method: "POST", body: JSON.stringify(body) }); toast(d.message); await loadMe(); route(); }
      catch (err) { showErrors(f, err.fields); toast(err.message, true); } finally { btn.disabled = false; }
    });
  }
  function pendingView() {
    const s = state.seller;
    return `<section class="sh-card narrow center">
      <span class="sh-seal">${icon("shop")}</span>
      <p class="eyebrow">Step 3 of 3 · Under review</p>
      <h1 class="h1">${esc(s.shop_name)} is being reviewed</h1>
      <p class="muted">The DO team checks every new shop by hand, usually within 1–2 working days. We'll call ${esc(s.phone)} if we need anything.</p>
      <ol class="sh-timeline"><li class="done"><b>Application sent</b><span>${fmtDate(s.created_at)}</span></li><li class="now"><b>DO review</b><span>In progress</span></li><li><b>Shop goes live</b><span>Add listings right after approval</span></li></ol>
      <div class="row center"><a class="sh-btn" href="#/plan">${planActive() ? "DO Seller plan is active" : "Buy the DO Seller plan · ₹999"}</a><a class="sh-btn ghost" href="#/apply">Edit application</a><a class="sh-btn ghost" href="/">Back to the store</a></div></section>`;
  }
  function pausedView() {
    const s = state.seller;
    return `<section class="sh-card narrow center"><span class="sh-seal bad">${icon("shop")}</span><h1 class="h1">${esc(s.shop_name)} is paused</h1>
      <p class="muted">Your listings are hidden from the store for now.${s.admin_note ? " DO team note: " + esc(s.admin_note) : ""} Contact the DO team to reopen.</p>
      <div class="row center"><a class="sh-btn ghost" href="#/listings">See my listings</a><a class="sh-btn ghost" href="#/orders">See orders</a></div></section>`;
  }

  /* ---------- DO Seller Intelligence: local insights from existing seller data ---------- */
  function sellerIntelligence() {
    const products = state.products || [], orders = state.orders || [];
    const paid = orders.filter(o => o.payment_status === "paid" && o.order_status !== "cancelled");
    const now = new Date(), months = [];
    for (let offset = 5; offset >= 0; offset--) { const d = new Date(now.getFullYear(), now.getMonth() - offset, 1); months.push({ key: d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0"), label: d.toLocaleDateString("en-IN",{month:"short"}), total:0, orders:0 }); }
    const monthMap = new Map(months.map(m => [m.key,m]));
    paid.forEach(o => { const raw=String(o.created_at||""); const d=new Date(raw.replace(" ","T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(raw)?"":"Z")); if(!Number.isNaN(d.getTime())) { const m=monthMap.get(d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")); if(m){m.total+=Number(o.seller_total||0);m.orders++;} } });
    const maxMonth=Math.max(1,...months.map(m=>m.total));
    const topProducts=[...products].sort((a,b)=>Number(b.units_sold||0)-Number(a.units_sold||0)).slice(0,4);
    const live=products.filter(p=>p.review_status==="approved"&&p.status==="live");
    const lowStock=live.map(p=>({...p,stockTotal:Object.values(p.stock_by_size||{}).reduce((n,v)=>n+Math.max(0,Number(v||0)),0)})).filter(p=>p.stockTotal<=5).sort((a,b)=>a.stockTotal-b.stockTotal);
    const totalUnits=products.reduce((n,p)=>n+Number(p.units_sold||0),0);
    const sumWindow=(days,older)=>paid.filter(o=>{const raw=String(o.created_at||"");const t=new Date(raw.replace(" ","T")+(/[zZ]|[+-]\d\d:?\d\d$/.test(raw)?"":"Z")).getTime();return Number.isFinite(t)&&t>=now.getTime()-older*86400000&&t<now.getTime()-days*86400000;}).reduce((n,o)=>n+Number(o.seller_total||0),0);
    const recent30=sumWindow(0,30),prev30=sumWindow(30,60),trend=prev30>0?Math.round((recent30-prev30)/prev30*100):null;
    const recentOrders=paid.filter(o=>{const raw=String(o.created_at||"");const t=new Date(raw.replace(" ","T")+(/[zZ]|[+-]\d\d:?\d\d$/.test(raw)?"":"Z")).getTime();return Number.isFinite(t)&&t>=now.getTime()-30*86400000;}).length;
    const insight=[];
    if(lowStock.length)insight.push({tone:"warn",title:"Restock opportunity",text:lowStock.length+" live product"+(lowStock.length===1?" has":"s have")+" five or fewer units. Check sizes before the next order.",href:"#/listings",action:"Review stock"});
    if(topProducts[0]&&Number(topProducts[0].units_sold||0)>0)insight.push({tone:"good",title:"Your leading product",text:topProducts[0].name+" has sold "+Number(topProducts[0].units_sold)+" unit"+(Number(topProducts[0].units_sold)===1?"":"s")+". Keep its best-selling sizes available.",href:"#/listings",action:"View listings"});
    const incomplete=live.filter(p=>!p.description||!p.back_image_url).length;
    if(incomplete)insight.push({tone:"info",title:"Improve product pages",text:incomplete+" live listing"+(incomplete===1?" could":"s could")+" benefit from a fuller description or an extra product photo.",href:"#/listings",action:"Improve listings"});
    if(!paid.length)insight.push({tone:"info",title:"Your first sale starts with discovery",text:"Share your live shop and product pages. Verified orders will reveal sales and product patterns here.",href:"#/listings",action:"View live products"});
    const bars=months.map(m=>"<div class=\"si-bar-col\" title=\""+esc(m.label)+" · "+inr(m.total)+" · "+m.orders+" paid orders\"><b>"+(m.total?inr(m.total):"—")+"</b><span class=\"si-bar\"><i style=\"height:"+Math.max(m.total?5:0,Math.round(m.total/maxMonth*100))+"%\"></i></span><small>"+esc(m.label)+"</small></div>").join("");
    const productsHtml=topProducts.length?topProducts.map((p,i)=>"<div class=\"si-product\"><span class=\"si-rank\">"+String(i+1).padStart(2,"0")+"</span><div class=\"si-product-info\"><b>"+esc(p.name)+"</b><small>"+esc(p.category||"Product")+" · "+Number(p.units_sold||0)+" sold</small></div><strong>"+Number(p.units_sold||0)+" <small>units</small></strong></div>").join(""):"<p class=\"muted sm\">Product performance will appear after sales.</p>";
    const advice=insight.slice(0,3).map(x=>"<article class=\"si-signal "+x.tone+"\"><div><b>"+esc(x.title)+"</b><p>"+esc(x.text)+"</p></div><a href=\""+x.href+"\">"+esc(x.action)+" →</a></article>").join("");
    return "<section class=\"sh-card seller-intel\"><div class=\"si-heading\"><div><p class=\"eyebrow\">DO SELLER INTELLIGENCE</p><h2>Know what is working.</h2><p class=\"muted sm\">Practical insights calculated from your existing listings and verified orders. No external analytics service.</p></div><span class=\"si-live\"><i></i> LIVE DATA</span></div>"+
      "<div class=\"si-summary\"><div><small>PAID ORDERS · LAST 30 DAYS</small><b>"+recentOrders+"</b></div><div><small>SALES · LAST 30 DAYS</small><b>"+inr(recent30)+"</b><em class=\""+(trend===null?"":trend>=0?"up":"down")+"\">"+(trend===null?"Comparison building":(trend>=0?"+":"")+trend+"% vs previous 30 days")+"</em></div><div><small>UNITS SOLD · ALL TIME</small><b>"+totalUnits+"</b></div></div>"+
      "<div class=\"si-grid\"><section class=\"si-panel\"><div class=\"si-panel-head\"><div><h3>Sales rhythm</h3><small>Verified sales · last 6 calendar months</small></div><b>"+inr(months.reduce((n,m)=>n+m.total,0))+"</b></div><div class=\"si-chart\">"+bars+"</div><p class=\"si-foot\">Based on the latest 300 orders available in Seller Hub. Empty months mean no recorded paid sales.</p></section>"+
      "<section class=\"si-panel\"><div class=\"si-panel-head\"><div><h3>Products customers choose</h3><small>Ranked by units sold</small></div><a href=\"#/listings\">All products →</a></div><div class=\"si-products\">"+productsHtml+"</div></section></div>"+
      "<div class=\"si-advice\"><div class=\"si-advice-title\"><span>DO</span><div><b>Action signals</b><small>Simple suggestions from your shop data</small></div></div><div class=\"si-signals\">"+advice+"</div></div>"+
      "<p class=\"si-disclaimer\">Insights are descriptive, not sales forecasts. DO only uses seller data already available in your account.</p></section>";
  }
  /* ---------- Dashboard ---------- */
  function dashboard() {
    const st = state.stats || {}, s = state.seller;
    const recent = (state.orders || []).slice(0, 5);
    const todo = [
      st.to_ship ? [`${st.to_ship} paid order${st.to_ship > 1 ? "s" : ""} to ship`, "#/orders", "Ship now"] : null,
      st.in_review ? [`${st.in_review} listing${st.in_review > 1 ? "s" : ""} waiting for DO review`, "#/listings?f=review", "View"] : null,
      st.rejected ? [`${st.rejected} listing${st.rejected > 1 ? "s" : ""} need changes`, "#/listings?f=rejected", "Fix"] : null,
      st.low_stock ? [`${st.low_stock} listing${st.low_stock > 1 ? "s" : ""} low on stock`, "#/listings", "Restock"] : null,
      !st.listings ? ["Add your first product to start selling", "#/new", "Add listing"] : null
    ].filter(Boolean);
    const banner = planActive() ? (new Date(state.plan.expires_at) - Date.now() < 5 * 86400000 ? `<div class="note warn"><b>Your DO Seller plan ends on ${fmtDate(state.plan.expires_at)}.</b> Renew now so your listings stay visible. <a class="sh-link" href="#/plan">Renew · ₹999</a></div>` : "")
      : `<div class="plan-banner"><div><b>${state.plan?.pending_payments ? "Your DO Seller plan payment is being checked" : "Activate your DO Seller plan to start selling"}</b><span>${state.plan?.pending_payments ? "The DO team verifies the UPI payment, usually within a few hours. Your listings go live once it's active." : "₹999 for 30 days · list products, open your shop page and build your DO × " + esc(s.shop_name) + " collab theme."}</span></div>${state.plan?.pending_payments ? "" : `<a class="sh-btn" href="#/plan">Activate · ₹999</a>`}</div>`;
    return `${banner}<div class="sh-head"><div><p class="eyebrow">Dashboard</p><h1 class="h1">Namaste, ${esc((state.customer?.name || "").split(" ")[0] || "seller")}</h1></div><a class="sh-btn" href="#/new">${icon("add")} Add listing</a></div>
      <div class="kpis">
        <div class="kpi hi"><span>Net earnings</span><b>${inr(st.net_earnings)}</b><small>After ${st.commission_pct}% DO commission</small></div>
        <div class="kpi"><span>Gross sales</span><b>${inr(st.gross_sales)}</b><small>Paid orders</small></div>
        <div class="kpi ${st.to_ship ? "warn" : ""}"><span>Orders to ship</span><b>${st.to_ship || 0}</b><small>${st.awaiting_payment || 0} awaiting payment</small></div>
        <div class="kpi"><span>Live listings</span><b>${st.live || 0}</b><small>${st.in_review || 0} in review · ${st.listings || 0} total</small></div>
      </div>
      ${sellerIntelligence()}
      <div class="cols">
        <section class="sh-card"><h2>To do</h2>${todo.length ? `<ul class="todo">${todo.map(([t, h, a]) => `<li><span>${t}</span><a class="sh-btn ghost sm" href="${h}">${a}</a></li>`).join("")}</ul>` : `<p class="muted">All caught up. Nice.</p>`}</section>
        <section class="sh-card"><h2>Recent orders</h2>${recent.length ? `<ul class="mini">${recent.map(o => `<li><div><b>#${esc(o.id)}</b><small>${fmtDate(o.created_at)} · ${o.items.length} item${o.items.length > 1 ? "s" : ""}</small></div>${pill(o.payment_status === "paid" ? (o.fulfil_status || o.order_status) : o.payment_status)}<b>${inr(o.seller_total)}</b></li>`).join("")}</ul><a class="sh-link" href="#/orders">All orders →</a>` : `<p class="muted">No orders yet. Share your listings on WhatsApp and Instagram to get the first one.</p>`}</section>
      </div>
      <section class="sh-card"><h2>Your shop</h2><div class="shopline"><div><small>Shop</small><b>${esc(s.shop_name)}</b></div><div><small>DO ID</small><b class="mono">${esc(state.customer?.member_id)}</b></div><div><small>Pickup</small><b>${esc(s.city)} · ${esc(s.pincode)}</b></div><div><small>Payout UPI</small><b class="mono">${esc(s.upi_id)}</b></div></div></section>`;
  }

  /* ---------- Listings ---------- */
  const statusOf = p => p.review_status === "approved" ? (p.status === "live" ? "live" : "hidden") : p.review_status;
  const stockSum = p => Object.values(p.stock_by_size || {}).reduce((n, v) => n + Number(v || 0), 0);
  function listings(params) {
    const f = params.get("f") || "all"; const all = state.products || [];
    const tabs = [["all", "All"], ["live", "Live"], ["review", "In review"], ["rejected", "Needs changes"], ["hidden", "Hidden"]];
    const list = all.filter(p => f === "all" || statusOf(p) === f);
    return `<div class="sh-head"><div><p class="eyebrow">Listings</p><h1 class="h1">Your products</h1></div><a class="sh-btn" href="#/new">${icon("add")} Add listing</a></div>
      <div class="tabs" role="tablist">${tabs.map(([id, l]) => `<a role="tab" href="#/listings?f=${id}" aria-selected="${f === id}">${l}<em>${id === "all" ? all.length : all.filter(p => statusOf(p) === id).length}</em></a>`).join("")}</div>
      ${list.length ? `<div class="table">${list.map(p => { const st = statusOf(p); const total = stockSum(p); return `<article class="trow" data-id="${esc(p.id)}">
        <img src="${esc(p.image_url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <div class="tmain"><b>${esc(p.name)}</b><small>${esc(p.category)} · ${p.units_sold || 0} sold</small>${p.review_note && st === "rejected" ? `<small class="bad-txt">DO note: ${esc(p.review_note)}</small>` : ""}</div>
        <div class="tprice"><b>${inr(p.price)}</b>${p.mrp ? `<s>${inr(p.mrp)}</s>` : ""}</div>
        <div class="tstock ${total <= 2 ? "low" : ""}"><b>${total}</b><small>in stock</small></div>
        <div>${pill(st, { live: "Live", hidden: "Hidden", review: "In review", rejected: "Needs changes", withdrawn: "Withdrawn" }[st])}</div>
        <div class="tact"><a class="sh-btn ghost sm" href="#/edit/${encodeURIComponent(p.id)}">Edit</a><button class="sh-btn ghost sm" data-stock="${esc(p.id)}">Stock</button><a class="sh-btn ghost sm" href="#/copy/${encodeURIComponent(p.id)}">Copy</a>${p.review_status === "approved" ? `<button class="sh-btn ghost sm" data-vis="${esc(p.id)}" data-live="${p.status !== "live"}">${p.status === "live" ? "Hide" : "Go live"}</button>` : ""}<button class="sh-btn ghost sm danger" data-del="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">Delete</button></div>
        <form class="stock-edit" data-stock-form="${esc(p.id)}" hidden>${SIZES.map(sz => `<label><span>${sz}</span><input type="number" min="0" max="9999" name="${sz}" value="${Number((p.stock_by_size || {})[sz] || 0)}"></label>`).join("")}<button class="sh-btn sm" type="submit">Save stock</button></form>
      </article>`; }).join("")}</div>` : `<div class="empty"><b>${all.length ? "Nothing in this tab" : "No listings yet"}</b><p>${all.length ? "Try another tab." : "Add your first product. The DO team reviews it, then it goes live in the store."}</p><a class="sh-btn" href="#/new">Add listing</a></div>`}`;
  }
  function bindListings() {
    $("#main").addEventListener("click", listingClick);
    $$("[data-stock-form]").forEach(f => f.addEventListener("submit", async e => {
      e.preventDefault(); const stock = {}; SIZES.forEach(sz => stock[sz] = Number(f.elements[sz].value || 0));
      try { const d = await api("/api/seller/products/" + encodeURIComponent(f.dataset.stockForm), { method: "PUT", body: JSON.stringify({ stock_only: true, stock_by_size: stock }) }); toast(d.message); await refresh(); }
      catch (err) { toast(err.message, true); }
    }));
  }
  async function listingClick(e) {
    const st = e.target.closest("[data-stock]"), vis = e.target.closest("[data-vis]"), del = e.target.closest("[data-del]");
    if (st) { const f = $(`[data-stock-form="${CSS.escape(st.dataset.stock)}"]`); f.hidden = !f.hidden; if (!f.hidden) f.querySelector("input").focus(); }
    if (vis) { try { await api(`/api/seller/products/${encodeURIComponent(vis.dataset.vis)}/visibility`, { method: "POST", body: JSON.stringify({ live: vis.dataset.live === "true" }) }); toast(vis.dataset.live === "true" ? "Listing is live" : "Listing hidden"); await refresh(); } catch (err) { toast(err.message, true); } }
    if (del) { if (!confirm("Delete this listing? Listings with orders are hidden instead.")) return; try { const d = await api("/api/seller/products/" + encodeURIComponent(del.dataset.del), { method: "DELETE" }); toast(d.message); await refresh(); } catch (err) { toast(err.message, true); } }
  }

  /* ---------- Add / edit listing ---------- */
  function editor(p, copyMode = false) {
    const v = p || { name: "", category: CATEGORIES[0], price: "", mrp: "", image_url: "", back_image_url: "", description: "", stock_by_size: {} };
    return `<div class="sh-head"><div><p class="eyebrow">${copyMode ? "Copy listing" : p ? "Edit listing" : "Add listing"}</p><h1 class="h1">${copyMode ? "Create a similar product" : p ? esc(p.name) : "New product"}</h1></div><a class="sh-btn ghost" href="#/listings">Cancel</a></div>
      ${p && p.review_status === "approved" ? `<div class="note">Saving changes to name, price, photo or description sends the listing back to DO review and hides it until approved. To change only stock, use <b>Stock</b> on the listings page.</div>` : ""}
      <div class="listing-guide"><b>DO SMART LISTING STUDIO</b><span>1. Add clear product photos.</span><span>2. Enter the product name, category and accurate description.</span><span>3. Set price and stock, then review before submitting to DO.</span><small>Only regular colour products are accepted here. Unique DO drops and auctions are managed separately by DO.</small></div><p class="note">No per-product listing fee. The ₹999 / 30-day store plan unlocks seller tools and themes; DO commission is 5% of each paid sale.</p>
      <div class="editor">
        <form id="prodForm" class="sh-card grid2" novalidate>
          ${field("name", "Product name", v.name, 'required maxlength="120" placeholder="Oversized acid-wash tee"')}
          <label class="fld"><span>Category</span><select name="category">${CATEGORIES.map(c => `<option ${c === v.category ? "selected" : ""}>${c}</option>`).join("")}</select><small class="err" data-err="category"></small></label>
          ${field("price", "Selling price (₹)", v.price, 'required type="number" min="49" max="200000" step="1" inputmode="numeric"', "What the buyer pays.")}
          ${field("mrp", "MRP (₹, optional)", v.mrp || "", 'type="number" min="49" step="1" inputmode="numeric"', "Shows a strike-through and % off.")}
          <label class="fld full"><span>Front photo · required</span><input name="image_url" value="${esc(v.image_url)}" required placeholder="Paste HTTPS link or upload a front photo" inputmode="url"><input class="file-input" type="file" name="front_upload" accept="image/jpeg,image/png,image/webp,image/avif"><div class="camera-tools"><button class="sh-btn ghost sm" type="button" id="cameraStart">Use live camera</button><button class="sh-btn ghost sm" type="button" id="cameraCapture" disabled>Capture photo</button><button class="sh-btn ghost sm" type="button" id="cameraStop" disabled>Stop camera</button></div><video id="sellerCamera" class="seller-camera" autoplay muted playsinline hidden></video><small class="hint" data-upload-status="front">Choose a JPG, PNG, WebP or AVIF photo (max 8 MB), paste an HTTPS image link, or capture a live photo. Camera starts only after you tap Use live camera.</small><small class="err" data-err="image_url"></small></label>
          <label class="fld full"><span>Back photo · optional, recommended for spin preview</span><input name="back_image_url" value="${esc(v.back_image_url || "")}" placeholder="Paste HTTPS link or upload a back photo" inputmode="url"><input class="file-input" type="file" name="back_upload" accept="image/jpeg,image/png,image/webp,image/avif"><small class="hint" data-upload-status="back">Optional: add a back photo for a second product view. One clear front photo is enough to submit.</small><small class="err" data-err="back_image_url"></small></label>
          <label class="fld full"><span>Description</span><textarea name="description" rows="4" maxlength="4000" placeholder="Fabric, GSM, fit, wash care…">${esc(v.description)}</textarea></label>
          <fieldset class="fld full"><legend>Stock by size</legend><div class="sizes">${SIZES.map(sz => `<label><span>${sz}</span><input type="number" min="0" max="9999" step="1" name="stock_${sz.replace(" ", "_")}" value="${Number((v.stock_by_size || {})[sz] || 0)}"></label>`).join("")}</div><small class="err" data-err="stock"></small></fieldset>
          <div class="full row"><button class="sh-btn" type="submit">${copyMode ? "Create copy and send for review" : p ? "Save and send for review" : "Send for DO review"}</button><div class="seller-price-breakdown full" aria-live="polite"><span>Estimated per-sale breakdown</span><strong id="earn">—</strong><small id="commissionPreview">Enter a selling price to see the 5% DO commission and your estimated amount.</small><small>Estimate only · excludes applicable taxes, shipping and other costs.</small></div></div>
        </form>
        <aside class="preview"><p class="eyebrow">Buyer preview</p><div class="turn-preview" id="sellerTurn"><img id="turnPreviewImage" src="${esc(v.image_url)}" alt="Front view preview"><div class="turn-controls"><button type="button" data-turn-side="front" aria-pressed="true">Front</button><button type="button" data-turn-side="back" aria-pressed="false" ${v.back_image_url ? "" : "disabled"}>Back</button></div><small>Buyer preview · check the front and optional back photo before submitting</small></div><div class="pcard"><div class="pimg"><img id="pvImg" alt="" src="${esc(v.image_url)}" onerror="this.style.visibility='hidden'" onload="this.style.visibility='visible'"></div><div class="pbody"><small id="pvCat">${esc(v.category)}</small><b id="pvName">${esc(v.name || "Product name")}</b><span class="by">by ${esc(state.seller?.shop_name || "")}</span><span id="pvPrice" class="pprice"></span></div></div></aside>
      </div>`;
  }
  function bindEditor(p, copyMode = false) {
    const f = $("#prodForm"); if (!f) return;
    // Reorganise the existing, validated form into a guided four-step flow.
    const getField = name => f.elements[name]?.closest(".fld");
    const nameField=getField("name"), categoryField=getField("category"), priceField=getField("price"), mrpField=getField("mrp");
    const frontField=getField("image_url"), backField=getField("back_image_url"), descriptionField=getField("description");
    const stockField=f.querySelector("fieldset.fld");
    const submitRow=f.querySelector(".full.row");
    const submitButton=submitRow?.querySelector('button[type="submit"]');
    const priceBreakdown=submitRow?.querySelector(".seller-price-breakdown");
    const wizard=document.createElement("div");
    wizard.className="listing-wizard full";
    wizard.id="listingWizard";
    wizard.innerHTML='<div class="wizard-progress"><div class="wizard-track"><i id="wizardProgress"></i></div><div class="wizard-steps"><span class="is-active" data-wizard-label="1"><b>01</b><small>Photos</small></span><span data-wizard-label="2"><b>02</b><small>Details</small></span><span data-wizard-label="3"><b>03</b><small>Price &amp; stock</small></span><span data-wizard-label="4"><b>04</b><small>Review</small></span></div></div>';
    const panels=[1,2,3,4].map(n=>{const el=document.createElement("section");el.className="listing-step full";el.dataset.stepPanel=String(n);if(n!==1)el.hidden=true;return el;});
    panels[0].innerHTML='<div class="wizard-intro"><p class="eyebrow">Step 01 / Visuals</p><h2>Show the product clearly</h2><p class="muted">Start with a clean front photo. A back photo is optional.</p></div>';
    panels[1].innerHTML='<div class="wizard-intro"><p class="eyebrow">Step 02 / Identity</p><h2>Give it a clear identity</h2><p class="muted">Use a clear name and only describe details you can confirm.</p></div>';
    panels[2].innerHTML='<div class="wizard-intro"><p class="eyebrow">Step 03 / Commercial details</p><h2>Set price and availability</h2><p class="muted">Check what buyers pay and the sizes you can fulfil.</p></div>';
    panels[3].innerHTML='<div class="wizard-intro"><p class="eyebrow">Step 04 / Final check</p><h2>Ready for DO review?</h2><p class="muted">Check your details before submitting. Your product is not live until approved by DO.</p></div><div class="wizard-review full" id="listingReview" aria-live="polite"></div><div class="note full">By submitting, you confirm that the product details, photos, price and stock are accurate and that you have permission to use the images.</div>';
    [frontField,backField].forEach(el=>el&&panels[0].append(el));
    [nameField,categoryField,descriptionField].forEach(el=>el&&panels[1].append(el));
    [priceField,mrpField,stockField,priceBreakdown].forEach(el=>el&&panels[2].append(el));
    if(submitButton)panels[3].append(submitButton);
    if(submitRow)submitRow.remove();
    const actions=document.createElement("div");
    actions.className="wizard-actions full";
    actions.innerHTML='<button class="sh-btn ghost" type="button" id="wizardBack" disabled>Back</button><span id="wizardStepText" class="muted sm">Step 1 of 4</span><button class="sh-btn" type="button" id="wizardNext">Continue</button>';
    wizard.append(...panels);
    f.prepend(wizard,actions);
    let wizardStep=1;
    const labels=$$("[data-wizard-label]",wizard), progress=$("#wizardProgress",wizard);
    const stepValid=step=>{
      if(step===1&&!f.elements.image_url.value.trim()){showErrors(f,{image_url:"Add a clear front photo before continuing."});toast("Add the front product photo first.",true);return false;}
      if(step===2&&!f.elements.name.value.trim()){showErrors(f,{name:"Enter a product name."});f.elements.name.focus();return false;}
      if(step===3){
        const price=Number(f.elements.price.value),mrp=Number(f.elements.mrp.value||0);
        if(!price||price<49||price>200000){showErrors(f,{price:"Enter a selling price between ₹49 and ₹2,00,000."});f.elements.price.focus();return false;}
        if(mrp&&mrp<price){showErrors(f,{mrp:"MRP must be equal to or higher than the selling price."});f.elements.mrp.focus();return false;}
        const badStock=SIZES.some(sz=>{const n=Number(f.elements["stock_"+sz.replace(" ","_")].value);return !Number.isInteger(n)||n<0||n>9999;});
        if(badStock){showErrors(f,{stock:"Stock must be a whole number from 0 to 9,999 for every size."});return false;}
      }
      return true;
    };
    const updateReview=()=>{
      const box=$("#listingReview",wizard);if(!box)return;
      const stock=SIZES.map(sz=>[sz,Number(f.elements["stock_"+sz.replace(" ","_")].value||0)]).filter(x=>x[1]>0);
      const total=stock.reduce((sum,x)=>sum+x[1],0);
      box.innerHTML='<div><small>PRODUCT</small><b>'+esc(f.elements.name.value||"Untitled product")+'</b><span>'+esc(f.elements.category.value)+'</span></div><div><small>PRICE</small><b>'+inr(f.elements.price.value||0)+'</b><span>'+(f.elements.mrp.value?"MRP "+inr(f.elements.mrp.value):"No MRP supplied")+'</span></div><div><small>AVAILABLE STOCK</small><b>'+total+' units</b><span>'+(stock.length?stock.map(x=>esc(x[0])+" × "+x[1]).join(" · "):"No stock entered")+'</span></div><div><small>PHOTOS</small><b>'+(f.elements.back_image_url.value?"Front + back photo":"Front photo added")+'</b><span>Sent with this listing for DO review</span></div><div class="review-description"><small>DESCRIPTION</small><p>'+esc(f.elements.description.value||"No description added.")+'</p></div>';
      const title=f.elements.name.value.trim(), category=f.elements.category.value.trim(), description=f.elements.description.value.trim();
      const checks=[
        {label:"Clear product title",ok:title.length>=10,points:20,tip:"Use a descriptive title with product type, style or material."},
        {label:"Product category",ok:!!category,points:10,tip:"Choose the closest accurate category."},
        {label:"Useful description",ok:description.length>=80,points:20,tip:"Add fit, fabric or material, features, care and what is included."},
        {label:"Front product photo",ok:!!f.elements.image_url.value.trim(),points:25,tip:"Add a clear front photo with the product easy to see."},
        {label:"Additional photo",ok:!!f.elements.back_image_url.value.trim(),points:10,tip:"Add a back or detail photo so buyers can inspect more."},
        {label:"Price and stock",ok:Number(f.elements.price.value)>=49&&total>0,points:15,tip:"Check the selling price and enter available size-wise stock."}
      ];
      const score=checks.reduce((n,x)=>n+(x.ok?x.points:0),0), missing=checks.filter(x=>!x.ok);
      const tips=missing.length?missing.slice(0,3).map(x=>"<li>"+esc(x.tip)+"</li>").join(""):"<li>Your key listing details are in place. Check spelling, photos and stock before submitting.</li>";
      box.insertAdjacentHTML("beforeend",'<section class="listing-coach"><div class="coach-top"><div><p class="eyebrow">DO LISTING COACH</p><h3>Listing readiness</h3><small>Practical checks on this device. Not a Google ranking prediction.</small></div><strong class="coach-score">'+score+'<small>/100</small></strong></div><div class="coach-meter"><i style="width:'+score+'%"></i></div><div class="coach-checks">'+checks.map(x=>'<span class="'+(x.ok?"is-ok":"")+'"><b>'+(x.ok?"✓":"·")+'</b>'+esc(x.label)+'</span>').join("")+'</div><div class="coach-tips"><b>'+(missing.length?"Improve before publishing":"Good listing foundation")+'</b><ul>'+tips+'</ul></div><div class="coach-search"><small>BUYER-FACING TITLE PREVIEW</small><b>'+esc(title||"Your product title")+'</b><span>'+esc(category||"Product")+" · "+inr(f.elements.price.value||0)+'</span></div></section>');
    };
    const updateWizard=()=>{
      panels.forEach((panel,i)=>panel.hidden=i+1!==wizardStep);
      labels.forEach(label=>{const n=Number(label.dataset.wizardLabel);label.classList.toggle("is-active",n===wizardStep);label.classList.toggle("is-done",n<wizardStep);});
      progress.style.width=((wizardStep-1)/3*100)+"%";
      $("#wizardBack",actions).disabled=wizardStep===1;
      $("#wizardNext",actions).hidden=wizardStep===4;
      $("#wizardStepText",actions).textContent="Step "+wizardStep+" of 4";
      if(wizardStep===4)updateReview();
    };
    $("#wizardNext",actions).addEventListener("click",()=>{if(stepValid(wizardStep)){wizardStep=Math.min(4,wizardStep+1);updateWizard();}});
    $("#wizardBack",actions).addEventListener("click",()=>{wizardStep=Math.max(1,wizardStep-1);updateWizard();});
    labels.forEach(label=>{label.setAttribute("role","button");label.tabIndex=0;const go=()=>{const target=Number(label.dataset.wizardLabel);if(target<=wizardStep)return;for(let n=wizardStep;n<target;n++)if(!stepValid(n))return;wizardStep=target;updateWizard();};label.addEventListener("click",go);label.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});});
    updateWizard();
    const turnImage = $("#turnPreviewImage"); let turnSide = "front";
    const setTurnSide = side => { turnSide = side; const src = side === "back" ? f.elements.back_image_url.value : f.elements.image_url.value; if (src) turnImage.src = src; $$("[data-turn-side]", f).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.turnSide === side))); };
    $$("[data-turn-side]", f).forEach(b => b.addEventListener("click", () => setTurnSide(b.dataset.turnSide)));
    let turnStartX = null; $("#sellerTurn")?.addEventListener("pointerdown", e => { turnStartX = e.clientX; }); $("#sellerTurn")?.addEventListener("pointerup", e => { if (turnStartX !== null && Math.abs(e.clientX - turnStartX) > 24 && f.elements.back_image_url.value) setTurnSide(e.clientX < turnStartX ? "back" : "front"); turnStartX = null; });
    const upload = async (file, side) => {
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast("Each photo must be 8 MB or smaller.", true); return; }
      const status = $(`[data-upload-status="${side}"]`, f); status.textContent = "Uploading photo…";
      const data = new FormData(); data.append("image", file);
      try {
        const response = await fetch("/api/seller/media", { method: "POST", credentials: "same-origin", body: data });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Photo upload failed.");
        f.elements[side === "front" ? "image_url" : "back_image_url"].value = result.url;
        status.textContent = "Uploaded and saved to your DO media library.";
        if (side === "front") setTurnSide("front"); else { $(`[data-turn-side="back"]`, f).disabled = false; setTurnSide("back"); }
        sync();
      } catch (error) { status.textContent = error.message; toast(error.message, true); }
    };
    let cameraStream = null;
    const cameraVideo = $("#sellerCamera");
    const cameraStart = $("#cameraStart"), cameraCapture = $("#cameraCapture"), cameraStop = $("#cameraStop");
    const stopCamera = () => {
      if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
      cameraStream = null;
      if (cameraVideo) { cameraVideo.srcObject = null; cameraVideo.hidden = true; }
      if (cameraStart) cameraStart.disabled = false;
      if (cameraCapture) cameraCapture.disabled = true;
      if (cameraStop) cameraStop.disabled = true;
    };
    cameraStart?.addEventListener("click", async () => {
      if (!navigator.mediaDevices?.getUserMedia) { toast("Live camera is not supported here. Use the photo upload button.", true); return; }
      try {
        cameraStart.disabled = true;
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1600 } }, audio: false });
        cameraVideo.srcObject = cameraStream; cameraVideo.hidden = false;
        await cameraVideo.play();
        cameraCapture.disabled = false; cameraStop.disabled = false;
        $("[data-upload-status=front]", f).textContent = "Live camera ready. Frame the product and tap Capture photo.";
      } catch (error) {
        stopCamera();
        toast(error.name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser settings." : "Could not start the camera. Use photo upload instead.", true);
      }
    });
    cameraCapture?.addEventListener("click", () => {
      if (!cameraVideo?.videoWidth || !cameraStream) return;
      const canvas = document.createElement("canvas");
      canvas.width = cameraVideo.videoWidth; canvas.height = cameraVideo.videoHeight;
      canvas.getContext("2d").drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => {
        if (!blob) { toast("Could not capture this photo. Try again.", true); return; }
        const file = new File([blob], "do-product-" + Date.now() + ".jpg", { type: "image/jpeg" });
        stopCamera(); upload(file, "front");
      }, "image/jpeg", 0.9);
    });
    cameraStop?.addEventListener("click", stopCamera);
    window.addEventListener("pagehide", stopCamera, { once: true });
    window.addEventListener("hashchange", stopCamera, { once: true });
    f.elements.front_upload.addEventListener("change", () => upload(f.elements.front_upload.files[0], "front"));
    f.elements.back_upload.addEventListener("change", () => upload(f.elements.back_upload.files[0], "back"));
    const sync = () => {
      const price = Number(f.elements.price.value || 0), mrp = Number(f.elements.mrp.value || 0), pct = state.seller?.commission_pct ?? 5;
      $("#pvName").textContent = f.elements.name.value || "Product name"; $("#pvCat").textContent = f.elements.category.value;
      $("#pvPrice").innerHTML = price ? inr(price) + (mrp > price ? ` <s>${inr(mrp)}</s> <em>${Math.round((1 - price / mrp) * 100)}% off</em>` : "") : "₹ —";
      const fee = Math.round(price * pct / 100), net = price - fee;
      $("#earn").textContent = price ? inr(net) + " estimated to you" : "—";
      $("#commissionPreview").textContent = price ? "Buyer price " + inr(price) + " · DO commission (" + pct + "%) " + inr(fee) + " · estimated seller amount " + inr(net) + "." : "Enter a selling price to see the " + pct + "% DO commission and your estimated amount.";
      const img = $("#pvImg"); if (img.getAttribute("src") !== f.elements.image_url.value) img.src = f.elements.image_url.value;
      if (turnImage) { $(`[data-turn-side="back"]`, f).disabled = !f.elements.back_image_url.value; if (turnSide === "front" && f.elements.image_url.value) turnImage.src = f.elements.image_url.value; else if (turnSide === "back" && f.elements.back_image_url.value) turnImage.src = f.elements.back_image_url.value; }
    };
    f.addEventListener("input", () => { sync(); if (wizardStep === 4) updateReview(); }); sync();
    f.addEventListener("submit", async e => {
      e.preventDefault(); if (wizardStep !== 4) { toast("Complete the four listing steps before submitting.", true); return; } showErrors(f);
      const fd = Object.fromEntries(new FormData(f)); delete fd.front_upload; delete fd.back_upload; const stock = {};
      SIZES.forEach(sz => { const k = "stock_" + sz.replace(" ", "_"); stock[sz] = Number(fd[k] || 0); delete fd[k]; });
      const body = { ...fd, price: Number(fd.price), mrp: fd.mrp ? Number(fd.mrp) : null, stock_by_size: stock };
      if (!body.image_url.trim()) { showErrors(f, { image_url: "Add a front photo by uploading an image or pasting an HTTPS link." }); toast("A front product photo is required.", true); return; }
      if (body.mrp !== null && body.mrp < body.price) { showErrors(f, { mrp: "MRP must be equal to or higher than the selling price." }); toast("Please check the MRP.", true); return; }
      const btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        const d = await api(p && !copyMode ? "/api/seller/products/" + encodeURIComponent(p.id) : "/api/seller/products", { method: p && !copyMode ? "PUT" : "POST", body: JSON.stringify(body) });
        toast(d.message); await refresh(false); location.hash = "#/listings?f=review";
      } catch (err) { showErrors(f, err.fields); toast(err.message, true); } finally { btn.disabled = false; }
    });
  }

  /* ---------- Orders ---------- */
  const orderStage = o => o.order_status === "cancelled" || o.order_status === "payment_rejected" ? "closed" : o.payment_status !== "paid" ? "payment" : (o.order_status === "delivered" ? "done" : (o.fulfil_status === "shipped" || o.order_status === "shipped") ? "shipped" : "ship");
  function orders(params) {
    const f = params.get("f") || "ship"; const all = state.orders || [];
    const tabs = [["ship", "To ship"], ["payment", "Awaiting payment"], ["shipped", "Shipped"], ["done", "Delivered"], ["all", "All"]];
    const list = all.filter(o => f === "all" || orderStage(o) === f);
    return `<div class="sh-head"><div><p class="eyebrow">Orders</p><h1 class="h1">Orders</h1></div></div>
      <div class="tabs" role="tablist">${tabs.map(([id, l]) => `<a role="tab" href="#/orders?f=${id}" aria-selected="${f === id}">${l}<em>${id === "all" ? all.length : all.filter(o => orderStage(o) === id).length}</em></a>`).join("")}</div>
      ${list.length ? `<div class="olist">${list.map(o => { const stg = orderStage(o); return `<article class="sh-card order">
        <header><div><b>Order #${esc(o.id)}</b><small>${fmtDate(o.created_at)} · ${esc(o.customer_name)} · ${esc(o.delivery_pincode)}</small></div><div class="row">${pill(o.payment_status)}${pill(o.fulfil_status || o.order_status)}</div></header>
        <ul class="items">${o.items.map(i => `<li><span>${esc(i.product_name)} · ${esc(i.size)} × ${i.quantity}</span><b>${inr(i.line_total)}</b></li>`).join("")}</ul>
        ${stg === "ship" || stg === "shipped" ? `<div class="ship"><div><small>Ship to</small><p>${esc(o.customer_name)} · <a href="tel:${esc(o.customer_phone)}">${esc(o.customer_phone)}</a><br>${esc(o.delivery_address)}, ${esc(o.delivery_pincode)}</p></div>
          <form class="ship-form" data-ship="${esc(o.id)}"><input name="courier" placeholder="Courier (e.g. Delhivery)" value="${esc(o.courier)}" maxlength="60"><input name="tracking" placeholder="Tracking number" value="${esc(o.tracking)}" maxlength="60"><button class="sh-btn ghost sm" type="button" data-packed="${esc(o.id)}">Mark packed</button><button class="sh-btn sm" type="submit">${o.fulfil_status === "shipped" ? "Update tracking" : "Mark shipped"}</button></form></div>`
          : stg === "payment" ? `<p class="muted sm">The buyer's address appears here once DO verifies the UPI payment. Don't ship before that.</p>` : ""}
        <footer><span>Your share after ${state.stats?.commission_pct ?? 5}% commission</span><b>${inr(Math.round(o.seller_total * (100 - (state.stats?.commission_pct ?? 5)) / 100))}</b></footer>
      </article>`; }).join("")}</div>` : `<div class="empty"><b>No orders here</b><p>${all.length ? "Try another tab." : "When a buyer orders one of your products, it shows up here."}</p></div>`}`;
  }
  function bindOrders() {
    const send = async (id, body) => { try { const d = await api(`/api/seller/orders/${encodeURIComponent(id)}/fulfil`, { method: "POST", body: JSON.stringify(body) }); toast(d.message); await refresh(); } catch (err) { toast(err.message, true); } };
    $$("[data-ship]").forEach(f => f.addEventListener("submit", e => { e.preventDefault(); send(f.dataset.ship, { status: "shipped", courier: f.elements.courier.value, tracking: f.elements.tracking.value }); }));
    $$("[data-packed]").forEach(b => b.addEventListener("click", () => { const f = b.closest("form"); send(b.dataset.packed, { status: "packed", courier: f.elements.courier.value, tracking: f.elements.tracking.value }); }));
  }

  /* ---------- Payments ---------- */
  function payments() {
    const st = state.stats || {}, pct = st.commission_pct ?? 5;
    const paid = (state.orders || []).filter(o => o.payment_status === "paid" && o.order_status !== "cancelled");
    return `<div class="sh-head"><div><p class="eyebrow">Payments</p><h1 class="h1">Earnings &amp; payouts</h1></div></div>
      <div class="kpis">
        <div class="kpi"><span>Gross sales</span><b>${inr(st.gross_sales)}</b><small>${paid.length} paid order${paid.length === 1 ? "" : "s"}</small></div>
        <div class="kpi"><span>DO commission · ${pct}%</span><b>− ${inr(st.commission)}</b><small>Plus ₹999 / month DO Seller plan</small></div>
        <div class="kpi hi"><span>Net earnings</span><b>${inr(st.net_earnings)}</b><small>Settled to ${esc(state.seller.upi_id)}</small></div>
        <div class="kpi"><span>Ready to settle</span><b>${inr(st.ready_to_settle)}</b><small>From delivered orders</small></div>
      </div>
      <section class="sh-card"><h2>How payouts work</h2><p class="muted">Buyers pay DO by UPI and the DO team verifies every payment. After an order is delivered, DO sends your share (order value minus ${pct}% commission) to your payout UPI ID and shares the UTR with you. You can change the UPI ID in <a class="sh-link" href="#/profile">Shop profile</a>.</p></section>
      <section class="sh-card"><h2>Statement</h2>${paid.length ? `<div class="stmt"><div class="sr head"><span>Order</span><span>Status</span><span>Sale</span><span>Commission</span><span>Your share</span></div>${paid.map(o => { const c = Math.round(o.seller_total * pct / 100); return `<div class="sr"><span>#${esc(o.id)}<small>${fmtDate(o.created_at)}</small></span><span>${pill(o.order_status)}</span><span>${inr(o.seller_total)}</span><span>− ${inr(c)}</span><b>${inr(o.seller_total - c)}</b></div>`; }).join("")}</div>` : `<p class="muted">No paid orders yet.</p>`}</section>`;
  }

  /* ---------- DO Seller plan (₹999 / 30 days) ---------- */
  function planPage() {
    const o = state.offer || {}, plan = (o.plans || {})[SELLER_PLAN_KEY] || { label: "DO Seller · 1 month", price: 999, days: 30 };
    const p = state.plan || {}, member = state.customer?.member_id || "DO";
    const link = ["desiofficials.com", "www.desiofficials.com"].includes(location.hostname) ? "https://razorpay.me/@dodesiofficials" : "";
    const phone = matchMedia("(pointer: coarse)").matches;
    const status = p.active ? `<span class="pill ok">Active until ${fmtDate(p.expires_at)}</span>` : p.pending_payments ? `<span class="pill wait">Payment in review</span>` : p.expires_at ? `<span class="pill bad">Ended ${fmtDate(p.expires_at)}</span>` : `<span class="pill">Not active</span>`;
    return `<div class="sh-head"><div><p class="eyebrow">DO Seller plan</p><h1 class="h1">${inr(plan.price)} <span class="muted" style="font-size:.5em">/ ${plan.days} days</span></h1></div>${status}</div>
      <div class="cols">
        <section class="sh-card"><h2>What you get</h2><ul class="perks">
          <li><b>List and sell</b><span>Add products with stock by size; DO reviews and publishes them to every DO shopper.</span></li>
          <li><b>Your shop page</b><span>A public page at desiofficials.com/#/shop/${esc(state.seller?.shop_slug || "your-shop")} with all your pieces.</span></li>
          <li><b>DO × ${esc(state.seller?.shop_name || "your label")} collab theme</b><span>Your own template with the DO logo, colours, headline and tagline.</span></li>
          <li><b>Safe UPI payments</b><span>DO collects and verifies every payment; you see the address only after it's paid.</span></li>
          <li><b>Seller Hub tools</b><span>Orders, tracking, earnings statement and payouts to your UPI ID.</span></li>
        </ul><p class="muted sm">${Number(state.seller?.commission_pct ?? 5)}% DO commission per paid order. Renewing adds 30 days to your current end date. If the plan ends, your listings are hidden until you renew.</p></section>
        <section class="sh-card"><h2>${p.active ? "Renew for 30 more days" : "Pay by UPI"}</h2>
          ${p.pending_payments ? `<div class="note">You have a payment waiting for DO review. You can still renew again after it's approved.</div>` : ""}
          ${link ? `<div class="payqr">${phone ? `<a class="sh-btn" href="${esc(link)}">Open Razorpay · pay ${inr(plan.price)} ↗</a>` : `<p class="muted sm center">Scan the Razorpay QR to pay ${inr(plan.price)}</p>`}<div class="qrbox">${window.DOQR ? window.DOQR.svg(link, 196) : ""}</div><p class="upi"><span>UPI ID</span><code>${esc(o.upi_id)}</code></p>
            <details class="altqr"><summary>QR not scanning? Use DO Razorpay payment QR</summary><img src="/img/do-upi-qr.webp" alt="DESI OFFICIALS Razorpay payment QR" width="320" height="400" loading="lazy"><small>Enter exactly ${inr(plan.price)} yourself.</small></details></div>
          <form id="planForm" class="planform" novalidate>
            <label class="fld"><span>12-digit UTR / UPI reference</span><input name="utr" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="e.g. 412345678901"><small class="hint">Find it in the transaction details of your UPI app.</small><small class="err" data-err="utr"></small></label>
            ${termsBox("accept_terms", " for sellers and the DO Seller plan")}
            <button class="sh-btn" type="submit" disabled>Submit payment · ${inr(plan.price)}</button>
          </form>` : `<div class="note warn">Preview only: live Razorpay payments are disabled here. Do not send money from a preview site.</div>`}
        </section>
      </div>`;
  }
  function bindPlan() {
    const f = $("#planForm"); if (!f) return;
    const btn = $("button[type=submit]", f), utr = f.elements.utr, terms = f.elements.accept_terms;
    const ready = () => { btn.disabled = !/^\d{12}$/.test(utr.value) || !terms.checked; };
    utr.addEventListener("input", () => { utr.value = utr.value.replace(/\D/g, "").slice(0, 12); ready(); });
    terms.addEventListener("change", ready);
    f.addEventListener("submit", async e => {
      e.preventDefault(); showErrors(f); btn.disabled = true;
      try { const d = await api("/api/membership/pay", { method: "POST", body: JSON.stringify({ plan: SELLER_PLAN_KEY, utr: utr.value, accept_terms: true }) }); toast(d.message || "Payment submitted"); await loadMe(); route(); }
      catch (err) { showErrors(f, err.fields || { utr: err.message }); toast(err.message, true); ready(); }
    });
  }

  /* ---------- Collab theme: DO × your label ---------- */
  function collabPreview(c) {
    const t = TEMPLATES[c.template] || TEMPLATES.frequency, s = state.seller || {};
    return `<div class="collab collab-${esc(c.template)}" id="collabPv" style="--c-bg:${t[1]};--c-ink:${t[2]};--c-acc:${esc(c.accent)}">
      <div class="collab-lock"><span class="collab-do" aria-hidden="true"></span><span class="collab-x">×</span><b>${esc(s.shop_name)}</b></div>
      <h2 class="collab-h">${esc(c.headline || s.shop_name)}</h2>${c.tagline ? `<p class="collab-t">${esc(c.tagline)}</p>` : ""}
      <p class="collab-meta">${esc(s.city || "")} · DO seller</p><small class="collab-legal">DO logo used under licence from Desi Officials. © Desi Officials.</small></div>`;
  }
  function collabPage() {
    const s = state.seller;
    if (!planActive()) return `<div class="sh-head"><div><p class="eyebrow">Collab theme</p><h1 class="h1">DO × ${esc(s.shop_name)}</h1></div></div>
      <section class="sh-card center locked">${collabPreview({ template: "frequency", accent: "#c6ff1a", headline: s.shop_name, tagline: "Your collab theme with DO" })}
      <h2 style="margin-top:20px">Unlock with the DO Seller plan</h2><p class="muted">Build your own collab theme with the DO logo for your shop page. Included in the ₹999 / month DO Seller plan.</p><a class="sh-btn" href="#/plan">See the DO Seller plan</a></section>`;
    const c = state.collab || { template: "frequency", accent: "#c6ff1a", headline: "", tagline: "" };
    return `<div class="sh-head"><div><p class="eyebrow">Collab theme</p><h1 class="h1">DO × ${esc(s.shop_name)}</h1></div><a class="sh-btn ghost" href="/#/shop/${encodeURIComponent(s.shop_slug)}" target="_blank" rel="noopener">View my shop page ↗</a></div>
      <div class="collab-wrap">
        <form id="collabForm" class="sh-card" novalidate>
          <fieldset class="fld"><legend>Template</legend><div class="tpls">${Object.entries(TEMPLATES).map(([k, t]) => `<label class="tpl"><input type="radio" name="template" value="${k}" ${k === c.template ? "checked" : ""}><span class="tpl-sw" style="background:${t[1]};color:${t[2]}">DO ×</span><b>${t[0]}</b><small>${t[3]}</small></label>`).join("")}</div></fieldset>
          <fieldset class="fld"><legend>Accent colour</legend><div class="swatches">${SWATCHES.map(h => `<label class="sw" style="--sw:${h}"><input type="radio" name="accent" value="${h}" ${h === c.accent ? "checked" : ""} aria-label="${h}"><i></i></label>`).join("")}<label class="sw custom" title="Pick any colour"><input type="color" name="accent_custom" value="${esc(c.accent)}" aria-label="Custom accent colour"></label></div></fieldset>
          ${field("headline", "Headline", c.headline || "", 'maxlength="60" placeholder="' + esc(s.shop_name) + ' drop 01"', "Big title on your shop page.")}
          ${field("tagline", "Tagline", c.tagline || "", 'maxlength="140" placeholder="Hand-printed in Jaipur. Worn everywhere."')}
          <p class="muted sm">The DO logo, "DO ×" lockup and templates belong to Desi Officials. You may show them only on your DO shop page while your plan is active. <a class="sh-link" href="/terms.html#collab" target="_blank" rel="noopener">Collab terms</a></p>
          <div class="row"><button class="sh-btn" type="submit">Save collab theme</button></div>
        </form>
        <aside class="collab-side"><p class="eyebrow">Live preview</p><div id="collabBox">${collabPreview(c)}</div></aside>
      </div>`;
  }
  function bindCollab() {
    const f = $("#collabForm"); if (!f) return;
    const read = () => { const custom = f.elements.accent_custom.value; const picked = $("input[name=accent]:checked", f)?.value; return { template: $("input[name=template]:checked", f)?.value || "frequency", accent: f._custom ? custom : (picked || custom), headline: f.elements.headline.value.trim(), tagline: f.elements.tagline.value.trim() }; };
    const sync = () => { $("#collabBox").innerHTML = collabPreview(read()); };
    f.addEventListener("input", e => { if (e.target.name === "accent_custom") { f._custom = true; $$("input[name=accent]", f).forEach(r => r.checked = false); } if (e.target.name === "accent") f._custom = false; sync(); });
    f.addEventListener("submit", async e => {
      e.preventDefault(); const btn = $("button[type=submit]", f); btn.disabled = true;
      try { const d = await api("/api/seller/collab", { method: "POST", body: JSON.stringify(read()) }); state.collab = d.collab; toast(d.message); }
      catch (err) { toast(err.message, true); } finally { btn.disabled = false; }
    });
  }
  const planLock = what => `<section class="sh-card narrow center"><span class="sh-seal">${icon("plan")}</span><h1 class="h1">Activate the DO Seller plan</h1><p class="muted">${what} needs an active DO Seller plan (₹999 for 30 days).${state.plan?.pending_payments ? " Your payment is being checked by the DO team." : ""}</p><div class="row center"><a class="sh-btn" href="#/plan">${state.plan?.pending_payments ? "See plan status" : "Activate · ₹999"}</a><a class="sh-btn ghost" href="#/dashboard">Back to dashboard</a></div></section>`;

  /* ---------- Profile + help ---------- */
  function profile() {
    const s = state.seller;
    return `<div class="sh-head"><div><p class="eyebrow">Shop profile</p><h1 class="h1">${esc(s.shop_name)}</h1></div></div>
      <form id="applyForm" class="sh-card grid2" novalidate>
        <label class="fld"><span>Shop name</span><input value="${esc(s.shop_name)}" disabled><small class="hint">Contact the DO team to rename an approved shop.</small></label><input type="hidden" name="shop_name" value="${esc(s.shop_name)}">
        <label class="fld"><span>Main category</span><select name="category">${CATEGORIES.map(c => `<option ${c === s.category ? "selected" : ""}>${c}</option>`).join("")}</select></label>
        ${field("phone", "Mobile number", s.phone, 'required inputmode="numeric" maxlength="13"')}
        ${field("upi_id", "UPI ID for payouts", s.upi_id, 'required autocapitalize="off"')}
        ${field("city", "Pickup city", s.city, 'required maxlength="60"')}
        ${field("pincode", "Pickup pincode", s.pincode, 'required inputmode="numeric" maxlength="6"')}
        ${field("gstin", "GSTIN (optional)", s.gstin, 'maxlength="15"')}
        <section class="fld full sh-map-pin"><span>Public shop location for DO Maps</span><p class="hint">Only set this while you are physically at your public shop entrance. Never publish a home or private pickup address. Shoppers will see this pin only while your shop and seller plan are active.</p>
          <div class="row"><button class="sh-btn ghost sm" type="button" id="setShopPin">Use this device's location</button><span class="muted sm" id="shopPinStatus">${s.map_location_public ? "Public shop pin is enabled." : "No public map pin set."}</span></div>
          <div class="grid2"><label class="fld"><span>Latitude</span><input name="store_latitude" type="number" step="any" min="-90" max="90" value="${s.store_latitude ?? ""}" placeholder="Use location button"></label><label class="fld"><span>Longitude</span><input name="store_longitude" type="number" step="any" min="-180" max="180" value="${s.store_longitude ?? ""}" placeholder="Use location button"></label></div>
          <label class="check full"><input type="checkbox" name="map_location_public" ${s.map_location_public ? "checked" : ""}> <span>I confirm this is my public shop location (not my home) and agree to show it to DO shoppers on the map.</span></label>
          <small class="err" data-err="map_location"></small>
        </section>
        <label class="fld"><span>DO ID</span><input value="${esc(state.customer?.member_id)}" disabled></label>
        <label class="fld full"><span>About your label</span><textarea name="about" rows="3" maxlength="600">${esc(s.about)}</textarea></label>
        <input type="checkbox" name="agree" checked hidden>
        <div class="full row"><button class="sh-btn" type="submit">Save profile</button><span class="muted sm">Seller since ${fmtDate(s.decided_at || s.created_at)}</span></div>
      </form>`;
  }
  function help() {
    return `<div class="sh-head"><div><p class="eyebrow">Help &amp; policies</p><h1 class="h1">Selling on DO</h1></div></div>
      <div class="sh-faq">
        <details open><summary>Listing rules</summary><p>Original products only, with real photos and correct stock. No copies of other brands, no misleading MRP. The DO team reviews new and edited listings before they go live.</p></details>
        <details><summary>DO Seller plan</summary><p>₹999 for 30 days, paid by UPI to DO and verified by the DO team. While it's active you can list products, your shop page is open and your collab theme is live. Renewing adds 30 days. If it ends, your listings are hidden until you renew. Full details are in the <a class="sh-link" href="/terms.html#sellers" target="_blank" rel="noopener">DO Terms &amp; Conditions</a>.</p></details>
        <details><summary>Commission and payouts</summary><p>On top of the plan, DO keeps the commission shown in your hub on each paid order and settles the rest to your payout UPI ID after delivery, with the UTR as proof.</p></details>
        <details><summary>Shipping</summary><p>Ship within 2 days of DO verifying the payment, and add the courier and tracking number in Orders. The buyer's address appears only after the payment is verified.</p></details>
        <details><summary>Returns and cancellations</summary><p>If a buyer reports a wrong or damaged item, the DO team contacts you to arrange a replacement or refund. Repeated problems can pause a shop.</p></details>
        <details><summary>Unique DO</summary><p>Unique DO auctions are DO's own one-of-one drops and are not open to sellers.</p></details>
      </div>`;
  }

  /* ---------- Router ---------- */
  async function refresh(rerender = true) { await Promise.all([loadMe(), loadProducts(), loadOrders()]); if (rerender) route(); }
  function route() {
    const main = $("#main"); main.removeEventListener("click", listingClick);
    const [path, qs] = (location.hash.replace(/^#\/?/, "") || "").split("?"); const params = new URLSearchParams(qs || "");
    const parts = path.split("/").filter(Boolean); const page = parts[0] || "dashboard";
    const s = state.seller;
    let html, bind = () => { }, title = "DO Seller Hub";
    if (!state.customer) { html = landing(); title = "Sell on DO · DO Seller Hub"; }
    else if (!s || (s.status === "rejected" && page !== "help") || page === "apply" && s.status !== "approved") { html = applyForm(s || {}); bind = bindApply; title = "Open your shop · DO Seller Hub"; }
    else if (s.status === "pending" && page === "plan") { html = planPage(); bind = bindPlan; title = "DO Seller plan · DO Seller Hub"; }
    else if (s.status === "pending" && page !== "help") html = pendingView();
    else if (s.status === "paused" && !["listings", "orders", "help", "payments"].includes(page)) html = pausedView();
    else if (page === "listings") { html = listings(params); bind = bindListings; title = "Listings · DO Seller Hub"; }
    else if (page === "plan") { html = planPage(); bind = bindPlan; title = "DO Seller plan · DO Seller Hub"; }
    else if (page === "collab") { html = collabPage(); bind = bindCollab; title = "Collab theme · DO Seller Hub"; }
    else if (page === "new" && !planActive()) { html = planLock("Adding listings"); title = "Add listing · DO Seller Hub"; }
    else if (page === "new") { html = editor(null); bind = () => bindEditor(null); title = "Add listing · DO Seller Hub"; }
    else if (page === "copy") { const source = (state.products || []).find(x => x.id === decodeURIComponent(parts[1] || "")); const copy = source ? { ...source, id: undefined, name: source.name + " (copy)", review_status: undefined, status: undefined } : null; html = copy ? editor(copy, true) : `<div class="empty"><b>Product to copy not found</b><a class="sh-btn" href="#/listings">Back to listings</a></div>`; bind = () => copy && bindEditor(copy, true); title = "Copy listing · DO Seller Hub"; }
    else if (page === "edit") { const p = (state.products || []).find(x => x.id === decodeURIComponent(parts[1] || "")); html = p ? editor({ ...p, mrp: p.mrp || "" }) : `<div class="empty"><b>Listing not found</b><a class="sh-btn" href="#/listings">Back to listings</a></div>`; bind = () => p && bindEditor(p); }
    else if (page === "orders") { html = orders(params); bind = bindOrders; title = "Orders · DO Seller Hub"; }
    else if (page === "payments") { html = payments(); title = "Payments · DO Seller Hub"; }
    else if (page === "profile") { html = profile(); bind = bindApply; title = "Shop profile · DO Seller Hub"; }
    else if (page === "help") html = help();
    else html = dashboard();
    if (s && ["approved", "paused"].includes(s.status)) sideNav(page === "edit" ? "listings" : page); else { $("#side").hidden = true; $("#navBtn").hidden = true; $("#shell").classList.remove("has-side"); }
    main.innerHTML = html; document.title = title; bind(); main.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  (async function boot() {
    try {
      const signedIn = await loadMe();
      if (signedIn && state.seller) await Promise.all([loadProducts(), loadOrders()]);
    } catch (err) {
      $("#main").innerHTML = `<div class="empty"><b>Seller Hub is unavailable right now</b><p>${esc(err.message)}</p><a class="sh-btn" href="/seller.html">Try again</a></div>`;
      return;
    }
    topBar(); route();
  })();
})();
