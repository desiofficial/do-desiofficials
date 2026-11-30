/* DO — Perplexity Build: storefront app (hash routing, no build step). */
(function () {
  "use strict";
  const S = window.DOStore;
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const app = $("#app");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const THEMES = [
    { id: "frequency", name: "Frequency", tag: "Default", mood: "Your campaign energy. Jet black, bone white and a volt-lime signal, straight from Enter the Frequency.", sw: [["#0a0a0a", "Ink"], ["#f2f0eb", "Bone"], ["#c6ff1a", "Volt"], ["#1b1b1b", "Carbon"]] },
    { id: "studio", name: "Studio", tag: "Premium", mood: "The white product-shoot look. Gallery off-white, pure black type. Quiet luxury that lets the garment talk.", sw: [["#f4f2ee", "Paper"], ["#111111", "Ink"], ["#d9d5cd", "Stone"], ["#ffffff", "White"]] },
    { id: "jaipur", name: "Pink City", tag: "Desi edit", mood: "A night in Jaipur. Deep maroon-black, Hawa Mahal pink and saffron. Made for festive and Rajasthan drops.", sw: [["#170c11", "Night"], ["#ff7aa2", "Hawa pink"], ["#ffb020", "Saffron"], ["#fbeee6", "Marble"]] },
    { id: "chrome", name: "Chrome", tag: "Tech drop", mood: "Graphite and steel with an electric-cyan pulse, for technical outerwear and future collabs.", sw: [["#0f1115", "Graphite"], ["#e6ebf0", "Steel"], ["#46e0ff", "Pulse"], ["#2c333d", "Gunmetal"]] }
  ];

  /* ---------- Shell ---------- */
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2400); }

  function renderThemeDots() {
    const cur = S.theme();
    $("#themeDots").innerHTML = THEMES.map(t => `<button class="theme-dot" style="background:linear-gradient(135deg,${t.sw[0][0]} 50%,${t.sw[2][0]} 50%)" aria-label="${t.name} theme" title="${t.name}" aria-pressed="${t.id === cur}" data-theme-set="${t.id}"></button>`).join("");
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-theme-set]");
    if (b) { S.setTheme(b.dataset.themeSet); renderThemeDots(); if (location.hash.startsWith("#/themes")) route(); toast(THEMES.find(t => t.id === b.dataset.themeSet).name + " theme on"); }
  });

  $("#menuBtn").addEventListener("click", () => { const n = $("#nav"); const o = n.classList.toggle("open"); $("#menuBtn").setAttribute("aria-expanded", o); });
  $("#nav").addEventListener("click", e => { if (e.target.closest("a")) $("#nav").classList.remove("open"); });

  /* ---------- Bag ---------- */
  let catalog = [];
  const byId = id => catalog.find(p => p.id === id);
  function openBag() { renderBag(); $("#drawer").classList.add("open"); $("#scrim").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false"); }
  function closeBag() { $("#drawer").classList.remove("open"); $("#scrim").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); }
  $("#bagBtn").addEventListener("click", openBag);
  $("#closeBag").addEventListener("click", closeBag);
  $("#scrim").addEventListener("click", closeBag);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeBag(); });

  function cartLines() { return S.cart().map(l => ({ ...l, p: byId(l.id) })).filter(l => l.p); }
  function cartTotal() { return cartLines().reduce((s, l) => s + l.p.price * l.qty, 0); }
  function updateCount() { const n = S.cart().reduce((s, l) => s + l.qty, 0); const c = $("#bagCount"); c.textContent = n; c.dataset.empty = n === 0; }
  document.addEventListener("cart:change", () => { updateCount(); if ($("#drawer").classList.contains("open")) renderBag(); if (location.hash.startsWith("#/checkout")) route(); });

  function lineHTML(l, compact) {
    const max = Math.min(10, Number(l.p.stock[l.size] ?? 10));
    return `<div class="line"><img src="${esc(l.p.image)}" alt="" loading="lazy"><div><b>${esc(l.p.name)}</b><span>Size ${esc(l.size)} · ${S.inr(l.p.price)}</span>
      ${compact ? `<span style="display:block">Qty ${l.qty}</span>` : `<div><div class="qty" role="group" aria-label="Quantity"><button data-q="-1" data-id="${l.id}" data-size="${esc(l.size)}" aria-label="Decrease">−</button><span>${l.qty}</span><button data-q="1" data-id="${l.id}" data-size="${esc(l.size)}" aria-label="Increase" ${l.qty >= max ? "disabled" : ""}>+</button></div></div><button class="remove" data-rm="${l.id}" data-size="${esc(l.size)}">Remove</button>`}
      </div><span class="price">${S.inr(l.p.price * l.qty)}</span></div>`;
  }
  function renderBag() {
    const lines = cartLines();
    $("#bagBody").innerHTML = lines.length ? lines.map(l => lineHTML(l)).join("") : `<div class="empty" style="margin-top:24px"><b>Your bag is empty</b>Pick a size on any product to add it here.</div>`;
    $("#bagFoot").innerHTML = lines.length ? `<div class="total-row"><span>Subtotal</span><span>${S.inr(cartTotal())}</span></div><p class="note">Prices are confirmed by the server at checkout. Payment by UPI.</p><a class="btn solid block" href="#/checkout" id="toCheckout">Checkout →</a>` : `<a class="btn block" href="#/shop">Browse the shop</a>`;
    const tc = $("#toCheckout"); if (tc) tc.addEventListener("click", closeBag);
    $("#bagFoot a[href='#/shop']")?.addEventListener("click", closeBag);
  }
  document.addEventListener("click", e => {
    const q = e.target.closest("[data-q]");
    if (q) { const c = S.cart(); const l = c.find(x => x.id === q.dataset.id && x.size === q.dataset.size); if (l) { l.qty += Number(q.dataset.q); S.setCart(c.filter(x => x.qty > 0)); } }
    const rm = e.target.closest("[data-rm]");
    if (rm) S.setCart(S.cart().filter(x => !(x.id === rm.dataset.rm && x.size === rm.dataset.size)));
    const qs = e.target.closest("[data-add]");
    if (qs) { e.preventDefault(); S.addToCart(qs.dataset.add, qs.dataset.size, 1); const p = byId(qs.dataset.add); toast(`Added ${p.name} · ${qs.dataset.size}`); }
  });

  /* ---------- Components ---------- */
  function isAuction(p) { return p.type === "auction"; }
  function timeLeft(iso) {
    const ms = new Date(iso) - Date.now(); if (!(ms > 0)) return "Ended";
    const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return d ? `${d}d ${h}h left` : `${h}h ${m}m left`;
  }
  function card(p) {
    const sizes = S.sizesOf(p); const total = S.totalStock(p);
    const sold = p.status === "soldout" || total === 0;
    const badge = isAuction(p) ? `<span class="badge">Unique · bid</span>` : sold ? `<span class="badge muted">Sold out</span>` : total <= 5 ? `<span class="badge muted">Only ${total} left</span>` : "";
    const actions = isAuction(p)
      ? `<span class="note">${p.auctionEnd ? timeLeft(p.auctionEnd) : ""}</span>`
      : `<div class="quick-sizes" aria-label="Quick add a size">${sizes.map(s => `<button class="qs" data-add="${p.id}" data-size="${esc(s)}" ${sold || !(p.stock[s] > 0) ? "disabled" : ""} aria-label="Add size ${esc(s)}">${esc(s === "One Size" ? "OS" : s)}</button>`).join("")}</div>`;
    return `<article class="card reveal">
      <a class="card-link" href="#/p/${encodeURIComponent(p.id)}" aria-label="${esc(p.name)}"></a>
      <div class="card-media">${badge}<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>
      <div class="card-body"><span class="eyebrow">${esc(p.category)}</span><h3 class="card-title">${esc(p.name)}</h3>
        <div class="card-row"><span class="price">${isAuction(p) ? `<small>from</small>${S.inr(p.currentBid || p.startingBid)}` : S.inr(p.price)}</span></div>
        ${actions}
      </div></article>`;
  }
  function skeletonGrid(n = 4) { return `<div class="grid">${Array.from({ length: n }, () => `<div class="skeleton" style="aspect-ratio:4/6"></div>`).join("")}</div>`; }

  function observeReveal() {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .08 });
    $$(".reveal").forEach(el => io.observe(el));
  }

  /* ---------- Pages ---------- */
  function home() {
    const live = catalog.filter(p => p.status === "live");
    const featured = live.filter(p => !isAuction(p)).slice(0, 4);
    const unique = live.find(isAuction);
    const cats = new Set(catalog.map(p => p.category)).size;
    return `
    <section class="hero">
      <div class="hero-media"><img src="img/hero-model.webp" alt="Model in the DO Frequency track jacket and joggers" fetchpriority="high"></div>
      <div class="wrap">
        <p class="eyebrow">Desi Officials · Drop 2026</p>
        <h1 class="display">Beyond <span class="accent">fashion.</span></h1>
        <p class="lede">Don't follow the drop. Become it. Limited streetwear, one-of-one Unique DOs and the everyday DO uniform.</p>
        <div class="hero-actions"><a class="btn solid" href="#/shop">Shop the drop →</a><a class="btn" href="#/shop?c=unique-do">Bid on a Unique DO</a></div>
        <div class="hero-meta"><div><b>${live.length}</b><span>Pieces live</span></div><div><b>${cats}</b><span>Collections</span></div><div><b>UPI</b><span>Fast checkout</span></div></div>
      </div>
    </section>
    <div class="ticker" aria-hidden="true"><div class="ticker-track">${Array(2).fill(["Beyond fashion", "✳", "Limited drops", "✳", "Till infinite", "✳", "Made in India", "✳", "Enter the frequency", "✳"].map(t => `<span>${t}</span>`).join("")).join("")}</div></div>

    <section class="section"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">01 · The DO uniform</p><h2 class="display">Latest drop</h2></div><p>Tap a size to drop it straight into your bag. Greyed sizes are sold out, so what you see is what's on the shelf.</p></div>
      <div class="grid">${featured.map(card).join("") || `<div class="empty"><b>New drop loading</b>Products added in the admin studio show up here.</div>`}</div>
      <div style="margin-top:32px"><a class="btn ghost" href="#/shop">View all products →</a></div>
    </div></section>

    ${unique ? `<section class="section"><div class="wrap split">
      <img src="${esc(unique.image)}" alt="${esc(unique.name)}" loading="lazy" class="reveal">
      <div class="reveal"><p class="eyebrow">02 · Members only</p><h2 class="display">Not everyone gets a <span class="accent">Unique DO.</span></h2>
        <p>${esc(unique.description)}</p>
        <div class="hero-meta" style="margin:0 0 28px"><div><b>${S.inr(unique.currentBid || unique.startingBid)}</b><span>${unique.currentBid ? "Current bid" : "Starting bid"}</span></div><div><b>${unique.auctionEnd ? timeLeft(unique.auctionEnd) : "Open"}</b><span>Auction</span></div></div>
        <a class="btn solid" href="#/p/${encodeURIComponent(unique.id)}">See the piece →</a></div>
    </div></section>` : ""}

    <section class="section"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">03 · Why DO</p><h2 class="display">Built to stand out</h2></div></div>
      <div class="pillars reveal">
        <div><span class="num">01</span><b>Premium cotton</b><p>Heavyweight fabrics that hold their shape wash after wash.</p></div>
        <div><span class="num">02</span><b>Limited runs</b><p>Every drop is numbered. When a size is gone, it's gone.</p></div>
        <div><span class="num">03</span><b>One-of-one</b><p>Unique DOs are single pieces, auctioned to members.</p></div>
        <div><span class="num">04</span><b>Desi by design</b><p>Designed in India, for the new generation.</p></div>
      </div>
    </div></section>

    <section class="section"><div class="wrap split">
      <div class="reveal"><p class="eyebrow">04 · Lookbook</p><h2 class="display">It's more than clothes.</h2><p>It's a lifestyle. Explore the Beyond Fashion and Enter the Frequency campaigns.</p><a class="btn" href="#/lookbook">Open the lookbook →</a></div>
      <img src="img/beyond.webp" alt="Beyond Fashion campaign artwork" loading="lazy" class="reveal">
    </div></section>`;
  }

  function shop(params) {
    const cats = [...new Set(catalog.map(p => p.category))];
    const c = params.get("c") || "all"; const q = (params.get("q") || "").toLowerCase(); const sort = params.get("s") || "new";
    let list = catalog.filter(p => (c === "all" || slug(p.category) === c) && (!q || (p.name + " " + p.category + " " + p.description).toLowerCase().includes(q)));
    const cmp = { new: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)), low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, stock: (a, b) => S.totalStock(b) - S.totalStock(a) }[sort];
    list.sort(cmp);
    const link = (k, v) => { const p = new URLSearchParams(params); if (v === "all" || v === "") p.delete(k); else p.set(k, v); const s = p.toString(); return "#/shop" + (s ? "?" + s : ""); };
    return `<section class="section" style="padding-top:48px"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Shop</p><h2 class="display">All products</h2></div><p>${list.length} ${list.length === 1 ? "piece" : "pieces"}${c !== "all" ? " in " + esc(cats.find(x => slug(x) === c) || c) : ""}</p></div>
      <div class="toolbar">
        <div class="chips" role="group" aria-label="Filter by collection">
          <a class="chip" href="${link("c", "all")}" aria-pressed="${c === "all"}" style="display:inline-flex;align-items:center">All</a>
          ${cats.map(x => `<a class="chip" href="${link("c", slug(x))}" aria-pressed="${c === slug(x)}" style="display:inline-flex;align-items:center">${esc(x)}</a>`).join("")}
        </div>
        <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">Search</span><input id="q" type="search" placeholder="Search hoodies, joggers…" value="${esc(params.get("q") || "")}"></label>
        <label><span class="sr-only">Sort</span><select class="sort" id="sort">
          <option value="new" ${sort === "new" ? "selected" : ""}>Newest</option><option value="low" ${sort === "low" ? "selected" : ""}>Price: low to high</option><option value="high" ${sort === "high" ? "selected" : ""}>Price: high to low</option><option value="stock" ${sort === "stock" ? "selected" : ""}>Most in stock</option></select></label>
      </div>
      ${list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<div class="empty"><b>Nothing matches that yet</b>Try another word or <a href="#/shop" class="accent">clear the filters</a>.</div>`}
    </div></section>`;
  }
  function bindShop(params) {
    const q = $("#q"); let t;
    q?.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { const p = new URLSearchParams(params); q.value ? p.set("q", q.value) : p.delete("q"); history.replaceState(null, "", "#/shop?" + p); render(true); }, 220); });
    $("#sort")?.addEventListener("change", e => { const p = new URLSearchParams(params); p.set("s", e.target.value); location.hash = "#/shop?" + p; });
  }

  function pdp(id) {
    const p = byId(id);
    if (!p) return `<div class="wrap"><div class="empty" style="margin:80px 0"><b>That product isn't available</b><a class="accent" href="#/shop">Back to the shop</a></div></div>`;
    const sizes = S.sizesOf(p);
    const related = catalog.filter(x => x.id !== p.id && !isAuction(x)).slice(0, 3);
    const auction = isAuction(p);
    return `<div class="wrap"><p class="crumbs"><a href="#/shop">Shop</a> / <a href="#/shop?c=${slug(p.category)}">${esc(p.category)}</a> / ${esc(p.name)}</p>
    <div class="pdp">
      <div class="pdp-media"><div class="main"><img src="${esc(p.image)}" alt="${esc(p.name)}"></div></div>
      <div class="pdp-info">
        <p class="eyebrow">${esc(p.category)}${auction ? " · One of one" : ""}</p>
        <h1 class="display">${esc(p.name)}</h1>
        <div class="pdp-price">${auction ? `${S.inr(p.currentBid || p.startingBid)} <span class="note">${p.currentBid ? "current bid" : "starting bid"} · ${p.auctionEnd ? timeLeft(p.auctionEnd) : ""}</span>` : S.inr(p.price)}</div>
        <p class="pdp-desc">${esc(p.description)}</p>
        ${auction ? `<div class="fit-finder"><b>Members-only auction</b><p class="note" style="margin-top:6px">Bidding runs through your DO member account on the main site, so bids stay tied to your verified ID.</p></div>
          <a class="btn solid block" href="/#unique">Bid with my DO ID →</a>` : `
        <div><div style="display:flex;justify-content:space-between;margin-bottom:10px"><span class="eyebrow">Select size</span><span class="note" id="stockNote"></span></div>
          <div class="size-grid" role="radiogroup" aria-label="Size">${sizes.map(s => { const n = Number(p.stock[s] || 0); return `<button class="size ${n > 0 && n <= 3 ? "low" : ""}" role="radio" aria-checked="false" aria-pressed="false" data-size="${esc(s)}" ${n > 0 ? "" : "disabled"}>${esc(s)}<small>${n > 0 ? (n <= 3 ? n + " left" : "In stock") : "Sold out"}</small></button>`; }).join("")}</div></div>
        <details class="fit-finder"><summary>Not sure? Find my size</summary>
          <div class="fit-row"><input class="input" id="fh" type="number" inputmode="numeric" placeholder="Height cm" aria-label="Height in cm"><input class="input" id="fw" type="number" inputmode="numeric" placeholder="Weight kg" aria-label="Weight in kg"><button class="btn small" id="fitGo">Suggest</button></div>
          <p class="fit-result" id="fitOut">A quick guide for the DO relaxed fit.</p></details>
        <div class="buy-row"><div class="qty" role="group" aria-label="Quantity"><button id="qm" aria-label="Decrease">−</button><span id="qv">1</span><button id="qp" aria-label="Increase">+</button></div>
          <button class="btn solid" id="addBtn" disabled>Select a size</button></div>`}
        <div class="perks">
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>Ships across India</div>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16"/></svg>Pay by UPI, verified by the DO team</div>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7l7-4z"/></svg>Limited run, authentic DO</div>
        </div>
      </div>
    </div>
    ${related.length ? `<section class="section" style="border-top:1px solid var(--line);border-bottom:0"><div class="section-head"><div><p class="eyebrow">Complete the fit</p><h2 class="display" style="font-size:clamp(32px,4vw,52px)">Wear it with</h2></div></div><div class="grid">${related.map(card).join("")}</div></section>` : ""}
    </div>`;
  }
  function bindPdp(id) {
    const p = byId(id); if (!p || isAuction(p)) return;
    let size = null, qty = 1;
    const add = $("#addBtn"), qv = $("#qv");
    const sync = () => {
      const max = size ? Math.min(10, Number(p.stock[size] || 0)) : 10; if (qty > max) qty = max || 1;
      qv.textContent = qty; add.disabled = !size; add.textContent = size ? `Add to bag · ${S.inr(p.price * qty)}` : "Select a size";
      $("#stockNote").textContent = size ? `${p.stock[size]} in stock` : "";
    };
    $$(".size").forEach(b => b.addEventListener("click", () => { $$(".size").forEach(x => { x.setAttribute("aria-pressed", "false"); x.setAttribute("aria-checked", "false"); }); b.setAttribute("aria-pressed", "true"); b.setAttribute("aria-checked", "true"); size = b.dataset.size; sync(); }));
    $("#qm").addEventListener("click", () => { qty = Math.max(1, qty - 1); sync(); });
    $("#qp").addEventListener("click", () => { const max = size ? Math.min(10, Number(p.stock[size] || 0)) : 10; qty = Math.min(max, qty + 1); sync(); });
    add.addEventListener("click", () => { S.addToCart(p.id, size, qty); toast(`Added ${p.name} · ${size}`); openBag(); });
    $("#fitGo")?.addEventListener("click", () => {
      const h = Number($("#fh").value), w = Number($("#fw").value); const out = $("#fitOut");
      if (!(h > 120 && h < 220) || !(w > 30 && w < 180)) { out.textContent = "Enter a height between 120–220 cm and weight between 30–180 kg."; return; }
      const score = (h - 150) / 10 + (w - 50) / 8; const order = ["XS", "S", "M", "L", "XL", "XXL"];
      const pick = order[Math.max(0, Math.min(5, Math.round(score / 2)))];
      const avail = S.sizesOf(p).includes(pick) && p.stock[pick] > 0;
      out.innerHTML = `We'd suggest <b>${pick}</b> for a relaxed fit. ${avail ? "" : "That size is out right now, try one up for an oversized look."}`;
      const btn = $(`.size[data-size="${pick}"]`); if (btn && !btn.disabled) btn.click();
    });
  }

  function checkout() {
    const lines = cartLines(); const saved = S.savedAddress() || {};
    if (!lines.length) return `<div class="wrap"><div class="empty" style="margin:80px 0"><b>Your bag is empty</b><a class="accent" href="#/shop">Find something you like</a></div></div>`;
    return `<div class="wrap"><div class="checkout">
      <div><p class="steps"><span>Bag</span>·<span aria-current="step">Delivery</span>·<span>UPI payment</span>·<span>Verified</span></p>
        <h1 class="display" style="font-size:clamp(40px,5vw,64px);margin-bottom:28px">Delivery details</h1>
        <form class="form" id="coForm" novalidate>
          <div class="field"><label for="cn">Full name</label><input id="cn" name="name" autocomplete="name" value="${esc(saved.name || "")}" required><span class="err"></span></div>
          <div class="two"><div class="field"><label for="cp">Mobile number</label><input id="cp" name="phone" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile" value="${esc(saved.phone || "")}" required><span class="err"></span></div>
          <div class="field"><label for="cz">PIN code</label><input id="cz" name="pin" inputmode="numeric" autocomplete="postal-code" maxlength="6" value="${esc(saved.pin || "")}" required><span class="err"></span></div></div>
          <div class="field"><label for="ca">Address</label><textarea id="ca" name="address" autocomplete="street-address" placeholder="House, street, area, city, state" required>${esc(saved.address || "")}</textarea><span class="err"></span></div>
          <label class="check"><input type="checkbox" id="remember" ${saved.name ? "checked" : ""}> Remember this address on this device</label>
          <button class="btn solid block" type="submit" id="placeBtn">Place order · ${S.inr(cartTotal())}</button>
          <p class="note">Next you'll pay by UPI. Your order is confirmed after the DO team verifies the payment.</p>
        </form></div>
      <aside class="summary"><h3>Order summary</h3>${lines.map(l => lineHTML(l, true)).join("")}<div class="total-row" style="margin-top:16px"><span>Total</span><span>${S.inr(cartTotal())}</span></div></aside>
    </div></div>`;
  }
  function bindCheckout() {
    const f = $("#coForm"); if (!f) return;
    const rules = { name: v => v.trim().length >= 2 || "Enter your full name.", phone: v => /^[6-9]\d{9}$/.test(v.replace(/\D/g, "")) || "Enter a valid 10-digit Indian mobile number.", pin: v => /^\d{6}$/.test(v.trim()) || "PIN code must be 6 digits.", address: v => v.trim().length >= 10 || "Add your full address (at least 10 characters)." };
    const check = el => { const r = rules[el.name](el.value); const fld = el.closest(".field"); fld.classList.toggle("invalid", r !== true); fld.querySelector(".err").textContent = r === true ? "" : r; return r === true; };
    $$("input[name],textarea[name]", f).forEach(el => el.addEventListener("blur", () => check(el)));
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const els = $$("input[name],textarea[name]", f); if (!els.map(check).every(Boolean)) { els.find(el => el.closest(".invalid"))?.focus(); return; }
      const customer = Object.fromEntries(els.map(el => [el.name, el.value.trim()])); customer.phone = customer.phone.replace(/\D/g, "");
      if ($("#remember").checked) S.saveAddress(customer); else localStorage.removeItem("do-pb-address");
      const btn = $("#placeBtn"); btn.disabled = true; btn.textContent = "Placing order…";
      try {
        const res = await S.placeOrder(customer, S.cart().map(({ id, size, qty }) => ({ id, size, qty })));
        S.setCart([]); sessionStorage.setItem("do-pb-last", JSON.stringify(res)); location.hash = "#/order/" + encodeURIComponent(res.id);
      } catch (err) { btn.disabled = false; btn.textContent = "Try again"; toast(err.message); }
    });
  }

  function order(id) {
    const res = JSON.parse(sessionStorage.getItem("do-pb-last") || "{}");
    return `<div class="wrap"><div class="success">
      <div class="tick"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="m5 12 5 5L20 7"/></svg></div>
      <h1 class="display">Order placed</h1>
      <p>Save this order ID. You'll need it for the UPI payment and to track your order.</p>
      <div class="order-id">${esc(id)}</div>
      ${res.total != null ? `<p>Amount to pay: <b style="color:var(--text)">${S.inr(res.total)}</b></p>` : ""}
      <p class="note" style="margin-bottom:28px">${res.live ? "Your order is saved to your DO tracker. Open it from the ◎ icon on the main site to pay by UPI and submit your 12-digit UTR." : "Demo mode: this order was saved on this device only. On the live Worker, the order is created in D1 and goes to the UPI step."}</p>
      <div class="hero-actions" style="justify-content:center">${res.live ? `<a class="btn solid" href="/">Pay by UPI on DO →</a>` : ""}<a class="btn" href="#/shop">Keep shopping</a></div>
    </div></div>`;
  }

  function lookbook() {
    const shots = [["img/frequency.webp", "Enter the Frequency, 2026"], ["img/beyond.webp", "Beyond Fashion"], ["img/jacket.webp", "Frequency track jacket"], ["img/hero.webp", "Till Infinite set"], ["img/hoodie.webp", "Zipper hoodie"], ["img/joggers.webp", "Cargo joggers"]];
    return `<section class="section" style="padding-top:48px"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Lookbook</p><h2 class="display">The campaigns</h2></div><p>Every image from the DO archive, in one place.</p></div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${shots.map(([src, t]) => `<figure class="card reveal"><div class="card-media" style="aspect-ratio:1"><img src="${src}" alt="${esc(t)}" loading="lazy"></div><figcaption class="card-body"><span class="card-title" style="font-size:18px">${esc(t)}</span></figcaption></figure>`).join("")}</div>
    </div></section>`;
  }

  function themes() {
    const cur = S.theme();
    const ideas = [
      ["Built", "One-tap quick add", "Size buttons on every card. Customers add to bag without opening the product page."],
      ["Built", "Live stock by size", "Sold-out sizes are greyed out and low stock shows 'only 2 left', using the per-size inventory already in D1."],
      ["Built", "Find my size", "Height and weight give a suggested size for the DO relaxed fit, and pick it for you."],
      ["Built", "Remembered address", "Repeat buyers skip retyping. Saved on their device only, never sent anywhere else."],
      ["Built", "Admin product studio", "Buy-now vs Unique DO toggle, a size-stock grid, duplicate and a live card preview. No auction dates for normal stock."],
      ["Built", "Four switchable themes", "Frequency, Studio, Pink City and Chrome. Change the whole store mood for a drop in one click."],
      ["Next", "Image upload to R2", "Drag a photo into the admin and it uploads to Cloudflare R2. Needs one new Worker route and an R2 bucket."],
      ["Next", "Drop countdown page", "A locked teaser page with a countdown that opens the drop automatically at launch time."],
      ["Next", "WhatsApp order updates", "Send 'payment verified' and 'shipped' messages to the customer's number when the admin updates an order."]
    ];
    return `<section class="section" style="padding-top:48px"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Design system</p><h2 class="display">Colour themes</h2></div><p>Four moods built from your campaign art. Tap one to try it on the whole store. Your choice is remembered.</p></div>
      <div class="theme-grid">${THEMES.map(t => `<article class="theme-card">
        <div class="tc-top" style="background:${t.sw[0][0]};color:${t.id === "studio" ? "#111" : t.sw[1][0]}">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="tc-pill" style="background:${t.id === "studio" ? "#111" : t.sw[2][0]};color:${t.sw[0][0]}">${t.tag}</span><span style="font-family:var(--font-display);font-size:28px;font-weight:700">D<span style="color:${t.id === "studio" ? "#111" : t.sw[2][0]}">O</span></span></div>
          <div><h3>${t.name}</h3><p class="tc-mood" style="margin-top:10px">${t.mood}</p></div>
        </div>
        <div class="swatches">${t.sw.map(([hex, n]) => `<div style="background:${hex};color:${lum(hex) > .5 ? "#111" : "#f2f2f2"}">${n}<br>${hex}</div>`).join("")}</div>
        <div class="tc-foot"><span>Clash Display + Satoshi</span><button class="btn small ${t.id === cur ? "solid" : ""}" data-theme-set="${t.id}">${t.id === cur ? "Active" : "Apply theme"}</button></div>
      </article>`).join("")}</div>
    </div></section>
    <section class="section"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Creative ideas</p><h2 class="display">What's in this build</h2></div><p>What's already working on this branch, and what I'd suggest next.</p></div>
      <div class="ideas">${ideas.map(([s, t, d]) => `<div class="idea"><span class="status ${s === "Next" ? "next" : ""}">${s === "Built" ? "Built" : "Suggested next"}</span><b>${t}</b><p>${d}</p></div>`).join("")}</div>
    </div></section>`;
  }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114) / 255; }

  /* ---------- Router ---------- */
  function setActiveNav(path) { $$("#nav a").forEach(a => a.toggleAttribute("aria-current", a.getAttribute("href").split("?")[0] === "#" + path)); $$("#nav a[aria-current]").forEach(a => a.setAttribute("aria-current", "page")); }
  function render(keepScroll) {
    const h = location.hash.slice(1) || "/"; const [path, qs] = h.split("?"); const params = new URLSearchParams(qs || ""); const parts = path.split("/").filter(Boolean);
    let html, bind = () => {}, title = "DO — Desi Officials";
    if (!parts.length) html = home();
    else if (parts[0] === "shop") { html = shop(params); bind = () => bindShop(params); title = "Shop · DO"; }
    else if (parts[0] === "p") { const id = decodeURIComponent(parts[1] || ""); html = pdp(id); bind = () => bindPdp(id); title = (byId(id)?.name || "Product") + " · DO"; }
    else if (parts[0] === "checkout") { html = checkout(); bind = bindCheckout; title = "Checkout · DO"; }
    else if (parts[0] === "order") { html = order(decodeURIComponent(parts[1] || "")); title = "Order placed · DO"; }
    else if (parts[0] === "lookbook") { html = lookbook(); title = "Lookbook · DO"; }
    else if (parts[0] === "themes") { html = themes(); title = "Themes & ideas · DO"; }
    else html = `<div class="wrap"><div class="empty" style="margin:80px 0"><b>Page not found</b><a class="accent" href="#/">Go home</a></div></div>`;
    const focused = document.activeElement?.id; const caret = document.activeElement?.selectionStart;
    app.innerHTML = html; document.title = title; setActiveNav(path); bind(); observeReveal();
    if (keepScroll && focused) { const el = document.getElementById(focused); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch { } } }
    else window.scrollTo(0, 0);
  }
  function route() { render(false); }
  window.addEventListener("hashchange", route);

  (async function boot() {
    renderThemeDots(); updateCount();
    app.innerHTML = `<div class="wrap" style="padding:48px var(--pad)">${skeletonGrid(4)}</div>`;
    const mode = await S.init();
    try { catalog = await S.products(); } catch (e) { catalog = []; toast("Couldn't load products"); }
    if (mode === "demo") { const b = $("#modeBanner"); b.hidden = false; b.innerHTML = "<b>Preview mode</b> · products and orders are saved on this device. On the live Worker this store reads your real D1 catalogue."; }
    updateCount(); route();
  })();
})();
