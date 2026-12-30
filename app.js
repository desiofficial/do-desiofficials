/* DO — Perplexity Build: storefront app (hash routing, no build step). */
(function () {
  "use strict";
  const S = window.DOStore;
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const app = $("#app");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const productPath = p => "/products/" + encodeURIComponent(p.slug || slug(p.name) || p.id);

  /* ---------- Colour themes ---------- */
  const THEMES = [
    { id: "frequency", name: "Frequency", tag: "Default", mood: "Your campaign energy. Jet black, bone white and a volt-lime signal, straight from Enter the Frequency.", sw: ["#0a0a0a", "#f2f0eb", "#c6ff1a", "#1b1b1b"], names: ["Ink", "Bone", "Volt", "Carbon"] },
    { id: "studio", name: "Studio", tag: "Premium", mood: "The white product-shoot look. Gallery off-white and pure black type. Quiet luxury that lets the garment talk.", sw: ["#f4f2ee", "#111111", "#111111", "#d9d5cd"], names: ["Paper", "Ink", "Ink", "Stone"] },
    { id: "jaipur", name: "Pink City", tag: "Desi edit", mood: "A night in Jaipur. Deep maroon-black, Hawa Mahal pink and saffron. Made for Rajasthan and festive drops.", sw: ["#170c11", "#fbeee6", "#ff7aa2", "#ffb020"], names: ["Night", "Marble", "Hawa pink", "Saffron"] },
    { id: "chrome", name: "Chrome", tag: "Tech drop", mood: "Graphite and steel with an electric-cyan pulse, for technical outerwear and future collabs.", sw: ["#0f1115", "#e6ebf0", "#46e0ff", "#2c333d"], names: ["Graphite", "Steel", "Pulse", "Gunmetal"] },
    { id: "diwali", name: "Diwali Gold", tag: "Festive", mood: "Deep indigo night lit by diya gold and marigold. For Diwali capsules and gifting season.", sw: ["#0e0b1f", "#f6ecd8", "#f2b632", "#ff7a1a"], names: ["Indigo night", "Ivory", "Diya gold", "Marigold"] },
    { id: "monsoon", name: "Monsoon", tag: "Seasonal", mood: "Wet-street green and rain-grey with a fresh mint flash. Calm, cool and made for the rainy-season drop.", sw: ["#0b1714", "#e3efe9", "#6ff0bf", "#1e332d"], names: ["Forest", "Mist", "Mint", "Moss"] },
    { id: "holi", name: "Holi", tag: "Playful", mood: "A bright day theme on warm cream, with gulaal magenta and turmeric yellow. Loud, happy and colourful.", sw: ["#fff7ec", "#1d1320", "#e0218a", "#ffc21a"], names: ["Cream", "Plum", "Gulaal", "Haldi"] },
    { id: "concrete", name: "Concrete", tag: "Brutalist", mood: "Raw cement grey, hard black lines and safety orange. Industrial and built for utility and cargo drops.", sw: ["#e2e0db", "#141414", "#ff5a1f", "#c9c6bf"], names: ["Cement", "Tar", "Safety", "Slab"] },
    { id: "nightmarket", name: "Night Market", tag: "After dark", mood: "Purple neon street-food glow with hot magenta and an electric-blue edge. For late-night launch parties.", sw: ["#120a24", "#f1eaff", "#ff3df0", "#4d7cff"], names: ["Violet", "Lilac", "Neon", "Electric"] },
    { id: "rose", name: "Rose Quartz", tag: "Soft luxe", mood: "Warm blush, rosewood and a polished pink accent.", sw: ["#24151b", "#fff0f2", "#f08aa8", "#70404f"], names: ["Rosewood", "Blush", "Quartz", "Berry"] },
    { id: "ocean", name: "Deep Ocean", tag: "Cool blue", mood: "Midnight navy, sea-glass and bright aqua.", sw: ["#071b2b", "#e6f6ff", "#31c5e8", "#17445d"], names: ["Abyss", "Foam", "Aqua", "Tide"] },
    { id: "forest", name: "Forest Club", tag: "Earthy", mood: "Pine green, warm linen and leaf green.", sw: ["#102019", "#edf4e9", "#91c96b", "#314b39"], names: ["Pine", "Linen", "Leaf", "Bark"] },
    { id: "lavender", name: "Lavender Haze", tag: "Dream", mood: "Soft lilac with violet highlights and deep ink.", sw: ["#171326", "#f4efff", "#b69aff", "#45386b"], names: ["Ink", "Cloud", "Lilac", "Iris"] },
    { id: "ember", name: "Ember", tag: "Warm energy", mood: "Charcoal, ember orange and warm copper.", sw: ["#1d100d", "#fff0e6", "#ff7548", "#643525"], names: ["Charcoal", "Ash", "Ember", "Copper"] },
    { id: "arctic", name: "Arctic Ice", tag: "Clean", mood: "Ice-white surfaces with glacier blue and slate.", sw: ["#eaf3f7", "#14232d", "#2499c7", "#c5d9e3"], names: ["Ice", "Slate", "Glacier", "Frost"] },
    { id: "cobalt", name: "Cobalt Club", tag: "Electric", mood: "Deep cobalt, clean white and sharp electric blue.", sw: ["#0c1230", "#f0f3ff", "#587bff", "#27376f"], names: ["Night", "Cloud", "Cobalt", "Denim"] },
    { id: "cocoa", name: "Cocoa Atelier", tag: "Warm neutral", mood: "Espresso brown, oat milk and caramel.", sw: ["#211711", "#f6eee4", "#c88c54", "#594033"], names: ["Espresso", "Oat", "Caramel", "Walnut"] },
    { id: "sand", name: "Desert Sand", tag: "Natural", mood: "Sandstone, chalk and terracotta.", sw: ["#eee3d2", "#2b2119", "#c36e43", "#c8b397"], names: ["Sand", "Ink", "Clay", "Dune"] },
    { id: "cyber", name: "Cyber Lime", tag: "Future", mood: "Deep black, acid lime and laser teal.", sw: ["#090f0b", "#efffe9", "#b8ff00", "#1c4230"], names: ["Blackout", "Mist", "Laser", "Circuit"] },
    { id: "ruby", name: "Ruby Velvet", tag: "Statement", mood: "Velvet burgundy with ruby red and soft pearl.", sw: ["#250c17", "#fff0f0", "#ef4567", "#64243b"], names: ["Burgundy", "Pearl", "Ruby", "Wine"] },
    { id: "jade", name: "Jade Dynasty", tag: "Heritage", mood: "Deep jade, pale jade and antique gold.", sw: ["#0d211c", "#e9f5ed", "#63c6a2", "#b9954b"], names: ["Jade", "Porcelain", "Mint", "Antique gold"] }
  ];
  const JACKET_HUES = { frequency: 0, studio: 0, jaipur: 325, chrome: 185, diwali: 32, monsoon: 115, holi: 285, concrete: 18, nightmarket: 245, rose: 340, ocean: 190, forest: 105, lavender: 265, ember: 18, arctic: 195, cobalt: 225, cocoa: 28, sand: 24, cyber: 75, ruby: 345, jade: 145 };
  const CAMPAIGN_SATURATION = { frequency: 1.04, studio: 0.62, jaipur: 1.2, chrome: 1.08, diwali: 1.2, monsoon: 1.08, holi: 1.16, concrete: 0.72, nightmarket: 1.22, rose: 1.04, ocean: 1.1, forest: 1.04, lavender: 1.1, ember: 1.14, arctic: 0.78, cobalt: 1.12, cocoa: 0.88, sand: 0.78, cyber: 1.2, ruby: 1.16, jade: 1.06 };
  function syncJacketTheme() {
    const theme = S.theme();
    const root = document.documentElement;
    const hue = JACKET_HUES[theme] ?? 0;
    root.dataset.theme = theme;
    root.style.setProperty("--do-jacket-hue", hue + "deg");
    root.style.setProperty("--do-campaign-hue", hue + "deg");
    root.style.setProperty("--do-campaign-saturation", String(CAMPAIGN_SATURATION[theme] ?? 1));
    root.dataset.jacketTheme = theme;
  }
  syncJacketTheme();

  /* ---------- Storefront experiences (layouts) ---------- */
  const LAYOUTS = [
    { id: "drop", name: "Drop", desc: "The default. Bold campaign hero, quick-add size buttons and a stock-aware grid.", wf: "hero" },
    { id: "editorial", name: "Editorial", desc: "Magazine feel. Serif headlines, big images, no boxes. Best for lookbooks and new collections.", wf: "editorial" },
    { id: "hype", name: "Hype grid", desc: "Sneaker-drop style. Dense square grid, mono labels and a live drop timer. Shows more products at once.", wf: "dense" },
    { id: "swipe", name: "Swipe", desc: "Thumb-first. Products sit in side-scrolling rails with big cards, like stories. Great on phones.", wf: "rail" },
    { id: "split", name: "Split Screen", desc: "Large campaign image beside a clean product column.", wf: "editorial" },
    { id: "mosaic", name: "Mosaic", desc: "An editorial collage with varied product-card sizes.", wf: "dense" },
    { id: "catalog", name: "Classic Catalog", desc: "Structured catalogue rows, clear prices and compact product details.", wf: "dense" },
    { id: "gallery", name: "Gallery Wall", desc: "Large image-led cards with generous breathing room.", wf: "editorial" },
    { id: "minimal", name: "Minimal", desc: "Quiet borders, restrained type and product-first whitespace.", wf: "editorial" },
    { id: "brutal", name: "Brutalist", desc: "Hard edges, strong outlines and high-contrast typography.", wf: "dense" },
    { id: "soft", name: "Soft Forms", desc: "Rounded cards, softer surfaces and friendly controls.", wf: "rail" },
    { id: "luxe", name: "Luxury Maison", desc: "Serif headlines, fine rules and a premium editorial rhythm.", wf: "editorial" },
    { id: "sport", name: "Sport Performance", desc: "Energetic typography, tight spacing and technical product cards.", wf: "dense" },
    { id: "mono", name: "Mono Type", desc: "Monospaced labels and precise grid geometry.", wf: "dense" },
    { id: "neon", name: "Neon Pulse", desc: "Dark panels, luminous accents and sharp product frames.", wf: "hero" },
    { id: "archive", name: "Archive", desc: "Numbered collection labels, ruled dividers and a curated catalogue.", wf: "editorial" },
    { id: "runway", name: "Runway", desc: "Oversized campaign moments and dramatic product photography.", wf: "editorial" },
    { id: "story", name: "Story Rail", desc: "Horizontal, thumb-friendly product storytelling.", wf: "rail" },
    { id: "compact", name: "Compact Grid", desc: "More products per screen with efficient card spacing.", wf: "dense" },
    { id: "showcase", name: "Product Showcase", desc: "Tall product imagery and spacious product information.", wf: "hero" },
    { id: "asym", name: "Asymmetric", desc: "An off-balance editorial grid for a distinctive storefront.", wf: "dense" }
  ];

  /* ---------- Shell ---------- */
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2400); }
  let user = null, catalog = [];
  const byId = id => catalog.find(p => p.id === id);
  const firstName = () => (user?.name || "").split(" ")[0] || "member";
  const initials = n => String(n || "DO").split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();

  /* Full menu (all screen sizes). 09 = the classic DO store. */
  const MENU = [["#/", "Home", "Back to the DO homepage"], ["#/account", "My profile", "Your DO ID, details and settings"], ["#/shop?c=unique-do", "Unique DO", "One-of-one pieces, bid with your DO ID"], ["#/account/orders", "Orders & tracking", "Pay by UPI, track status"], ["#/account/saved", "Saved", "Pieces you hearted"], ["#/themes", "Style & themes", "Colour themes and layouts"], ["#/maps", "DO Maps", "Find nearby clothing stores on the DO map"], ["/seller.html", "Sell on DO", "Create your seller ID and storefront"], ["#/careers", "Careers", "Work and collaborate with DO"], ["#/account/membership", "Membership plans", "From ₹49 · lifetime or timed"]];
  function renderMenu() {
    const here = location.hash || "#/";
    const theme = THEMES.find(t => t.id === S.theme()) || THEMES[0];
    $("#menuBody").innerHTML = `<p class="m-theme"><i></i>${esc(theme.name)} theme</p><nav class="mlist" aria-label="Menu">${MENU.map(([h, t, d], i) => `<a href="${h}" ${h === here ? 'aria-current="page"' : ""} data-close-panel><em>${String(i + 1).padStart(2, "0")}</em><span><b>${esc(t)}</b><small>${esc(d)}</small></span></a>`).join("")}</nav>
      <a class="m-join" href="#/account/membership" data-close-panel><span><small>Join The DO</small><b>₹49 once · lifetime DO ID</b></span><em>→</em></a>`;
    $("#menuFoot").innerHTML = user
      ? `<div class="m-user">${avatar(user, 36)}<div><b>${esc(user.name)}</b><span>${esc(user.email || "")}</span></div></div><button class="btn block" type="button" data-signout>Sign out</button>`
      : `<button class="btn solid block" type="button" data-signin>Sign in / Create DO ID</button>`;
  }
  $("#menuBtn").addEventListener("click", () => { renderMenu(); openPanel("#menuDrawer"); $("#menuBtn").setAttribute("aria-expanded", "true"); });


  /* ---------- Panels (bag, style) ---------- */
  function openPanel(id) { closePanels(); $(id).classList.add("open"); $("#scrim").classList.add("open"); $(id).setAttribute("aria-hidden", "false"); }
  function closePanels() { $$(".drawer").forEach(d => { d.classList.remove("open"); d.setAttribute("aria-hidden", "true"); }); $("#scrim").classList.remove("open"); $("#menuBtn")?.setAttribute("aria-expanded", "false"); closeAcctMenu(); }
  const openBag = () => { renderBag(); openPanel("#drawer"); };
  const openStyle = () => { renderStyle(); openPanel("#styleDrawer"); };
  $("#bagBtn").addEventListener("click", openBag);
  $("#styleBtn").addEventListener("click", openStyle);
  $("#scrim").addEventListener("click", closePanels);
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closePanels(); closeModal(); } });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-close-panel]")) closePanels();
    if (e.target.closest("[data-open-style]")) { e.preventDefault(); openStyle(); }
    if (e.target.closest("[data-open-bag]")) { e.preventDefault(); openBag(); }
    if (e.target.closest("[data-signin]")) { e.preventDefault(); closePanels(); openSignIn(); }
    if (e.target.closest("[data-signout]")) { e.preventDefault(); doSignOut(); }
    const th = e.target.closest("[data-theme-set]");
    if (th) { S.setTheme(th.dataset.themeSet); syncJacketTheme(); toast(THEMES.find(t => t.id === th.dataset.themeSet).name + " theme on"); refreshStyleViews(); }
    const ly = e.target.closest("[data-layout-set]");
    if (ly) { S.setLayout(ly.dataset.layoutSet); toast(LAYOUTS.find(l => l.id === ly.dataset.layoutSet).name + " layout on"); refreshStyleViews(); render(true); }
  });
  function refreshStyleViews() { if ($("#styleDrawer").classList.contains("open")) renderStyle(); if ($("#menuDrawer").classList.contains("open")) renderMenu(); if (/^#\/(themes|account)/.test(location.hash)) render(true); }

  function swatchBtn(t, cur) {
    return `<button class="sw-btn" data-theme-set="${t.id}" aria-pressed="${t.id === cur}" aria-label="${t.name} theme">
      <span class="sw-chip" style="background:${t.sw[0]}"><i style="background:${t.sw[2]}"></i><i style="background:${t.sw[1]}"></i><i style="background:${t.sw[3]}"></i></span><b>${t.name}</b><span>${t.tag}</span></button>`;
  }
  function wireframe(kind) {
    const c = "currentColor";
    const svgs = {
      hero: `<rect x="2" y="2" width="56" height="16" rx="1.5" fill="${c}" opacity=".9"/><rect x="2" y="21" width="17" height="15" rx="1.5" fill="${c}" opacity=".35"/><rect x="21.5" y="21" width="17" height="15" rx="1.5" fill="${c}" opacity=".35"/><rect x="41" y="21" width="17" height="15" rx="1.5" fill="${c}" opacity=".35"/>`,
      editorial: `<rect x="2" y="2" width="34" height="34" rx="1.5" fill="${c}" opacity=".35"/><rect x="40" y="6" width="18" height="3" fill="${c}"/><rect x="40" y="12" width="14" height="2" fill="${c}" opacity=".5"/><rect x="40" y="16" width="16" height="2" fill="${c}" opacity=".5"/>`,
      dense: Array.from({ length: 10 }, (_, i) => `<rect x="${2 + (i % 5) * 11.4}" y="${4 + Math.floor(i / 5) * 16}" width="9.5" height="13" rx="1" fill="${c}" opacity="${i % 3 ? .35 : .8}"/>`).join(""),
      rail: `<rect x="2" y="4" width="22" height="30" rx="2" fill="${c}" opacity=".8"/><rect x="27" y="4" width="22" height="30" rx="2" fill="${c}" opacity=".35"/><rect x="52" y="4" width="8" height="30" rx="2" fill="${c}" opacity=".2"/>`
    };
    return `<svg viewBox="0 0 60 38" aria-hidden="true">${svgs[kind]}</svg>`;
  }
  function renderStyle() {
    const cur = S.theme(), lay = S.layout();
    $("#styleBody").innerHTML = `
      <button class="btn block" data-surprise style="margin-bottom:20px">Surprise me · random combo</button>
      <p class="eyebrow" style="margin:6px 0 12px">Colour theme · ${THEMES.length}</p>
      <div class="sw-grid">${THEMES.map(t => swatchBtn(t, cur)).join("")}</div>
      <p class="eyebrow" style="margin:28px 0 12px">Store layout</p>
      <div class="ly-grid">${LAYOUTS.map(l => `<button class="ly-btn" data-layout-set="${l.id}" aria-pressed="${l.id === lay}">${wireframe(l.wf)}<b>${l.name}</b><span>${l.desc}</span></button>`).join("")}</div>
      <a href="#/themes" class="btn ghost block" style="margin-top:24px" data-close-panel>See all themes &amp; ideas</a>`;
  }

  /* ---------- Account: header + menu ---------- */
  function avatar(u, size = 32) {
    return u?.picture ? `<img class="avatar" src="${esc(u.picture)}" alt="" width="${size}" height="${size}" referrerpolicy="no-referrer">` : `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .38)}px">${esc(initials(u?.name))}</span>`;
  }
  function renderAuthUI() {
    const b = $("#acctBtn");
    b.innerHTML = user ? avatar(user, 30) : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>`;
    b.setAttribute("aria-label", user ? "Account menu for " + user.name : "Sign in");
    $("#navAuth").innerHTML = user
      ? `<a href="#/account">My account</a><a href="#/account/orders">My orders</a><a href="#/account/saved">Saved</a><button type="button" data-signout class="nav-signout">Sign out</button>`
      : `<button type="button" data-signin class="nav-signin">Sign in / Create DO ID</button>`;
    $("#acctMenu").innerHTML = user ? `
      <div class="am-head">${avatar(user, 44)}<div><b>${esc(user.name)}</b><span>${esc(user.email || "")}</span></div></div>
      <a href="#/account" role="menuitem">My account</a>
      <a href="#/account/orders" role="menuitem">Orders &amp; tracking</a>
      <a href="#/account/saved" role="menuitem">Saved</a>
      <a href="#/account/bids" role="menuitem">My bids</a>
      <a href="#/account/membership" role="menuitem">Membership</a>
      <button type="button" role="menuitem" data-open-style>Style &amp; theme</button>
      ${user.role === "admin" ? `<a href="/studio" role="menuitem">Admin studio</a><a href="/admin/" role="menuitem">Control room</a>` : ""}
      <button type="button" role="menuitem" class="am-out" data-signout>Sign out</button>` : "";
  }
  function closeAcctMenu() { $("#acctMenu").hidden = true; $("#acctBtn").setAttribute("aria-expanded", "false"); }
  $("#acctBtn").addEventListener("click", e => {
    e.stopPropagation();
    if (!user) return openSignIn();
    const m = $("#acctMenu"); m.hidden = !m.hidden; $("#acctBtn").setAttribute("aria-expanded", String(!m.hidden));
  });
  document.addEventListener("click", e => { if (!e.target.closest("#acctMenu,#acctBtn")) closeAcctMenu(); else if (e.target.closest("#acctMenu a,#acctMenu button")) closeAcctMenu(); });

  /* Sign-in modal */
  function openSignIn(reason) {
    const demo = S.mode === "demo";
    $("#modalBody").innerHTML = `
      <div class="si-brand"><b>D<span>O</span></b><span class="eyebrow">Your DO ID</span></div>
      <h2 id="modalTitle" class="display" style="font-size:40px">${reason ? esc(reason) : "Sign in"}</h2>
      <p class="note" style="font-size:14px">One tap with Google. Your DO ID keeps your orders, bids, membership and saved address in one place.</p>
      ${demo ? `<div class="field"><label for="demoName">Your name (preview)</label><input id="demoName" class="input" placeholder="e.g. Aarav Sharma" autocomplete="name"></div>` : ""}
      <button class="btn google block" id="googleBtn"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button>
      <p class="note" id="siNote">${demo ? "Preview mode: this creates a sample DO ID on this device. On the live site it uses your real Google sign-in." : "A Google window will open. Come back here when it's done."}</p>
      <ul class="si-perks"><li>Track orders and UPI payment status</li><li>Bid on one-of-one Unique DOs</li><li>Checkout faster with a saved address</li></ul>`;
    openModal();
    $("#googleBtn").addEventListener("click", async () => {
      const btn = $("#googleBtn"); btn.disabled = true; btn.lastChild.textContent = "Waiting for Google…";
      const u = await S.signIn(demo ? ($("#demoName").value || "DO Member") : undefined);
      if (u) { closeModal(); } else { btn.disabled = false; btn.lastChild.textContent = "Continue with Google"; $("#siNote").textContent = "Sign-in was closed before it finished. Try again."; }
    });
    setTimeout(() => ($("#demoName") || $("#googleBtn")).focus(), 50);
  }
  async function doSignOut() { closeAcctMenu(); await S.signOut(); toast("Signed out. See you soon."); if (location.hash.startsWith("#/account")) location.hash = "#/"; }
  document.addEventListener("auth:change", e => {
    const was = user; user = e.detail; renderAuthUI();
    if (user && !was) {
      toast(`Welcome, ${firstName()}`);
      if (pendingAfterSignIn) { const go = pendingAfterSignIn; pendingAfterSignIn = null; location.hash = go; }
      S.recordVisit().then(async () => {
        try { user = await S.me(); renderAuthUI(); render(true); } catch { /* retain the current profile */ }
      });
    }
    render(true);
  });
  let pendingAfterSignIn = null;

  function openModal() { $("#modal").hidden = false; document.body.style.overflow = "hidden"; }
  function closeModal() { $("#modal").hidden = true; document.body.style.overflow = ""; }
  $("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-close-modal]")) closeModal(); });

  /* ---------- Bag ---------- */
  function cartLines() { return S.cart().map(l => ({ ...l, p: byId(l.id) })).filter(l => l.p); }
  function cartTotal() { return cartLines().reduce((s, l) => s + S.priceInfo(l.p).amount * l.qty, 0); }
  function updateCount() { const n = S.cart().reduce((s, l) => s + l.qty, 0); const c = $("#bagCount"); c.textContent = n; c.dataset.empty = n === 0; }
  document.addEventListener("cart:change", () => { updateCount(); if ($("#drawer").classList.contains("open")) renderBag(); if (location.hash.startsWith("#/checkout")) render(true); });

  function lineHTML(l, compact) {
    const unit = S.priceInfo(l.p).amount; const max = Math.min(10, Number(l.p.stock[l.size] ?? 10));
    return `<div class="line"><img src="${esc(l.p.image)}" alt="" loading="lazy"><div><b>${esc(l.p.name)}</b><span>Size ${esc(l.size)} · ${S.inr(unit)} each</span>
      ${compact ? `<span style="display:block">Qty ${l.qty}</span>` : `<div><div class="qty" role="group" aria-label="Quantity"><button data-q="-1" data-id="${l.id}" data-size="${esc(l.size)}" aria-label="Decrease">−</button><span>${l.qty}</span><button data-q="1" data-id="${l.id}" data-size="${esc(l.size)}" aria-label="Increase" ${l.qty >= max ? "disabled" : ""}>+</button></div></div><button class="remove" data-rm="${l.id}" data-size="${esc(l.size)}">Remove</button>`}
      </div><span class="price">${S.inr(unit * l.qty)}</span></div>`;
  }
  function renderBag() {
    const lines = cartLines();
    $("#bagBody").innerHTML = lines.length ? lines.map(l => lineHTML(l)).join("") : `<div class="empty" style="margin-top:24px"><b>Your bag is empty</b>Pick a size on any product to add it here.</div>`;
    $("#bagFoot").innerHTML = lines.length ? `<div class="total-row"><span>Subtotal</span><span>${S.inr(cartTotal())}</span></div><p class="note">The server confirms prices at checkout. Pay by UPI.</p><a class="btn solid block" href="#/checkout" data-close-panel>Checkout →</a>` : `<a class="btn block" href="#/shop" data-close-panel>Browse the shop</a>`;
  }
  document.addEventListener("click", e => {
    const q = e.target.closest("[data-q]");
    if (q) { const c = S.cart(); const l = c.find(x => x.id === q.dataset.id && x.size === q.dataset.size); if (l) { l.qty += Number(q.dataset.q); S.setCart(c.filter(x => x.qty > 0)); } }
    const rm = e.target.closest("[data-rm]");
    if (rm) S.setCart(S.cart().filter(x => !(x.id === rm.dataset.rm && x.size === rm.dataset.size)));
    const qs = e.target.closest("[data-add]");
    if (qs) { e.preventDefault(); S.addToCart(qs.dataset.add, qs.dataset.size, 1); const p = byId(qs.dataset.add); toast(`Added ${p.name} · ${qs.dataset.size}`); }
  });

  /* ---------- Saved ---------- */
  function updateSaved() { const n = S.saved().filter(id => byId(id)).length; const c = $("#savedCount"); if (c) { c.textContent = n; c.dataset.empty = n === 0; } }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-save]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const on = S.toggleSaved(b.dataset.save); const p = byId(b.dataset.save);
    $$(`[data-save="${b.dataset.save}"]`).forEach(x => { x.setAttribute("aria-pressed", on); const t = x.querySelector("span"); if (t) t.textContent = on ? "Saved" : "Save"; });
    toast(on ? `Saved ${p?.name || ""}` : "Removed from saved"); updateSaved();
    if (location.hash.startsWith("#/account/saved")) render(true);
  }, true);

  /* ---------- Quick search ---------- */
  function openSearch() { closePanels(); const pop = $("#searchPop"); pop.hidden = false; document.body.style.overflow = "hidden"; const i = $("#spInput"); i.value = ""; drawSearch(""); setTimeout(() => i.focus(), 20); }
  function closeSearch() { $("#searchPop").hidden = true; document.body.style.overflow = ""; }
  function drawSearch(q) {
    q = q.trim().toLowerCase();
    const live = catalog.filter(p => p.status !== "draft");
    const hits = q ? window.DOProductSearch.rank(live, q) : S.viewed().map(byId).filter(Boolean).slice(0, 4);
    const cats = [...new Set(live.map(p => p.category))];
    $("#spBody").innerHTML = `${!q ? `<p class="eyebrow">${hits.length ? "Recently viewed" : "Popular"}</p>` : `<p class="eyebrow">${hits.length} result${hits.length === 1 ? "" : "s"}</p>`}
      <div class="sp-list">${(hits.length || q ? hits : live.slice(0, 4)).map(p => `<a class="sp-row" href="${productPath(p)}"><img src="${esc(p.image)}" alt=""><div><b>${esc(p.name)}</b><span>${esc(p.category)}</span></div><span class="price">${S.priceHTML(p)}</span></a>`).join("") || `<div class="empty" style="padding:28px">No match for “${esc(q)}”. Try “hoodie” or “unique”.</div>`}</div>
      <p class="eyebrow" style="margin-top:18px">Jump to</p>
      <div class="chips">${cats.map(c => `<a class="chip" href="/category/${encodeURIComponent(slug(c))}">${esc(c)}</a>`).join("")}<a class="chip" href="#/account/saved">Saved</a><a class="chip" href="#/account/orders">My orders</a><button class="chip" data-surprise>Surprise me</button></div>`;
  }
  $("#searchBtn").addEventListener("click", openSearch);
  $("#spInput").addEventListener("input", e => drawSearch(e.target.value));
  $("#spInput").addEventListener("keydown", e => { if (e.key === "Enter") { const first = $("#spBody .sp-row"); if (first) { first.click(); } else if (e.target.value.trim()) location.hash = "#/shop?q=" + encodeURIComponent(e.target.value.trim()); closeSearch(); } });
  $("#searchPop").addEventListener("click", e => { if (e.target.id === "searchPop" || e.target.closest("a")) closeSearch(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeSearch();
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) { e.preventDefault(); openSearch(); }
  });

  /* ---------- Surprise me: random theme + layout ---------- */
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-surprise]")) return;
    e.preventDefault();
    const curT = S.theme(), curL = S.layout();
    const t = THEMES.filter(x => x.id !== curT)[Math.floor(Math.random() * (THEMES.length - 1))];
    const l = LAYOUTS.filter(x => x.id !== curL)[Math.floor(Math.random() * (LAYOUTS.length - 1))];
    S.setTheme(t.id); S.setLayout(l.id); closeSearch(); toast(`${t.name} × ${l.name}. Like it? It's saved.`); refreshStyleViews(); render(true);
  });

  /* ---------- Share ---------- */
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-share]"); if (!b) return;
    const p = byId(b.dataset.share); if (!p) return;
    const url = location.href.split("#")[0] + "#/p/" + encodeURIComponent(p.id);
    const text = `${p.name} by DO — ${S.priceInfo(p).label ? S.priceInfo(p).label.toLowerCase() + " " : ""}${S.inr(S.priceInfo(p).amount)}`;
    if (b.dataset.via === "wa") { window.open("https://wa.me/?text=" + encodeURIComponent(text + " " + url), "_blank", "noopener"); return; }
    try { if (navigator.share) { await navigator.share({ title: p.name, text, url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { toast(url); }
  });

  /* ---------- Components ---------- */
  const isAuction = p => p.type === "auction";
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
      <a class="card-link" href="${productPath(p)}" aria-label="${esc(p.name)}"></a>
      <div class="card-media">${badge}${heart(p)}<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>
      <div class="card-body"><span class="eyebrow">${esc(p.category)}</span><h3 class="card-title">${esc(p.name)}</h3>${p.sellerName ? `<span class="sold-by">by ${p.sellerSlug ? `<a href="/s/${encodeURIComponent(p.sellerSlug)}" aria-label="Visit ${esc(p.sellerName)} store">${esc(p.sellerName)}</a>` : `<b>${esc(p.sellerName)}</b>`}</span>` : ""}
        <div class="card-row"><span class="price">${S.priceHTML(p)}</span></div>
        ${actions}
      </div></article>`;
  }
  function heart(p, big) {
    const on = S.isSaved(p.id);
    return `<button class="heart${big ? " big" : ""}" data-save="${p.id}" aria-pressed="${on}" aria-label="${on ? "Remove from saved" : "Save"} ${esc(p.name)}"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>${big ? `<span>${on ? "Saved" : "Save"}</span>` : ""}</button>`;
  }
  const grid = list => `<div class="grid">${list.map(card).join("")}</div>`;
  function skeletonGrid(n = 4) { return `<div class="grid">${Array.from({ length: n }, () => `<div class="skeleton" style="aspect-ratio:4/6"></div>`).join("")}</div>`; }
  function observeReveal() {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .08 });
    $$(".reveal").forEach(el => io.observe(el));
  }

  /* ---------- Unique DO bid stage (7.gif turntable) ---------- */
  function uniqueStage(p, cls = "", withThumbs = false) {
    const live = p && p.auctionEnd && new Date(p.auctionEnd) > new Date();
    return `<figure class="u-stage ${cls}" data-stage>
      <picture class="u-media"><source media="(prefers-reduced-motion: reduce)" srcset="img/unique-do-poster.webp"><img src="/assets/images/7.gif" alt="Unique DO neon trim tech shell, rotating front to back" width="379" height="508" data-stage-main data-do-jacket></picture>
      <span class="u-ring" aria-hidden="true"></span>
      <figcaption class="u-hud"><span class="u-live ${live ? "" : "off"}"><i></i>${live ? "Live bid" : p ? "Auction closed" : "Next drop"}</span>
        ${p ? `<span class="u-price"><small>${S.priceInfo(p).label}</small>${S.inr(S.priceInfo(p).amount)}</span>` : `<span class="u-price"><small>Unique DO</small>One of one</span>`}</figcaption>
      ${withThumbs && p?.image ? `<div class="u-thumbs" role="group" aria-label="Views"><button type="button" aria-pressed="true" data-view="spin">360° spin</button><button type="button" aria-pressed="false" data-view="${esc(p.image)}">Photo</button></div>` : ""}
    </figure>`;
  }
  function bidPanel(p) {
    const step = S.bidStep(p); const base = Math.max(Number(p.currentBid) || 0, Number(p.startingBid || p.price) || 0);
    const open = p.auctionEnd && new Date(p.auctionEnd) > new Date();
    if (!open) return `<div class="bid-box"><b>This auction has closed</b><p class="note">Thanks for bidding. Members hear first when the next Unique DO drops.</p><a class="btn block" href="#/account/membership">Get my DO ID</a></div>`;
    return `<div class="bid-box" id="bidBox">
      <div class="bid-stats"><div><span>${p.currentBid ? "Highest bid" : "Starting bid"}</span><b>${S.inr(base)}</b></div><div><span>Bids</span><b>${p.bidCount || 0}</b></div><div><span>Closes in</span><b data-countdown="${esc(p.auctionEnd)}">${timeLeft(p.auctionEnd)}</b></div></div>
      ${user ? `<form id="bidForm" novalidate>
        <label class="eyebrow" for="bidAmt">Your bid · more than ${S.inr(base)}</label>
        <div class="bid-row"><span class="bid-cur">₹</span><input class="input" id="bidAmt" type="number" inputmode="numeric" min="${base + 1}" step="1" value="${base + step}" required></div>
        <div class="chips bid-chips">${[1, 2, 5].map(m => `<button type="button" class="chip" data-bid="${base + step * m}">+${S.inr(step * m)}</button>`).join("")}</div>
        <button class="btn solid block" type="submit" id="bidBtn">Place bid with ${esc(user.memberId || "my DO ID")} →</button>
        <p class="note" id="bidMsg" aria-live="polite">Bids are final and tied to your DO ID. The highest bid when the timer ends wins, and the DO team contacts the winner for UPI payment.</p>
      </form>` : `<p class="note">Sign in with your DO ID to place a bid.</p><button class="btn solid block" data-signin>Sign in to bid</button>`}
    </div>`;
  }
  function bindStage() {
    $$("[data-stage]").forEach(st => st.addEventListener("click", e => {
      const b = e.target.closest("[data-view]"); if (!b) return;
      const img = $("[data-stage-main]", st);
      $("[data-view]", st).forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      img.src = b.dataset.view === "spin" ? "/assets/images/7.gif" : b.dataset.view;
    }));
  }
  function bindBid(p) {
    const f = $("#bidForm"); if (!f) return;
    const amt = $("#bidAmt"), msg = $("#bidMsg"), btn = $("#bidBtn");
    $$("[data-bid]", f).forEach(b => b.addEventListener("click", () => { amt.value = b.dataset.bid; amt.focus(); }));
    f.addEventListener("submit", async e => {
      e.preventDefault(); btn.disabled = true; msg.classList.remove("err");
      try {
        const amount = Number(amt.value);
        if (!confirm(`Place a bid of ${S.inr(amount)} on ${p.name}? Bids can't be withdrawn.`)) { btn.disabled = false; return; }
        await S.placeBid(p, amount); toast(`Bid placed · ${S.inr(amount)}`); render(true);
      } catch (err) { msg.textContent = err.message; msg.classList.add("err"); btn.disabled = false; }
    });
  }

  /* ---------- Pages ---------- */
  function home() {
    const live = catalog.filter(p => p.status === "live");
    const sellerBrands = new Map();
    live.filter(p => p.sellerName && p.sellerSlug).forEach(product => {
      const key = product.sellerSlug;
      if (!sellerBrands.has(key)) sellerBrands.set(key, { name: product.sellerName, slug: key, products: [] });
      sellerBrands.get(key).products.push(product);
    });
    const sellerSections = [...sellerBrands.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(brand => {
        brand.products.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return `<article class="seller-brand-block">
          <div class="seller-brand-head">
            <div><p class="eyebrow">Independent DO seller</p><h3><a href="/s/${encodeURIComponent(brand.slug)}">${esc(brand.name)}</a></h3><span>${brand.products.length} ${brand.products.length === 1 ? "product" : "products"} available</span></div>
            <a class="seller-brand-link" href="/s/${encodeURIComponent(brand.slug)}">Visit storefront <span aria-hidden="true">↗</span></a>
          </div>
          ${grid(brand.products)}
        </article>`;
      }).join("");
    const unique = live.find(isAuction);
    const cats = [...new Set(live.map(p => p.category).filter(Boolean))].filter(category => slug(category) !== "unique-do");
    const categoryTiles = cats.map((category, i) => {
      const items = live.filter(p => p.category === category && !isAuction(p));
      const image = items.find(p => p.image)?.image || "";
      const symbols = ["◈","◉","✦","⌁","▧","✳","◇"];
      return `<a class="category-tile category-image-tile" href="#/shop?c=${encodeURIComponent(slug(category))}" aria-label="Explore ${esc(category)}, ${items.length} products">
        <span class="category-image-wrap">${image ? `<img src="${esc(image)}" alt="" loading="lazy" decoding="async">` : `<span class="category-symbol">${symbols[i % symbols.length]}</span>`}</span>
        <b>${esc(category)}</b><small>${items.length} ${items.length === 1 ? "piece" : "pieces"}</small>
      </a>`;
    });
    const lay = S.layout();
    const nextDrop = unique?.auctionEnd || new Date(Date.now() + 3 * 864e5).toISOString();

    return `
    <section class="hero do-cover" aria-label="DO signature cover">
      <div class="cover-art" aria-hidden="true"><img src="/assets/images/do-cover.png" alt="" fetchpriority="high" decoding="async"></div>
      <div class="wrap cover-content">
        <p class="eyebrow">${user ? `Welcome back, ${esc(firstName())} · ${esc(user.memberId || "DO ID active")}` : "DESI OFFICIALS · THE NEW FORM"}</p>
        <h1 class="display">Beyond <span>fashion.</span></h1>
        <p class="lede">Don't follow the drop. Become it. Limited streetwear, one-of-one designs and a new uniform for people who move differently.</p>
        <div class="hero-actions"><a class="btn solid" href="#/shop">Explore the collection <span aria-hidden="true">↗</span></a>${user ? '<a class="btn" href="#/account">My DO ID</a>' : '<button class="btn" data-signin>Sign in / Create DO ID</button>'}</div>
        <div class="hero-meta"><div><b>${live.length}</b><span>Pieces live</span></div><div><b>${cats.length}</b><span>Collections</span></div><div><b>UPI</b><span>Checkout options</span></div></div>
      </div>
    </section>
    <div class="ticker" aria-hidden="true"><div class="ticker-track">${Array(2).fill(["Beyond fashion", "✳", "Limited drops", "✳", "Till infinite", "✳", "Made in India", "✳", "Enter the frequency", "✳"].map(t => `<span>${t}</span>`).join("")).join("")}</div></div>

    <section class="do-discovery" aria-label="Shop by collection"><div class="wrap">
      <div class="discovery-head"><div><p class="eyebrow">Find your frequency</p><h2>Explore DO</h2></div><a href="#/shop">All pieces <span aria-hidden="true">↗</span></a></div>
      <div class="category-rail">
        <a class="category-tile category-all" href="#/shop"><span class="category-symbol">✳</span><b>Shop all</b><small>Every live piece</small></a>
        <a class="category-tile" href="#/shop?c=unique-do"><span class="category-symbol">◇</span><b>Unique DO</b><small>One of one</small></a>
        ${categoryTiles.join("")}
        <a class="category-tile" href="#/lookbook"><span class="category-symbol">▤</span><b>Lookbook</b><small>Campaign stories</small></a>
      </div>
    </div></section>

    ${lay === "hype" ? `<div class="drop-timer"><div class="wrap"><span class="eyebrow">Unique DO auction closes in</span><b data-countdown="${nextDrop}">${timeLeft(nextDrop)}</b><a href="#/shop?c=unique-do" class="btn small solid">View</a></div></div>` : ""}

    <section class="section seller-directory" aria-label="Find your DO seller storefronts">
      <div class="wrap">
        <div class="section-head"><div><p class="eyebrow">Independent brands · organised on DO</p><h2 class="display">Find your DO!</h2></div><div class="seller-directory-actions"><a class="shelf-link" href="#/maps">DO Maps <span aria-hidden="true">↗</span></a><a class="shelf-link" href="#/shop?source=sellers">Shop all seller products <span aria-hidden="true">↗</span></a></div></div>
        ${sellerSections || `<div class="empty"><b>New independent brands are on the way</b>Seller storefronts and their published products will appear here when they are live on DO.</div>`}
      </div>
    </section>

    <section class="do-value-strip" aria-label="The DO experience"><div class="wrap">
      <div><span>01</span><b>Curated drops</b><small>Focused collections, not endless clutter</small></div>
      <div><span>02</span><b>Clear product details</b><small>Choose your piece and size with confidence</small></div>
      <div><span>03</span><b>Your DO ID</b><small>Keep your account, orders and saved pieces together</small></div>
    </div></section>

    <section class="section unique-home"><div class="wrap split">
      ${uniqueStage(unique, "reveal")}
      <div class="reveal"><p class="eyebrow">02 · Limited edition · Member access</p><h2 class="display">Not everyone gets a <span class="accent">Unique DO.</span></h2>
        <p>${unique ? esc(unique.description) : "One-of-one pieces for DO ID holders. The next Unique DO drop is on the way."}</p>
        ${unique ? `<div class="hero-meta" style="margin:0 0 28px"><div><b>${S.inr(S.priceInfo(unique).amount)}</b><span>${S.priceInfo(unique).label}</span></div><div><b>${unique.bidCount || 0}</b><span>Bids</span></div><div><b data-countdown="${esc(unique.auctionEnd || "")}">${unique.auctionEnd ? timeLeft(unique.auctionEnd) : "Open"}</b><span>Closes in</span></div></div><a class="btn solid" href="/products/${encodeURIComponent(unique.slug || slug(unique.name) || unique.id)}">Discover this piece →</a>` : `<a class="btn solid" href="#/account/membership">Get my DO ID →</a>`}
      </div>
    </div></section>

    <section class="section"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">03 · Why DO</p><h2 class="display">Built to stand out</h2></div></div>
      <div class="pillars reveal">
        <div><span class="num">01</span><b>Premium cotton</b><p>Heavyweight fabrics that hold their shape wash after wash.</p></div>
        <div><span class="num">02</span><b>Limited runs</b><p>Every drop is numbered. When a size is gone, it's gone.</p></div>
        <div><span class="num">03</span><b>Thoughtful design</b><p>Clear details, considered finishes and purposeful design.</p></div>
        <div><span class="num">04</span><b>Desi by design</b><p>Designed in India, for the new generation.</p></div>
      </div>
    </div></section>

    <section class="section"><div class="wrap split">
      <div class="reveal"><p class="eyebrow">04 · Make it yours</p><h2 class="display">Your store, your mood.</h2><p>${THEMES.length} colour themes and ${LAYOUTS.length} storefront layouts. Mix any palette with any layout, then preview your storefront in the colour choice you select.</p><div class="hero-actions"><button class="btn" data-open-style>Change the style</button><button class="btn ghost" data-surprise>Surprise me</button></div><p class="note" style="margin-top:12px">Tip: press <kbd>/</kbd> anywhere to search.</p></div>
      <img src="img/beyond.webp" alt="Beyond Fashion campaign artwork" loading="lazy" class="reveal theme-artwork" data-theme-artwork="beyond-fashion">
    </div></section>`;
  }

  function shop(params) {
    const cats = [...new Set(catalog.map(p => p.category))];
    const c = params.get("c") || "all"; const q = (params.get("q") || "").trim().toLowerCase(); const sort = params.get("s") || "new";
    const availability = params.get("availability") || "all";
    const source = params.get("source") || "all";
    const size = params.get("size") || "all";
    const minPrice = Math.max(0, Number(params.get("min") || 0));
    const maxPrice = Math.max(0, Number(params.get("max") || 0));
    const sizeOptions = ["XS", "S", "M", "L", "XL", "XXL", "One Size"].filter(value => catalog.some(p => Number(p.stock?.[value] || 0) > 0));
    const matchesQuery = p => !q || window.DOProductSearch.score(p, q) > 0;
    const pr = p => S.priceInfo(p).amount;
    let list = catalog.filter(p =>
      (c === "all" || slug(p.category) === c) &&
      matchesQuery(p) &&
      (availability !== "stock" || S.totalStock(p) > 0) &&
      (source === "all" || (source === "do" ? !p.sellerName : !!p.sellerName)) &&
      (size === "all" || Number(p.stock?.[size] || 0) > 0) &&
      (!minPrice || pr(p) >= minPrice) &&
      (!maxPrice || pr(p) <= maxPrice)
    );
    const cmp = { new: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)), low: (a, b) => pr(a) - pr(b), high: (a, b) => pr(b) - pr(a), stock: (a, b) => S.totalStock(b) - S.totalStock(a) }[sort];
    list.sort((a, b) => {
      if (q && sort === "new") {
        const relevance = window.DOProductSearch.score(b, q) - window.DOProductSearch.score(a, q);
        if (relevance) return relevance;
      }
      return cmp(a, b);
    });
    const link = (k, v) => { const p = new URLSearchParams(params); if (v === "all" || v === "") p.delete(k); else p.set(k, v); const s = p.toString(); return "#/shop" + (s ? "?" + s : ""); };
    return `<section class="section" style="padding-top:48px"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Shop</p><h2 class="display">All products</h2></div><p data-shop-count>${list.length} ${list.length === 1 ? "piece" : "pieces"}${c !== "all" ? " in " + esc(cats.find(x => slug(x) === c) || c) : ""}</p></div>
      <div class="toolbar">
        <div class="chips" role="group" aria-label="Filter by collection">
          <a class="chip" href="${link("c", "all")}" aria-pressed="${c === "all"}">All</a>
          ${cats.map(x => `<a class="chip" href="${link("c", slug(x))}" aria-pressed="${c === slug(x)}">${esc(x)}</a>`).join("")}
        </div>
        <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr-only">Search</span><input id="q" type="search" placeholder="Search hoodies, joggers…" value="${esc(params.get("q") || "")}"></label>
        <label><span class="sr-only">Availability</span><select class="sort" id="availabilityFilter" aria-label="Availability"><option value="all" ${availability === "all" ? "selected" : ""}>All availability</option><option value="stock" ${availability === "stock" ? "selected" : ""}>In stock only</option></select></label>
        <label><span class="sr-only">Seller</span><select class="sort" id="sourceFilter" aria-label="Seller"><option value="all" ${source === "all" ? "selected" : ""}>All sellers</option><option value="do" ${source === "do" ? "selected" : ""}>DO originals</option><option value="sellers" ${source === "sellers" ? "selected" : ""}>Independent sellers</option></select></label>
        <label><span class="sr-only">Size</span><select class="sort" id="sizeFilter" aria-label="Available size"><option value="all" ${size === "all" ? "selected" : ""}>All sizes</option>${sizeOptions.map(value => `<option value="${esc(value)}" ${size === value ? "selected" : ""}>Size ${esc(value)}</option>`).join("")}</select></label>
        <label><span class="sr-only">Minimum price in rupees</span><input class="sort price-filter" id="minPriceFilter" type="number" min="0" inputmode="numeric" placeholder="Min ₹" aria-label="Minimum price" value="${minPrice || ""}"></label>
        <label><span class="sr-only">Maximum price in rupees</span><input class="sort price-filter" id="maxPriceFilter" type="number" min="0" inputmode="numeric" placeholder="Max ₹" aria-label="Maximum price" value="${maxPrice || ""}"></label>
        <label><span class="sr-only">Sort</span><select class="sort" id="sort">
          <option value="new" ${sort === "new" ? "selected" : ""}>Newest</option><option value="low" ${sort === "low" ? "selected" : ""}>Price: low to high</option><option value="high" ${sort === "high" ? "selected" : ""}>Price: high to low</option><option value="stock" ${sort === "stock" ? "selected" : ""}>Most in stock</option></select></label>
      </div>
      <div class="shop-results" id="shopResults">${list.length ? grid(list) : `<div class="empty"><b>Nothing matches that yet</b>Try another word or <a href="#/shop" class="accent">clear the filters</a>.</div>`}</div>
    </div></section>`;
  }
  function bindShop(params) {
    const q = $("#q");
    let t;
    let composing = false;
    const updateResults = () => {
      const current = location.hash.slice(1).split("?");
      const p = new URLSearchParams(current[1] || "");
      const value = q.value.trim();
      value ? p.set("q", value) : p.delete("q");
      history.replaceState(null, "", "#/shop?" + p.toString());
      const template = document.createElement("template");
      template.innerHTML = shop(p);
      const nextResults = template.content.querySelector("#shopResults");
      const currentResults = $("#shopResults");
      const nextCount = template.content.querySelector("[data-shop-count]");
      const currentCount = $("[data-shop-count]");
      if (nextResults && currentResults) currentResults.innerHTML = nextResults.innerHTML;
      if (nextCount && currentCount) currentCount.textContent = nextCount.textContent;
    };
    const scheduleResults = () => { clearTimeout(t); t = setTimeout(updateResults, 140); };
    q?.addEventListener("compositionstart", () => { composing = true; });
    q?.addEventListener("compositionend", () => { composing = false; scheduleResults(); });
    q?.addEventListener("input", () => { if (!composing) scheduleResults(); });
    const updateFilter = (key, value) => {
      const current = location.hash.slice(1).split("?");
      const p = new URLSearchParams(current[1] || "");
      value && value !== "all" ? p.set(key, value) : p.delete(key);
      location.hash = "#/shop?" + p.toString();
    };
    $("#availabilityFilter")?.addEventListener("change", e => updateFilter("availability", e.target.value));
    $("#sourceFilter")?.addEventListener("change", e => updateFilter("source", e.target.value));
    $("#sizeFilter")?.addEventListener("change", e => updateFilter("size", e.target.value));
    $("#minPriceFilter")?.addEventListener("change", e => updateFilter("min", e.target.value));
    $("#maxPriceFilter")?.addEventListener("change", e => updateFilter("max", e.target.value));
    $("#sort")?.addEventListener("change", e => updateFilter("s", e.target.value));
  }

  function pdp(id) {
    const p = byId(id);
    if (!p) return `<div class="wrap"><div class="empty" style="margin:80px 0"><b>That product isn't available</b><a class="accent" href="#/shop">Back to the shop</a></div></div>`;
    const sizes = S.sizesOf(p); const auction = isAuction(p); const pi = S.priceInfo(p);
    const related = catalog.filter(x => x.id !== p.id && !isAuction(x))
      .sort((a, b) => {
        const aSame = a.category === p.category ? 0 : 1, bSame = b.category === p.category ? 0 : 1;
        return aSame - bSame || Math.abs(S.priceInfo(a).amount - S.priceInfo(p).amount) - Math.abs(S.priceInfo(b).amount - S.priceInfo(p).amount);
      }).slice(0, 3);
    return `<div class="wrap"><p class="crumbs"><a href="#/shop">Shop</a> / <a href="/category/${encodeURIComponent(slug(p.category))}">${esc(p.category)}</a> / ${esc(p.name)}</p>
    <div class="pdp">
      <div class="pdp-media">${auction ? uniqueStage(p, "", true) : `<div class="main product-turn" id="productTurn"><img data-turn-image src="${esc(p.image)}" alt="${esc(p.name)} front view">${p.backImage ? `<div class="product-turn-controls"><button type="button" data-product-side="front" aria-pressed="true">Front</button><button type="button" data-product-side="back" aria-pressed="false">Back</button><small>Drag the photo or tap to switch views</small></div>` : ""}</div>`}</div>
      <div class="pdp-info">
        <p class="eyebrow">${esc(p.category)}${auction ? " · One of one" : ""}</p>
        <h1 class="display">${esc(p.name)}</h1>
        <div class="pdp-price">${pi.label ? `<span class="note" style="display:block;font-size:12px;letter-spacing:.14em;text-transform:uppercase">${pi.label}</span>` : ""}${S.inr(pi.amount)}${auction && p.auctionEnd ? ` <span class="note">· ${timeLeft(p.auctionEnd)}</span>` : ""}</div>
        ${p.sellerName ? `<p class="sold-by big">Sold by ${p.sellerSlug ? `<a href="/s/${encodeURIComponent(p.sellerSlug)}"><b>${esc(p.sellerName)}</b></a>` : `<b>${esc(p.sellerName)}</b>`} · shipped by the seller, paid safely through DO</p>` : ""}
        <p class="pdp-desc">${esc(p.description)}</p>
        <div class="pdp-social">${heart(p, true)}<button class="chip" data-share="${p.id}" data-via="wa"><svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Zm0 1.6a7.4 7.4 0 1 1-3.8 13.8l-.3-.2-2.7.7.7-2.6-.2-.3A7.4 7.4 0 0 1 12 4.6Zm-3 3.6c-.2 0-.5 0-.7.3-.2.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.8 2.8 4.4 3.8 2.2.9 2.6.7 3.1.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3l-1.7-.8c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6 6 0 0 1-3-2.6c-.2-.4.2-.3.6-1.1.1-.1 0-.3 0-.4l-.8-1.9c-.2-.5-.4-.4-.6-.4H9Z"/></svg>Share on WhatsApp</button><button class="chip" data-share="${p.id}">Copy link</button></div>
        ${auction ? bidPanel(p) : `
        <div><div style="display:flex;justify-content:space-between;margin-bottom:10px"><span class="eyebrow">Select size</span><span class="note" id="stockNote"></span></div>
          <div class="size-grid" role="radiogroup" aria-label="Size">${sizes.map(s => { const n = Number(p.stock[s] || 0); return `<button class="size ${n > 0 && n <= 3 ? "low" : ""}" role="radio" aria-checked="false" aria-pressed="false" data-size="${esc(s)}" ${n > 0 ? "" : "disabled"}>${esc(s)}<small>${n > 0 ? (n <= 3 ? n + " left" : "In stock") : "Sold out"}</small></button>`; }).join("")}</div></div>
        <details class="fit-finder"><summary>Not sure? Find my size</summary>
          <div class="fit-row"><input class="input" id="fh" type="number" inputmode="numeric" placeholder="Height cm" aria-label="Height in cm"><input class="input" id="fw" type="number" inputmode="numeric" placeholder="Weight kg" aria-label="Weight in kg"><button class="btn small" id="fitGo">Suggest</button></div>
          <p class="fit-result" id="fitOut">A quick guide for the DO relaxed fit.</p></details>
        <div class="buy-row"><div class="qty" role="group" aria-label="Quantity"><button id="qm" aria-label="Decrease">−</button><span id="qv">1</span><button id="qp" aria-label="Increase">+</button></div>
          <button class="btn solid" id="addBtn" disabled>Select a size</button></div>
        <p class="note" id="qtyTotal" aria-live="polite"></p>`}
        <div class="perks">
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>Ships across India</div>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16"/></svg>Pay by UPI, verified by the DO team</div>
          <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7l7-4z"/></svg>Limited run, authentic DO</div>
        </div>
      </div>
    </div>
    ${related.length ? `<section class="section" style="border-top:1px solid var(--line);border-bottom:0"><div class="section-head"><div><p class="eyebrow">Complete the fit</p><h2 class="display" style="font-size:clamp(32px,4vw,52px)">Wear it with</h2></div></div>${grid(related)}</section>` : ""}
    </div>`;
  }
  function bindPdp(id) {
    const p = byId(id); if (!p) return; S.markViewed(p.id); bindStage(); if (isAuction(p)) { bindBid(p); return; }
    if (p.backImage) {
      const viewer = $("#productTurn"), image = $("[data-turn-image]", viewer); let side = "front", startX = null;
      const showSide = next => { side = next; image.src = next === "back" ? p.backImage : p.image; image.alt = p.name + " " + next + " view"; $("[data-product-side]", viewer).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.productSide === next))); };
      $("[data-product-side]", viewer).forEach(b => b.addEventListener("click", () => showSide(b.dataset.productSide)));
      viewer.addEventListener("pointerdown", e => { startX = e.clientX; });
      viewer.addEventListener("pointerup", e => { if (startX !== null && Math.abs(e.clientX - startX) > 24) showSide(e.clientX < startX ? "back" : "front"); startX = null; });
    }
    let size = null, qty = 1; const unit = S.priceInfo(p).amount;
    const add = $("#addBtn"), qv = $("#qv");
    const sync = () => {
      const max = size ? Math.min(10, Number(p.stock[size] || 0)) : 10; if (qty > max) qty = max || 1;
      qv.textContent = qty; add.disabled = !size; add.textContent = size ? "Add to bag" : "Select a size";
      $("#qtyTotal").textContent = qty > 1 ? `${qty} × ${S.inr(unit)} = ${S.inr(unit * qty)}` : "";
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
    const name = saved.name || user?.name || "";
    return `<div class="wrap"><div class="checkout">
      <div><p class="steps"><span>Bag</span>·<span aria-current="step">Delivery</span>·<span>Razorpay payment</span>·<span>Verified</span></p>
        <h1 class="display" style="font-size:clamp(40px,5vw,64px);margin-bottom:20px">Delivery details</h1>
        ${user ? `<div class="signed-as">${avatar(user, 28)}<span>Checking out as <b>${esc(user.name)}</b>. This order will show in your account.</span></div>` : `<div class="signed-as"><span>Have a DO ID? <button class="link" data-signin>Sign in</button> to track this order from your account. Or just check out as a guest.</span></div>`}
        <form class="form" id="coForm" novalidate>
          <div class="field"><label for="cn">Full name</label><input id="cn" name="name" autocomplete="name" value="${esc(name)}" required><span class="err"></span></div>
          <div class="two"><div class="field"><label for="cp">Mobile number</label><input id="cp" name="phone" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit mobile" value="${esc(saved.phone || "")}" required><span class="err"></span></div>
          <div class="field"><label for="cz">PIN code</label><input id="cz" name="pin" inputmode="numeric" autocomplete="postal-code" maxlength="6" value="${esc(saved.pin || "")}" required><span class="err"></span></div></div>
          <div class="field"><label for="ca">Address</label><textarea id="ca" name="address" autocomplete="street-address" placeholder="House, street, area, city, state" required>${esc(saved.address || "")}</textarea><span class="err"></span></div>
          <label class="check"><input type="checkbox" id="remember" ${saved.name || user ? "checked" : ""}> Remember this address on this device</label>
          <div id="coNotice" class="co-notice" role="status" hidden></div>
          <div id="tsSlot" class="ts-slot"></div>
          <button class="btn solid block" type="submit" id="placeBtn">Place order · ${S.inr(cartTotal())}</button>
          <p class="note">After your order is reserved, pay through the DO Razorpay payment link or QR, then submit your UTR for manual verification.</p>
        </form></div>
      <aside class="summary"><h3>Order summary</h3>${lines.map(l => lineHTML(l, true)).join("")}<div class="total-row" style="margin-top:16px"><span>Total</span><span>${S.inr(cartTotal())}</span></div></aside>
    </div></div>`;
  }
  /* Cloudflare Turnstile (only when the Worker has TURNSTILE_SECRET + TURNSTILE_SITE_KEY). */
  let tsToken = "", tsWidget = null;
  function mountTurnstile(slot, sitekey) {
    tsToken = ""; tsWidget = null;
    const draw = () => { if (!window.turnstile || !slot.isConnected) return; tsWidget = window.turnstile.render(slot, { sitekey, theme: "auto", callback: t => { tsToken = t; }, "expired-callback": () => { tsToken = ""; }, "error-callback": () => { tsToken = ""; } }); };
    if (window.turnstile) { draw(); return; }
    let sc = document.querySelector("script[data-ts]");
    if (!sc) { sc = document.createElement("script"); sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; sc.async = true; sc.dataset.ts = "1"; document.head.append(sc); }
    sc.addEventListener("load", draw, { once: true });
  }
  function bindCheckout() {
    const f = $("#coForm"); if (!f) return;
    let cfg = null; const btn = $("#placeBtn"); const notice = $("#coNotice");
    S.checkoutConfig().then(c => {
      cfg = c; if (!f.isConnected) return;
      if (c.upi_ready === false && !c.payment_link) { notice.hidden = false; notice.className = "co-notice bad"; notice.textContent = "Online checkout is temporarily unavailable. Your bag is saved. Please try again later or message DO on Instagram."; btn.disabled = true; }
      if (c.turnstile_site_key) mountTurnstile($("#tsSlot"), c.turnstile_site_key);
    });
    const rules = { name: v => (v.trim().length >= 2 && v.trim().length <= 100) || "Enter your full name.", phone: v => /^[6-9]\d{9}$/.test(v.replace(/\D/g, "")) || "Enter a valid 10-digit Indian mobile number.", pin: v => /^\d{6}$/.test(v.trim()) || "PIN code must be 6 digits.", address: v => (v.trim().length >= 10 && v.trim().length <= 500) || "Add your full address (10 to 500 characters)." };
    const check = el => { const r = rules[el.name](el.value); const fld = el.closest(".field"); fld.classList.toggle("invalid", r !== true); fld.querySelector(".err").textContent = r === true ? "" : r; return r === true; };
    $$("input[name],textarea[name]", f).forEach(el => el.addEventListener("blur", () => check(el)));
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const els = $$("input[name],textarea[name]", f); if (!els.map(check).every(Boolean)) { els.find(el => el.closest(".invalid"))?.focus(); return; }
      if (cfg?.turnstile_site_key && !tsToken) { notice.hidden = false; notice.className = "co-notice warn"; notice.textContent = "Please complete the quick security check above the button."; return; }
      const customer = Object.fromEntries(els.map(el => [el.name, el.value.trim()])); customer.phone = customer.phone.replace(/\D/g, "");
      if ($("#remember").checked) S.saveAddress(customer); else localStorage.removeItem("do-pb-address");
      btn.disabled = true; btn.textContent = "Reserving your pieces…"; notice.hidden = true;
      try {
        const res = await S.placeOrder(customer, S.cart().map(({ id, size, qty }) => ({ id, size, qty })), tsToken);
        S.setCart([]); location.hash = "#/order/" + encodeURIComponent(res.id);
      } catch (err) {
        btn.disabled = false; btn.textContent = "Try again · " + S.inr(cartTotal());
        notice.hidden = false; notice.className = "co-notice bad"; notice.textContent = err.message; notice.scrollIntoView({ block: "center", behavior: "smooth" });
        if (tsWidget !== null && window.turnstile) { try { window.turnstile.reset(tsWidget); } catch { } tsToken = ""; }
      }
    });
  }

  /* ---------- Razorpay hosted payment + manual UTR review ---------- */
  let holdTimer = null;
  const canAcceptLivePayment = ["desiofficials.com", "www.desiofficials.com"].includes(location.hostname);
  /* DO's own Google Pay QR (owner's UPI). Shown as a backup if the amount QR won't scan. */
  const staticQR = amount => `<details class="alt-qr"><summary>DO Razorpay payment QR</summary><img src="/img/do-upi-qr.webp" width="320" height="400" loading="lazy" alt="DESI OFFICIALS Razorpay payment QR"><p class="note center">Enter exactly ${S.inr(amount)} yourself, then submit the 12-digit UTR here.</p></details>`;
  const termsCheck = (id, extra = "") => `<label class="terms-check" for="${id}"><input type="checkbox" id="${id}" required> <span>I accept the <a href="/terms.html" target="_blank" rel="noopener">DO Terms &amp; Conditions</a>${extra}: the DO name, logo, designs and site data belong to Desi Officials and its owner Desi Officials, and misuse can lead to legal action.</span></label>`;
  const isPhone = () => matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  function order(id) {
    return `<div class="wrap"><div class="pay" id="payView" data-id="${esc(id)}"><div class="skeleton" style="height:320px;border-radius:var(--radius)"></div></div></div>`;
  }
  async function bindOrder(id) {
    const v = $("#payView"); if (!v) return;
    let o = S.localOrder(id);
    const fresh = await S.refreshOrder(id); if (fresh) o = { ...(o || {}), ...fresh };
    if (!v.isConnected) return;
    if (!o) { v.innerHTML = `<div class="empty" style="margin:60px 0"><b>Order not found on this device</b>If you placed this order on another phone, open it there, or check its status in your DO account.<br><a class="btn solid" href="#/account/orders" style="margin-top:16px">My orders</a></div>`; return; }
    const st = o.status || "awaiting_payment";
    const expires = o.expires_at ? new Date(o.expires_at) : new Date(new Date(o.ts || Date.now()).getTime() + (Number(o.hold_minutes) || 120) * 60000);
    const lines = (o.lines || []).map(l => `<div class="pay-line"><span>${esc(l.name)} <em>· ${esc(l.size)} × ${l.qty}</em></span><b>${S.inr((l.price || 0) * l.qty)}</b></div>`).join("");
    const head = `<p class="steps"><span>Bag</span>·<span>Delivery</span>·<span ${st === "awaiting_payment" ? 'aria-current="step"' : ""}>UPI payment</span>·<span ${st !== "awaiting_payment" ? 'aria-current="step"' : ""}>Verified</span></p>
      <div class="pay-head"><div><p class="eyebrow">Order</p><div class="order-id">${esc(o.id)}</div></div><div class="pay-amt"><span>Amount</span><b>${S.inr(o.total || 0)}</b></div></div>`;
    const summary = lines ? `<details class="pay-sum"><summary>${(o.lines || []).length} item${(o.lines || []).length > 1 ? "s" : ""} in this order</summary>${lines}</details>` : "";
    if (st !== "awaiting_payment") {
      const msg = st === "payment_submitted" ? "Payment reference received. The DO team is matching it with the credited amount; you'll see the status change here and in your account."
        : st === "awaiting_payment" ? "UPI details aren't available for this order on this device. Open it from the device you placed it on, or message DO with the order ID."
        : "Here's the latest status of your order.";
      v.innerHTML = `${head}<div class="pay-done"><div class="tick"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="m5 12 5 5L20 7"/></svg></div><div>${pill(st)}<p>${msg}</p></div></div>${summary}
        <div class="hero-actions"><a class="btn solid" href="#/account/orders">${user ? "Track in my account" : "My orders"}</a><a class="btn ghost" href="#/shop">Keep shopping</a></div>`;
      if (["payment_submitted", "paid", "processing", "shipped"].includes(st)) {
        v.insertAdjacentHTML("beforeend", '<p class="note" style="margin-top:14px">Need to stop this order? <a href="mailto:desiofficials@gmail.com?subject=Order%20cancellation%20request">Contact DO support</a> as soon as possible. Cancellation after payment is reviewed by the DO team.</p>');
      }
      return;
    }
    v.innerHTML = `${head}
      <p class="hold" id="holdLine" role="status"></p>
      <form class="form" id="cancelForm" novalidate style="margin:18px 0;padding:16px;border:1px solid var(--line);border-radius:var(--radius)">
        <p class="eyebrow">Change your mind?</p>
        <p class="note">You can cancel before submitting payment. Enter the last 4 digits of the checkout phone number to confirm ownership.</p>
        <div class="field"><label for="cancelPhoneLast4">Checkout phone · last 4 digits</label><input id="cancelPhoneLast4" name="phone_last4" inputmode="numeric" maxlength="4" autocomplete="off" required></div>
        <button class="btn ghost block" type="submit" id="cancelOrderBtn">Cancel this order</button>
        <p class="note" id="cancelOrderHint" role="status"></p>
      </form>
      <div class="pay-grid">
        <div class="pay-qr-card">
          <p class="eyebrow">Razorpay · secure payment</p>
          <a class="btn solid block" href="${canAcceptLivePayment ? "https://razorpay.me/@dodesiofficials" : "#"}" ${canAcceptLivePayment ? 'target="_blank" rel="noopener noreferrer"' : 'aria-disabled="true"'}>${canAcceptLivePayment ? "Open Razorpay payment page ↗" : "Preview only · live payment disabled"}</a>
          <p class="note center">Pay the exact amount shown above using a UPI app supported by Razorpay. The QR below is a static payment QR; enter the exact amount.</p>
          ${canAcceptLivePayment ? '<img src="/img/do-upi-qr.webp" width="260" height="320" loading="lazy" alt="DESI OFFICIALS Razorpay payment QR">' : '<p class="note center">Live payment QR is hidden on preview deployments.</p>'}
          <p class="note center">Add this DO order ID in the payment note where possible: <b>${esc(o.id)}</b></p>
        </div>
        <div>
          <ol class="pay-steps">
            <li>Pay exactly <b>${S.inr(o.total)}</b> using the Razorpay page or QR. Add the DO order ID in the payment note where possible.</li>
            <li>Open the payment in your UPI app's history and find the <b>UTR / UPI Ref No.</b> (12 digits).</li>
            <li>Enter it below. DO checks it against the credited amount and manually approves your order.</li>
          </ol>
          <form class="form" id="payForm" novalidate>
            <div class="field"><label for="utr">12-digit UTR / UPI reference</label><input id="utr" name="utr" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="e.g. 4123 5678 9012"><span class="err hint" id="utrHint">Shown in your UPI transaction details.</span></div>
            <div class="two"><div class="field"><label for="papp">UPI app (optional)</label><select id="papp" name="payment_app"><option value="">Select</option><option value="gpay">Google Pay</option><option value="phonepe">PhonePe</option><option value="paytm">Paytm</option><option value="bhim">BHIM</option><option value="other">Other</option></select></div>
            <div class="field"><label for="plast">Payer last 4 digits (optional)</label><input id="plast" name="payer_last4" inputmode="numeric" maxlength="4" autocomplete="off"></div></div>
            <button class="btn solid block" type="submit" id="payBtn" disabled>I've paid · confirm</button>
          </form>
        </div>
      </div>${summary}`;
    const cancelForm = $("#cancelForm");
    const cancelDigits = $("#cancelPhoneLast4");
    const cancelButton = $("#cancelOrderBtn");
    const cancelHint = $("#cancelOrderHint");
    if (o.live && cancelForm) {
      cancelDigits.addEventListener("input", () => { cancelDigits.value = cancelDigits.value.replace(/\D/g, "").slice(0, 4); });
      cancelForm.addEventListener("submit", async e => {
        e.preventDefault();
        if (!/^\d{4}$/.test(cancelDigits.value)) { cancelHint.textContent = "Enter the last 4 digits of the checkout phone."; return; }
        if (!window.confirm("Cancel this unpaid DO order? The reserved stock will be released.")) return;
        cancelButton.disabled = true; cancelButton.textContent = "Cancelling…"; cancelHint.textContent = "";
        try {
          await S.cancelOrder(o.id, cancelDigits.value);
          toast("Order cancelled");
          clearInterval(holdTimer);
          bindOrder(o.id);
        } catch (err) {
          cancelButton.disabled = false; cancelButton.textContent = "Cancel this order";
          cancelHint.textContent = err.message || "Could not cancel this order.";
        }
      });
    } else if (cancelForm) {
      cancelForm.hidden = true;
    }
    const holdLine = $("#holdLine");
    const tick = () => { if (!holdLine.isConnected) { clearInterval(holdTimer); return; } const ms = expires - Date.now(); if (ms <= 0) { holdLine.className = "hold bad"; holdLine.textContent = "The stock hold has ended. If you've already paid, still submit your UTR; otherwise place the order again."; return; } const p = n => String(n).padStart(2, "0"); holdLine.className = "hold"; holdLine.innerHTML = `Your pieces are reserved for <b>${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms % 3600000 / 60000))}:${p(Math.floor(ms % 60000 / 1000))}</b>`; };
    clearInterval(holdTimer); tick(); holdTimer = setInterval(tick, 1000);
    const utr = $("#utr"), payBtn = $("#payBtn"), hint = $("#utrHint");
    utr.addEventListener("input", () => { utr.value = utr.value.replace(/\D/g, "").slice(0, 12); const ok = utr.value.length === 12; payBtn.disabled = !ok; hint.textContent = ok ? "Format looks right. DO will verify it." : utr.value ? `${12 - utr.value.length} more digit${12 - utr.value.length === 1 ? "" : "s"}` : "Shown in your UPI transaction details."; utr.closest(".field").classList.toggle("ok", ok); utr.closest(".field").classList.remove("invalid"); });
    $("#plast").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); });
    $("#payForm").addEventListener("submit", async e => {
      e.preventDefault(); if (utr.value.length !== 12) return;
      payBtn.disabled = true; payBtn.textContent = "Submitting…";
      const data = { utr: utr.value, payment_app: $("#papp").value, payer_last4: $("#plast").value };
      try { await S.submitPayment(o.id, data); toast("Payment reference submitted"); clearInterval(holdTimer); window.scrollTo({ top: 0, behavior: "smooth" }); bindOrder(o.id); }
      catch (err) { payBtn.disabled = false; payBtn.textContent = "I've paid · confirm"; hint.textContent = err.message; utr.closest(".field").classList.add("invalid"); toast(err.message); }
    });
  }

  function lookbook() {
    const shots = [["img/frequency.webp", "Enter the Frequency, 2026"], ["img/beyond.webp", "Beyond Fashion"], ["img/jacket.webp", "Frequency track jacket"], ["img/hero.webp", "Till Infinite"], ["img/hoodie.webp", "Zipper hoodie"], ["img/joggers.webp", "Cargo joggers"]];
    return `<section class="section" style="padding-top:48px"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Lookbook</p><h2 class="display">The campaigns</h2></div><p>Every image from the DO archive, in one place.</p></div>
      <div class="grid lookbook-grid">${shots.map(([src, t]) => `<figure class="card reveal"><div class="card-media" style="aspect-ratio:1"><img src="${src}" alt="${esc(t)}" loading="lazy"></div><figcaption class="card-body"><span class="card-title" style="font-size:18px">${esc(t)}</span></figcaption></figure>`).join("")}</div>
    </div></section>`;
  }

  /* ---------- Account ---------- */
  const STATUS = { awaiting_payment: ["Awaiting payment", "warn"], payment_submitted: ["Payment submitted", "info"], paid: ["Paid", "ok"], confirmed: ["Confirmed", "ok"], shipped: ["Shipped", "ok"], delivered: ["Delivered", "ok"], cancelled: ["Cancelled", "bad"], expired: ["Expired", "bad"], rejected: ["Payment rejected", "bad"] };
  const pill = st => { const [t, k] = STATUS[st] || [String(st || "Pending").replace(/_/g, " "), "info"]; return `<span class="pill ${k}">${esc(t)}</span>`; };
  const fmtDate = d => d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

  function accountShell(tab) {
    if (!user) return `<div class="wrap"><div class="auth-gate">
      <p class="eyebrow">Your DO ID</p><h1 class="display">Sign in to see your account</h1>
      <p class="note" style="font-size:15px">Orders, bids, membership and saved addresses all live here.</p>
      <button class="btn solid" data-signin>Sign in / Create DO ID</button></div></div>`;
    const tabs = [["", "Overview"], ["orders", "Orders"], ["saved", "Saved"], ["bids", "Bids"], ["membership", "Membership"], ["details", "Details & style"]];
    return `<div class="wrap account">
      <div class="acct-head">${avatar(user, 56)}<div><p class="eyebrow">My account</p><h1 class="display">Hey, ${esc(firstName())}</h1></div><button class="btn ghost small" data-signout style="margin-left:auto">Sign out</button></div>
      <nav class="acct-tabs" aria-label="Account sections">${tabs.map(([k, l]) => `<a href="#/account${k ? "/" + k : ""}" aria-current="${tab === k ? "page" : "false"}">${l}</a>`).join("")}</nav>
      <div id="acctBody"><div class="skeleton" style="height:240px"></div></div></div>`;
  }
  const LEVELS = { infinite: "Join The DO · Lifetime", m1: "1 Month", m6: "6 Months", m12: "12 Months", BASIC: "DO ID" };
  const levelName = l => LEVELS[l] || String(l || "DO ID");
  function planCards(plans, pick) {
    const all = Object.entries(plans);
    const list = all.filter(([, p]) => p.days > 0 && p.price > 0);
    const base = list.find(([k]) => k === "m1")?.[1];
    const perMonth = p => p.price / (p.days / 30.4);
    const best = list.reduce((b, x) => !b || perMonth(x[1]) < perMonth(b[1]) ? x : b, null)?.[0];
    const life = all.filter(([, p]) => p.lifetime).map(([k, p]) => `<button type="button" class="plan join${k === pick ? " picked" : ""}" data-plan="${esc(k)}" aria-pressed="${k === pick}"><span class="plan-tag">Start here</span><span class="eyebrow">${esc(p.label)}</span><b>${S.inr(p.price)}</b><em>One-time · lifetime DO ID</em><em class="save">Bid on Unique DOs, member drops</em></button>`);
    const timed = list.map(([k, p]) => { const months = Math.round(p.days / 30.4); const save = base ? base.price * months - p.price : 0;
      return `<button type="button" class="plan${k === best && list.length > 1 ? " best" : ""}${k === pick ? " picked" : ""}" data-plan="${esc(k)}" aria-pressed="${k === pick}">${k === best && list.length > 1 ? `<span class="plan-tag">Best value</span>` : ""}<span class="eyebrow">${esc(p.label)}</span><b>${S.inr(p.price)}</b><em>${months > 1 ? `≈ ${S.inr(Math.round(perMonth(p)))}/month` : p.days + " days"}</em>${save > 0 ? `<em class="save">Save ${S.inr(save)}</em>` : ""}</button>`; });
    return life.concat(timed).join("");
  }
  function idCard(m) {
    const memberId = m?.customer?.member_id || user.memberId || "DO ID pending";
    const lvl = levelName(m?.membership?.level);
    const active = m?.membership?.active_paid || m?.membership?.status === "ACTIVE";
    const since = fmtDate(m?.customer?.created_at || user.joined);
    const email = user.email || m?.customer?.email || "Email unavailable";
    const logins = Math.max(0, Number(user.loginCount ?? m?.customer?.login_count ?? 0) || 0);
    const visits = Math.max(0, Number(user.visitCount ?? m?.customer?.visit_count ?? 0) || 0);
    const bars = Array.from(memberId.replace(/\W/g, "")).map((ch, i) => `<i style="height:${30 + (ch.charCodeAt(0) * 7 + i * 13) % 70}%"></i>`).join("");
    return `<div class="id-card">
      <div class="idc-top"><span class="logo-mark idc-logo" role="img" aria-label="DO"></span><span class="pill ${active ? "ok" : "info"}">${esc(lvl)}${active ? " · Active" : ""}</span></div>
      <div class="idc-identity"><div class="idc-name">${esc(user.name || "DO Member")}</div><div class="idc-email" title="${esc(email)}">${esc(email)}</div></div>
      <div class="idc-row"><div><span>Member ID</span><b>${esc(memberId)}</b></div><div><span>Since</span><b>${esc(since || "Today")}</b></div></div>
      <div class="idc-activity" aria-label="Account activity"><div><span>Logins</span><b>${logins.toLocaleString("en-IN")}</b></div><div><span>Site visits</span><b>${visits.toLocaleString("en-IN")}</b></div></div>
      <div class="idc-bars" aria-hidden="true">${bars}</div>
    </div>`;
  }
  async function accountBody(tab) {
    const body = $("#acctBody"); if (!body) return;
    if (tab === "") {
      const [m, orders, bids] = await Promise.all([S.membership(), S.myOrders(), S.myBids()]);
      const pending = orders.filter(o => o.payment_status === "pending" || o.status === "awaiting_payment").length;
      const viewed = S.viewed().map(byId).filter(Boolean).slice(0, 3);
      const picks = viewed.length ? viewed : catalog.filter(p => p.status === "live").slice(0, 3);
      body.innerHTML = `<div class="acct-grid">
        ${idCard(m)}
        <div class="acct-stats">
          <a href="#/account/orders" class="stat-tile"><span>Orders</span><b>${orders.length}</b><em>${pending ? pending + " awaiting payment" : "All settled"}</em></a>
          <a href="#/account/bids" class="stat-tile"><span>Bids</span><b>${bids.length}</b><em>${bids.length ? "On Unique DOs" : "None yet"}</em></a>
          <a href="#/account/membership" class="stat-tile"><span>Membership</span><b>${m?.membership ? esc(m.membership.level) : "Free"}</b><em>${m?.membership?.expires_at ? "Until " + fmtDate(m.membership.expires_at) : m?.membership ? "Active" : "Upgrade for drops"}</em></a>
          <button class="stat-tile" data-open-style><span>Style</span><b>${esc(THEMES.find(t => t.id === S.theme())?.name)}</b><em>${esc(LAYOUTS.find(l => l.id === S.layout())?.name)} layout</em></button>
        </div></div>
        <div class="section-head" style="margin:40px 0 20px"><div><p class="eyebrow">${viewed.length ? "Recently viewed" : "Picked for you"}</p><h2 class="display" style="font-size:clamp(28px,3.5vw,40px)">For ${esc(firstName())}</h2></div></div>
        ${grid(picks)}`;
      observeReveal(); return;
    }
    if (tab === "orders") {
      const orders = await S.myOrders();
      body.innerHTML = orders.length ? `<div class="olist">${orders.map(o => `<div class="orow">
        <div><b class="mono">${esc(o.id)}</b><span>${fmtDate(o.ts || o.at)}${o.lines ? " · " + o.lines.length + " item" + (o.lines.length > 1 ? "s" : "") : o.items ? " · " + o.items.length + " item" + (o.items.length > 1 ? "s" : "") : ""}</span></div>
        <div class="orow-mid">${pill(o.status)}${o.payment_status && o.payment_status !== "pending" ? pill(o.payment_status) : ""}</div>
        <b class="price">${S.inr(o.total)}</b>
        ${o.status === "awaiting_payment" ? `<a class="btn small solid" href="#/order/${encodeURIComponent(o.id)}">Pay by UPI</a>` : `<a class="btn small" href="#/order/${encodeURIComponent(o.id)}">View</a>`}
      </div>`).join("")}</div><p class="note" style="margin-top:14px">Orders placed on this device are listed here. Statuses update from the DO team's payment review.</p>`
        : `<div class="empty"><b>No orders yet</b>When you check out, your orders and payment status show up here.<br><a class="btn solid" href="#/shop" style="margin-top:16px">Start shopping</a></div>`;
      return;
    }
    if (tab === "saved") {
      const list = S.saved().map(byId).filter(Boolean);
      body.innerHTML = list.length ? `<p class="note" style="margin-bottom:18px">${list.length} saved piece${list.length > 1 ? "s" : ""}. Tap a size to add it straight to your bag.</p>${grid(list)}`
        : `<div class="empty"><b>Nothing saved yet</b>Tap the heart on any product to keep it here for later.<br><a class="btn solid" href="#/shop" style="margin-top:16px">Browse the shop</a></div>`;
      observeReveal(); return;
    }
    if (tab === "bids") {
      const bids = await S.myBids();
      body.innerHTML = bids.length ? `<div class="olist">${bids.map(b => { const win = Number(b.amount) >= Number(b.highest_bid); return `<div class="orow"><div><b>${esc(b.product_name)}</b><span>${fmtDate(b.created_at)}${b.auction_end ? " · ends " + fmtDate(b.auction_end) : ""}</span></div><div class="orow-mid"><span class="pill ${win ? "ok" : "bad"}">${win ? "Highest bid" : "Outbid"}</span></div><b class="price">${S.inr(b.amount)}</b><a class="btn small ghost" href="/products/${encodeURIComponent(b.product_slug || b.product_id || "")}">${win ? "View" : "Bid again"}</a></div>`; }).join("")}</div>`
        : `<div class="empty"><b>No bids yet</b>Unique DOs are one-of-one pieces auctioned to members.<br><a class="btn solid" href="#/shop?c=unique-do" style="margin-top:16px">See Unique DOs</a></div>`;
      return;
    }
    if (tab === "membership") {
      const [m, co] = await Promise.all([S.membership(), S.membershipCheckout()]);
      const cur = m?.membership; const lifetime = cur?.lifetime || cur?.level === "infinite";
      const paid = cur && cur.level !== "BASIC" && cur.active_paid;
      let pick = null;
      const draw = () => {
        body.innerHTML = `<div class="acct-grid">${idCard(m)}<div>
        <h3 class="h3">${lifetime ? "You're a lifetime DO member" : paid ? `You're a ${esc(levelName(cur.level))} member` : "Join The DO"}</h3>
        <p class="note" style="font-size:14px;margin:6px 0 18px">${lifetime ? "Join The DO never expires. Thanks for being part of DO." : paid && cur.expires_at ? "Active until " + fmtDate(cur.expires_at) + ". Extend any time; time is added to your current plan." : "Start with Join The DO for ₹49 once, or pick a timed plan. Members get early drops and can bid on Unique DOs."}${m?.pending_payments ? ` <b>${m.pending_payments} payment awaiting review.</b>` : ""}</p>
        ${lifetime ? "" : `<div class="plans">${planCards(co.plans, pick)}</div><div id="mPay"></div>`}
      </div></div>`;
        $$("[data-plan]", body).forEach(b => b.addEventListener("click", () => { pick = b.dataset.plan; draw(); $("#mPay")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }));
        const box = $("#mPay"); if (!box || !pick) return;
        const plan = co.plans[pick];
        if (!co.payment_link || !canAcceptLivePayment) { box.innerHTML = `<p class="co-notice warn" style="margin-top:18px">Preview only: real Razorpay payments are disabled here. The payment flow can be reviewed on this preview, but do not send money.</p>`; return; }
        const memberId = m?.customer?.member_id || user.memberId || "DO";
        const link = co.payment_link;
        box.innerHTML = `<div class="m-pay">
          <div class="pay-qr-card">${isPhone() ? `<a class="btn solid block" href="${esc(link)}">Open Razorpay · pay ${S.inr(plan.price)} ↗</a>` : `<p class="note center">Scan to pay ${S.inr(plan.price)} for ${esc(plan.label)}</p>`}<div class="qr">${window.DOQR ? window.DOQR.svg(link, 200) : ""}</div><p class="note center">Pay exactly ${S.inr(plan.price)} and add your DO member ID / plan name in the payment note where possible.</p>${co.demo ? `<p class="note center">Preview: test UPI ID. Don't pay it.</p>` : staticQR(plan.price)}</div>
          <form class="form" id="mPayForm" novalidate><p class="note">After paying, enter the 12-digit UTR / UPI reference from your payment app. The DO team approves it and your membership turns on.</p>
            <div class="field"><label for="mUtr">12-digit UTR</label><input id="mUtr" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="e.g. 412345678901"><span class="err hint" id="mHint">Shown in your UPI transaction details.</span></div>
            ${termsCheck("mTerms", " for my DO membership")}
            <button class="btn solid block" id="mBtn" disabled>Submit payment · ${esc(plan.label)}</button></form></div>`;
        const inp = $("#mUtr"), btn = $("#mBtn"), hint = $("#mHint"), terms = $("#mTerms");
        const ready = () => { btn.disabled = inp.value.length !== 12 || !terms.checked; };
        terms.addEventListener("change", ready);
        inp.addEventListener("input", () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 12); ready(); hint.textContent = inp.value.length === 12 ? (terms.checked ? "Format looks right." : "Format looks right. Now accept the terms.") : "Shown in your UPI transaction details."; });
        $("#mPayForm").addEventListener("submit", async e => { e.preventDefault(); btn.disabled = true; btn.textContent = "Submitting…";
          try { const d = await S.payMembership(pick, inp.value); toast(d.message || "Payment submitted"); accountBody("membership"); }
          catch (err) { btn.disabled = false; btn.textContent = "Submit payment · " + plan.label; hint.textContent = err.message; inp.closest(".field").classList.add("invalid"); } });
      };
      draw();
      return;
    }
    if (tab === "details") {
      const a = S.savedAddress() || {};
      body.innerHTML = `<div class="acct-grid"><div class="panel-box">
        <h3 class="h3">Profile</h3>
        <dl class="dl"><dt>DO ID</dt><dd>${esc(user.memberId || "—")}</dd><dt>Name</dt><dd>${esc(user.name)}</dd><dt>Email</dt><dd>${esc(user.email || "—")}</dd><dt>Sign-in</dt><dd>Google</dd><dt>Login count</dt><dd>${Number(user.loginCount || 0)}</dd><dt>Site visits</dt><dd>${Number(user.visitCount || 0)}</dd></dl>
        <p class="note" style="margin-top:10px">Visit count records one visit per signed-in browser tab session. DO does not use this counter to track anonymous browsing.</p>
        <h3 class="h3" style="margin-top:24px">Saved address</h3>
        <form class="form" id="addrForm" style="margin-top:10px">
          <div class="two"><div class="field"><label for="an">Name</label><input id="an" name="name" value="${esc(a.name || user.name)}"></div><div class="field"><label for="ap">Mobile</label><input id="ap" name="phone" inputmode="numeric" maxlength="10" value="${esc(a.phone || "")}"></div></div>
          <div class="field"><label for="az">PIN code</label><input id="az" name="pin" inputmode="numeric" maxlength="6" value="${esc(a.pin || "")}"></div>
          <div class="field"><label for="aa">Address</label><textarea id="aa" name="address">${esc(a.address || "")}</textarea></div>
          <div class="ed-actions"><button class="btn solid" type="submit">Save address</button>${a.name ? `<button class="btn ghost" type="button" id="clearAddr">Forget address</button>` : ""}</div>
        </form></div>
        <div class="panel-box"><h3 class="h3">Style</h3><p class="note" style="margin:6px 0 14px">Saved on this device.</p>
          <div class="sw-grid">${THEMES.map(t => swatchBtn(t, S.theme())).join("")}</div>
          <div class="ly-grid" style="margin-top:14px">${LAYOUTS.map(l => `<button class="ly-btn" data-layout-set="${l.id}" aria-pressed="${l.id === S.layout()}">${wireframe(l.wf)}<b>${l.name}</b></button>`).join("")}</div>
          <button class="btn ghost danger block" data-signout style="margin-top:24px">Sign out of DO</button></div></div>`;
      $("#addrForm").addEventListener("submit", e => { e.preventDefault(); S.saveAddress(Object.fromEntries(new FormData(e.target))); toast("Address saved"); render(true); });
      $("#clearAddr")?.addEventListener("click", () => { localStorage.removeItem("do-pb-address"); toast("Address removed"); render(true); });
    }
  }

  function careers() {
    return `<section class="section" style="padding-top:48px"><div class="wrap" style="max-width:820px">
      <p class="eyebrow">Build what comes next</p><h1 class="display">Careers <span class="accent">at DO.</span></h1>
      <p class="lede" style="max-width:650px">We welcome thoughtful people interested in creativity, fashion, technology, content and building useful digital experiences. Tell us what you can contribute.</p>
      <div class="panel-box" style="margin-top:28px">
        <form class="form" id="careerForm" novalidate>
          <div class="two"><div class="field"><label for="careerName">Full name</label><input id="careerName" name="name" maxlength="100" autocomplete="name" required></div>
          <div class="field"><label for="careerEmail">Email address</label><input id="careerEmail" name="email" type="email" maxlength="160" autocomplete="email" required></div></div>
          <div class="field"><label for="careerInterest">Area of interest</label><select id="careerInterest" name="interest" required><option value="">Choose an area</option><option>Design & fashion</option><option>Technology & web</option><option>Content & social media</option><option>Operations & customer experience</option><option>Business collaboration</option><option>Other</option></select></div>
          <div class="field"><label for="careerPortfolio">Portfolio or professional profile (optional)</label><input id="careerPortfolio" name="portfolio" type="url" maxlength="500" placeholder="https://"></div>
          <div class="field"><label for="careerMessage">Tell us about your skills and interest</label><textarea id="careerMessage" name="message" rows="5" maxlength="2500" required placeholder="What would you like to contribute to DO?"></textarea></div>
          <div class="field"><label style="display:flex;gap:10px;align-items:flex-start"><input id="careerAge" name="age_confirmed" type="checkbox" required style="width:auto;margin-top:4px"><span>I confirm that I am 18 years of age or older.</span></label></div>
          <div aria-hidden="true" style="position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden"><label for="careerWebsite">Leave this field empty</label><input id="careerWebsite" name="website" tabindex="-1" autocomplete="off"></div>
          <p class="note">Only submit information you are comfortable sharing. Do not include identity documents, financial details or sensitive personal information. Applications are emailed to the DO team.</p>
          <p id="careerStatus" class="note" role="status" aria-live="polite"></p>
          <button class="btn solid block" id="careerSubmit" type="submit">Send application</button>
        </form>
      </div>
      <p class="note" style="margin-top:20px">Questions? <a class="accent" href="mailto:desiofficials@gmail.com?subject=DO%20Careers%20enquiry">Contact the DO team</a>.</p>
    </div></section>`;
  }

  function bindCareers() {
    const form = $("#careerForm");
    if (!form) return;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = $("#careerSubmit"), status = $("#careerStatus");
      const data = Object.fromEntries(new FormData(form));
      data.age_confirmed = $("#careerAge").checked;
      button.disabled = true;
      status.textContent = "Sending your application…";
      try {
        const response = await fetch("/api/careers/apply", {
          method: "POST", credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Application could not be sent.");
        form.reset();
        status.textContent = result.message || "Application sent.";
      } catch (error) {
        status.textContent = error.message || "Please email desiofficials@gmail.com.";
      } finally {
        button.disabled = false;
      }
    });
  }

  function themes() {
    const cur = S.theme(), lay = S.layout();
    return `<section class="section" style="padding-top:48px"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Make it yours</p><h2 class="display">Colour themes</h2></div><p>${THEMES.length} moods built from your campaign art, Indian festivals and street culture. Tap one to try it on the whole store.</p></div>
      <div class="theme-grid">${THEMES.map(t => { const light = lum(t.sw[0]) > .5; const accentTxt = lum(t.sw[2]) > .5 ? "#111" : "#fff"; return `<article class="theme-card">
        <div class="tc-top" style="background:${t.sw[0]};color:${t.sw[1]}">
          <div style="display:flex;justify-content:space-between;align-items:center"><span class="tc-pill" style="background:${t.sw[2]};color:${accentTxt}">${t.tag}</span><span style="font-family:var(--font-display);font-size:28px;font-weight:700">D<span style="color:${t.sw[2]}">O</span></span></div>
          <div><h3>${t.name}</h3><p class="tc-mood" style="margin-top:10px">${t.mood}</p></div>
          <div style="display:flex;gap:8px"><span class="tc-btn" style="background:${t.sw[2]};color:${accentTxt}">Shop now</span><span class="tc-btn" style="border:1px solid ${light ? "rgba(0,0,0,.25)" : "rgba(255,255,255,.3)"}">Join DO</span></div>
        </div>
        <div class="swatches">${t.sw.map((hex, i) => `<div style="background:${hex};color:${lum(hex) > .5 ? "#111" : "#f2f2f2"}">${t.names[i]}<br>${hex}</div>`).join("")}</div>
        <div class="tc-foot"><span>Clash Display + Satoshi</span><button class="btn small ${t.id === cur ? "solid" : ""}" data-theme-set="${t.id}">${t.id === cur ? "Active" : "Apply theme"}</button></div>
      </article>`; }).join("")}</div>
    </div></section>
    <section class="section"><div class="wrap">
      <div class="section-head"><div><p class="eyebrow">Storefront experiences</p><h2 class="display">Store layouts</h2></div><p>Layouts change how people browse. Mix any layout with any colour theme.</p></div>
      <div class="ly-grid big">${LAYOUTS.map(l => `<button class="ly-btn" data-layout-set="${l.id}" aria-pressed="${l.id === lay}">${wireframe(l.wf)}<b>${l.name}</b><span>${l.desc}</span><em>${l.id === lay ? "Active" : "Try it"}</em></button>`).join("")}</div>
    </div></section>`;
  }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114) / 255; }

  /* ---------- Seller shop page with DO × collab theme ---------- */
  const COLLAB = { frequency: { bg: "#07090a", ink: "#f2f6ea" }, studio: { bg: "#f4f2ee", ink: "#111111" }, heritage: { bg: "#2a0f12", ink: "#fbecd6" }, chrome: { bg: "#0d1020", ink: "#e8ecff" }, desert: { bg: "#261b13", ink: "#fff0d8" }, editorial: { bg: "#f7f4ed", ink: "#24201d" }, arcade: { bg: "#160d25", ink: "#f6edff" }, botanical: { bg: "#10251c", ink: "#e6f4e8" } };
  function sellerShop(slug) {
    return `<div class="wrap"><div id="shopView" data-slug="${esc(slug)}"><div class="skeleton" style="height:280px;border-radius:var(--radius);margin-top:24px"></div></div></div>`;
  }
  async function bindSellerShop(slug) {
    const v = $("#shopView"); if (!v) return;
    const info = await S.shopInfo(slug);
    if (!v.isConnected) return;
    const items = catalog.filter(p => p.sellerSlug === slug);
    if (!info) { v.innerHTML = `<div class="empty" style="margin:60px 0"><b>This shop isn't open right now</b>It may be renewing its DO Seller plan. <br><a class="btn solid" href="#/shop" style="margin-top:16px">Shop all of DO</a></div>`; return; }
    const c = info.collab || {}; const t = COLLAB[c.template] || COLLAB.frequency;
    const accent = /^#[0-9a-f]{6}$/i.test(c.accent || "") ? c.accent : "#c6ff1a";
    v.innerHTML = `<section class="collab collab-${esc(c.template || "frequency")}" style="--c-bg:${t.bg};--c-ink:${t.ink};--c-acc:${accent}">
        <div class="collab-lock"><span class="collab-do" role="img" aria-label="DO"></span><span class="collab-x">×</span><b>${esc(info.name)}</b></div>
        <h1 class="collab-h">${esc(c.headline || info.name)}</h1>
        ${c.tagline ? `<p class="collab-t">${esc(c.tagline)}</p>` : ""}
        <p class="collab-meta">${esc(info.city)}${info.category ? " · " + esc(info.category) : ""} · DO seller since ${fmtDate(info.since)}</p>
        <small class="collab-legal">Independent brand · Shop on DO</small>
      </section>
      ${info.about ? `<p class="note" style="max-width:720px;margin:24px 0 0;font-size:16px">${esc(info.about)}</p>` : ""}
      <div class="sec-head" style="margin-top:28px"><h2 class="h2">${items.length} piece${items.length === 1 ? "" : "s"} from ${esc(info.name)}</h2></div>
      ${items.length ? grid(items) : `<div class="empty"><b>New pieces coming soon</b>Check back for this shop's next drop.</div>`}`;
    observeReveal();
  }

  /* ---------- DO Maps: opt-in public clothing-store discovery ---------- */
  function mapsPage() {
    return `<section class="do-maps-page"><div class="wrap">
      <div class="do-maps-heading"><div><p class="eyebrow">DO DISCOVERY MAPS</p><h1 class="display">Find your next store.</h1><p class="do-maps-lede">Explore clothing stores that are live on DO. Only approved shops with an active seller plan and a public shop pin appear here.</p></div><span class="do-map-orbit" aria-hidden="true">DO<br>MAPS</span></div>
      <div class="do-map-toolbar"><button class="btn solid" type="button" id="doMapLocate">◎ Use my location</button><label class="do-map-city"><span class="sr-only">Search city</span><input id="doMapCity" type="search" maxlength="60" placeholder="Search a city, e.g. Jaipur"><button class="btn ghost" type="button" id="doMapCitySearch">Search city</button></label><label class="do-map-radius"><span>Nearby radius</span><select id="doMapRadius"><option value="10">10 km</option><option value="25">25 km</option><option value="50" selected>50 km</option><option value="100">100 km</option><option value="all">All mapped stores</option></select></label><span class="do-map-status" id="doMapStatus" role="status" aria-live="polite">Loading DO clothing stores…</span><small class="do-map-radius-note">Radius filtering starts after you choose your location.</small></div>
      <div class="do-map-layout"><div class="do-map-canvas" id="doMap" role="application" aria-label="Map of public DO clothing stores"></div><aside class="do-map-results"><div class="do-map-results-head"><div><p class="eyebrow">THE DO NETWORK</p><h2>Clothing stores</h2></div><b id="doMapCount">—</b></div><div id="doMapStoreList" class="do-map-store-list"><div class="empty">Loading stores…</div></div></aside></div>
      <p class="do-map-privacy">Store pins are published by sellers for their public shop location. DO Maps never displays private pickup or home addresses, customer locations, or delivery-partner tracking. Your location is requested only when you press “Use my location” and is used in this session to calculate nearby stores.</p>
    </div></section>`;
  }
  function bindMaps() {
    const canvas = $("#doMap"), list = $("#doMapStoreList"), status = $("#doMapStatus"), count = $("#doMapCount");
    const locate = $("#doMapLocate"), cityInput = $("#doMapCity"), citySearch = $("#doMapCitySearch"), radius = $("#doMapRadius");
    if (!canvas || !list || !status || !count) return;

    const setStatus = message => { status.textContent = message; };
    if (!window.L) {
      setStatus("The map library could not load. Refresh the page to try again.");
      list.innerHTML = '<div class="empty"><b>Map unavailable</b><p>The map service did not load. Check your connection and refresh this page.</p></div>';
      return;
    }

    let map;
    try {
      map = L.map(canvas, { scrollWheelZoom: false, zoomControl: true, preferCanvas: true }).setView([22.9734, 78.6569], 5);
    } catch (error) {
      setStatus("The map could not start. Please refresh and try again.");
      list.innerHTML = '<div class="empty">Map unavailable right now. Please refresh to try again.</div>';
      return;
    }

    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    }).addTo(map);
    let tileErrors = 0;
    tiles.on("tileerror", () => {
      tileErrors++;
      if (tileErrors >= 3) setStatus("Map imagery is temporarily unavailable. Store results may still be explored below.");
    });

    const layer = L.featureGroup().addTo(map);
    const mapAccent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#c6ff1a";
    let stores = [], userPoint = null, userMarker = null, storeMarkers = new Map();
    let selectedRadius = radius?.value || "50", areaQuery = "", loading = false, loaded = false;
    let activeController = null, resizeObserver = null, invalidateTimer = null, disposed = false;
    const onOrientationChange = () => { if (!disposed) map.invalidateSize(); };
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      activeController?.abort();
      if (resizeObserver) resizeObserver.disconnect();
      if (invalidateTimer) clearTimeout(invalidateTimer);
      window.removeEventListener("orientationchange", onOrientationChange);
      map.remove();
    };
    window.addEventListener("hashchange", cleanup, { once: true });
    window.addEventListener("pagehide", cleanup, { once: true });

    const distanceKm = (a, b) => {
      const rad = n => n * Math.PI / 180;
      const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
      const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
    };
    const visibleStores = () => stores
      .map(s => ({ ...s, distance: userPoint ? distanceKm(userPoint, s) : null }))
      .filter(s => userPoint
        ? (selectedRadius === "all" || s.distance <= Number(selectedRadius))
        : (areaQuery && String(s.city || "").toLocaleLowerCase().includes(areaQuery)))
      .sort((a, b) => userPoint ? a.distance - b.distance : a.name.localeCompare(b.name));

    const draw = () => {
      const visible = visibleStores();
      layer.clearLayers();
      storeMarkers.clear();
      count.textContent = String(visible.length);

      visible.forEach(s => {
        const marker = L.circleMarker([s.latitude, s.longitude], {
          radius: 9, color: mapAccent, weight: 2, fillColor: mapAccent, fillOpacity: .9
        });
        marker.bindPopup('<div class="do-map-popup"><b>' + esc(s.name) + '</b><span>' + esc(s.city || "India") +
          '</span><small>' + s.product_count + ' live clothing products</small><a href="/s/' +
          encodeURIComponent(s.slug) + '">Visit store ↗</a></div>');
        marker.addTo(layer);
        storeMarkers.set(s.slug, marker);
      });

      if (visible.length) {
        list.innerHTML = visible.map(s =>
          '<article class="do-map-store" data-map-store="' + esc(s.slug) + '" tabindex="0" role="button" aria-label="Show ' +
          esc(s.name) + ' on the map"><div class="do-map-store-top"><span class="do-map-pin" aria-hidden="true">✳</span><span><b>' +
          esc(s.name) + '</b><small>' + esc(s.city || "India") + ' · ' + s.product_count + ' live clothing ' +
          (s.product_count === 1 ? "product" : "products") + '</small></span>' +
          (s.distance !== null ? '<em>' + s.distance.toFixed(1) + ' km</em>' : '') +
          '</div><a href="/s/' + encodeURIComponent(s.slug) + '">Explore store <span aria-hidden="true">↗</span></a></article>'
        ).join("");
        if (!userPoint) {
          if (visible.length === 1) map.setView([visible[0].latitude, visible[0].longitude], 13);
          else map.fitBounds(layer.getBounds().pad(.18), { maxZoom: 12 });
        } else {
          map.setView([userPoint.latitude, userPoint.longitude], Math.min(map.getZoom(), 11));
        }
      } else {
        list.innerHTML = '<div class="empty"><b>' +
          (userPoint ? 'No clothing stores in this radius yet' : areaQuery ? 'No mapped clothing stores found in this city' : 'Choose your area to begin') +
          '</b><p>' + (userPoint ? 'Try a wider radius or choose all mapped stores.' :
            areaQuery ? 'Check the spelling or search another city.' :
            'Use your location or search a city to see nearby DO clothing stores.') +
          ' Only public DO clothing-store pins are shown.</p></div>';
      }

      if (userPoint) {
        setStatus(visible.length + ' clothing store' + (visible.length === 1 ? '' : 's') +
          ' within ' + (selectedRadius === 'all' ? 'all distances' : selectedRadius + ' km') + '.');
      } else if (areaQuery) {
        setStatus(visible.length + ' clothing store' + (visible.length === 1 ? '' : 's') + ' listed in ' + areaQuery + '.');
      } else if (loaded && !stores.length) {
        setStatus("No public clothing-store pins yet.");
      } else if (!loading) {
        setStatus("Choose your location or search a city to see nearby clothing stores.");
      }
    };

    const loadStores = async () => {
      if (loading || disposed) return;
      loading = true;
      setStatus("Loading DO clothing stores…");
      if (!stores.length) list.innerHTML = '<div class="empty">Loading public DO stores…</div>';
      try {
        const controller = new AbortController();
        activeController = controller;
        const timeout = setTimeout(() => controller.abort(), 60000);
        const allRows = [];
        let offset = 0, hasMore = true;
        try {
          while (hasMore) {
            const response = await fetch("/api/maps/stores?offset=" + offset, {
              credentials: "same-origin", cache: "no-store",
              headers: { accept: "application/json" }, signal: controller.signal
            });
            if (!response.ok) throw new Error(response.status === 503
              ? "DO Maps is temporarily unavailable. Please try again."
              : "Could not load DO stores (server response " + response.status + ").");
            const data = await response.json();
            if (disposed) return;
            if (!data || !Array.isArray(data.stores) || typeof data.has_more !== "boolean") {
              throw new Error("DO Maps returned an unexpected response. Please try again.");
            }
            allRows.push(...data.stores);
            setStatus("Loading DO clothing stores… " + allRows.length + " found.");
            hasMore = data.has_more;
            if (hasMore) {
              const next = Number(data.next_offset);
              if (!Number.isSafeInteger(next) || next <= offset || !data.stores.length) {
                throw new Error("DO Maps could not continue loading the store directory. Please try again.");
              }
              offset = next;
            }
          }
        } finally {
          clearTimeout(timeout);
        }
        if (disposed) return;
        const seen = new Set();
        stores = allRows.filter(s => {
          const lat = Number(s?.latitude), lon = Number(s?.longitude);
          const slug = String(s?.slug || "").trim(), name = String(s?.name || "").trim();
          if (!slug || !name || seen.has(slug) || !Number.isFinite(lat) || !Number.isFinite(lon) ||
              lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
          seen.add(slug);
          return true;
        }).map(s => ({
          name: String(s.name).slice(0, 100),
          slug: String(s.slug),
          city: String(s.city || "").slice(0, 80),
          latitude: Number(s.latitude),
          longitude: Number(s.longitude),
          product_count: Number.isFinite(Number(s.product_count)) ? Math.max(0, Math.floor(Number(s.product_count))) : 0
        }));
        loaded = true;
        draw();
      } catch (error) {
        if (disposed) return;
        const message = error?.name === "AbortError"
          ? "Loading DO stores took too long. Check your connection and try again."
          : (error?.message || "Could not load DO stores. Please try again.");
        setStatus(message);
        count.textContent = "—";
        list.innerHTML = '<div class="empty"><b>Stores could not be loaded</b><p>' + esc(message) +
          '</p><button class="btn ghost" type="button" id="doMapRetry">Try again</button></div>';
        $("#doMapRetry")?.addEventListener("click", loadStores, { once: true });
      } finally {
        loading = false;
        activeController = null;
      }
    };

    list.addEventListener("click", e => {
      if (e.target.closest("a")) return;
      const card = e.target.closest("[data-map-store]");
      if (!card) return;
      const marker = storeMarkers.get(card.dataset.mapStore);
      if (marker) { map.setView(marker.getLatLng(), 14); marker.openPopup(); }
    });
    list.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest("[data-map-store]");
      if (!card || e.target.closest("a")) return;
      e.preventDefault();
      const marker = storeMarkers.get(card.dataset.mapStore);
      if (marker) { map.setView(marker.getLatLng(), 14); marker.openPopup(); }
    });

    citySearch?.addEventListener("click", () => {
      areaQuery = String(cityInput?.value || "").trim().toLocaleLowerCase();
      userPoint = null;
      if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
      draw();
    });
    cityInput?.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); citySearch?.click(); }
    });
    radius?.addEventListener("change", e => {
      selectedRadius = e.target.value;
      if (userPoint) draw();
    });
    locate?.addEventListener("click", () => {
      if (!navigator.geolocation) {
        setStatus("Location is not supported by this browser. Search a city instead.");
        return;
      }
      setStatus("Waiting for your location permission…");
      locate.disabled = true;
      navigator.geolocation.getCurrentPosition(position => {
        userPoint = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        areaQuery = "";
        if (cityInput) cityInput.value = "";
        if (userMarker) map.removeLayer(userMarker);
        userMarker = L.circleMarker([userPoint.latitude, userPoint.longitude], {
          radius: 7, color: "#fff", weight: 2, fillColor: "#2787ff", fillOpacity: 1
        }).addTo(map).bindPopup("Your location (visible only on this device)");
        map.setView([userPoint.latitude, userPoint.longitude], 11);
        draw();
        locate.disabled = false;
      }, error => {
        setStatus(error.code === 1
          ? "Location permission denied. You can still search a city or browse public DO pins."
          : "Could not get your location. Try again or search a city.");
        locate.disabled = false;
      }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    });

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => { if (!disposed) map.invalidateSize({ pan: false }); });
      resizeObserver.observe(canvas);
    }
    window.addEventListener("orientationchange", onOrientationChange, { passive: true });
    invalidateTimer = setTimeout(() => { if (!disposed) map.invalidateSize(); }, 150);
    loadStores();
  }
  /* ---------- Router ---------- */
  function setActiveNav(path) { $$("#nav a").forEach(a => { const on = a.getAttribute("href")?.split("?")[0] === "#" + path; on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); }); }
  function render(keepScroll) {
    let h = location.hash.slice(1) || "/";
    if (!location.hash) {
      const route = location.pathname.split("/").filter(Boolean);
      if (route[0] === "products" && route[1]) {
        const key = decodeURIComponent(route[1]);
        const product = catalog.find(p => p.id === key || p.slug === key || slug(p.name) === key);
        h = "/p/" + encodeURIComponent(product?.id || key);
      } else if (route[0] === "s" && route[1]) {
        h = "/shop/" + encodeURIComponent(route[1]);
      } else if (route[0] === "category" && route[1]) {
        h = "/shop?c=" + encodeURIComponent(route[1]);
      }
    }
    const [path, qs] = h.split("?"); const params = new URLSearchParams(qs || ""); const parts = path.split("/").filter(Boolean);
    let html, bind = () => { }, title = "DO — Desi Officials";
    if (!parts.length) { html = home(); }
    else if (parts[0] === "shop" && parts[1]) { const slug = decodeURIComponent(parts[1]); html = sellerShop(slug); bind = () => bindSellerShop(slug); title = "Shop on DO · DO"; }
    else if (parts[0] === "shop") { html = shop(params); bind = () => bindShop(params); title = "Shop · DO"; }
    else if (parts[0] === "p") { const id = decodeURIComponent(parts[1] || ""); html = pdp(id); bind = () => bindPdp(id); title = (byId(id)?.name || "Product") + " · DO"; }
    else if (parts[0] === "checkout") { html = checkout(); bind = bindCheckout; title = "Checkout · DO"; }
    else if (parts[0] === "order") { const oid = decodeURIComponent(parts[1] || ""); html = order(oid); bind = () => bindOrder(oid); title = "Pay by UPI · DO"; }
    else if (parts[0] === "lookbook") { html = lookbook(); title = "Lookbook · DO"; }
    else if (parts[0] === "careers") { html = careers(); bind = bindCareers; title = "Careers · DO"; }
    else if (parts[0] === "maps") { html = mapsPage(); bind = bindMaps; title = "DO Maps · Nearby clothing stores"; }
    else if (parts[0] === "themes") { html = themes(); title = "Style & themes · DO"; }
    else if (parts[0] === "account") { const tab = parts[1] || ""; html = accountShell(tab); bind = () => { if (user) accountBody(tab); else pendingAfterSignIn = location.hash; }; title = "My account · DO"; }
    else html = `<div class="wrap"><div class="empty" style="margin:80px 0"><b>Page not found</b><a class="accent" href="#/">Go home</a></div></div>`;
    const focused = document.activeElement?.id; const caret = document.activeElement?.selectionStart;
    const y = scrollY;
    app.innerHTML = html;
    const seoProduct = parts[0] === "p" ? byId(decodeURIComponent(parts[1] || "")) : null;
    const seoTitle = seoProduct ? seoProduct.name + " | DESI OFFICIALS" : title;
    const seoDescription = seoProduct ? String(seoProduct.description || seoProduct.name).slice(0, 155) : "Discover independent Indian fashion, exclusive streetwear and creative collections from DESI OFFICIALS.";
    let seoPath = "/";
    if (seoProduct) seoPath = productPath(seoProduct);
    else if (parts[0] === "shop" && parts[1]) seoPath = "/s/" + encodeURIComponent(parts[1]);
    else if (parts[0] === "shop" && params.has("c")) seoPath = "/category/" + encodeURIComponent(params.get("c"));
    const canonical = "https://desiofficials.com" + seoPath;
    document.title = seoTitle;
    const setMeta = (selector, attr, value) => { const el = $(selector); if (el) el.setAttribute(attr, value); };
    setMeta('meta[name="description"]', "content", seoDescription);
    setMeta('meta[property="og:title"]', "content", seoTitle);
    setMeta('meta[property="og:description"]', "content", seoDescription);
    setMeta('meta[property="og:url"]', "content", canonical);
    setMeta('meta[property="og:type"]', "content", seoProduct ? "product" : "website");
    setMeta('meta[name="twitter:title"]', "content", seoTitle);
    setMeta('meta[name="twitter:description"]', "content", seoDescription);
    if (seoProduct?.image) { const seoImage = new URL(seoProduct.image, location.origin).href; setMeta('meta[property="og:image"]', "content", seoImage); setMeta('meta[name="twitter:image"]', "content", seoImage); }
    const canonicalTag = $('link[rel="canonical"]'); if (canonicalTag) canonicalTag.href = canonical;
    if (seoProduct) {
      let ld = $("#do-page-jsonld");
      if (!ld) { ld = document.createElement("script"); ld.id = "do-page-jsonld"; ld.type = "application/ld+json"; document.head.appendChild(ld); }
      const schema = { "@context": "https://schema.org", "@type": "Product", name: seoProduct.name, description: seoDescription, image: [new URL(seoProduct.image, location.origin).href], sku: seoProduct.id, category: seoProduct.category, brand: { "@type": "Brand", name: "DESI OFFICIALS" } };
      if (!isAuction(seoProduct)) schema.offers = { "@type": "Offer", priceCurrency: "INR", price: String(S.priceInfo(seoProduct).amount), availability: S.totalStock(seoProduct) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: canonical };
      ld.textContent = JSON.stringify(schema);
    } else { $("#do-page-jsonld")?.remove(); }
    setActiveNav(path); bind(); observeReveal();
    if (keepScroll) { window.scrollTo(0, y); if (focused === "q") { const el = $("#q"); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch { } } } }
    else window.scrollTo(0, 0);
  }

  /* ---------- DAI floating DO help assistant ---------- */
  function getLocalDOIGreeting() {
    let hour = 0;
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone, hour: "2-digit", hourCycle: "h23"
      }).formatToParts(new Date());
      hour = Number(parts.find(part => part.type === "hour")?.value) || 0;
    } catch { hour = new Date().getUTCHours(); }
    if (hour >= 5 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 17) return "Good afternoon";
    if (hour >= 17 && hour < 21) return "Good evening";
    return "Hello";
  }
  function initDaiWidget() {
    if ($("#dai-widget")) return;
    const host = document.createElement("div");
    host.id = "dai-widget";
    host.innerHTML = `
      <button class="dai-launch" id="daiLaunch" type="button" aria-label="Open DOI assistant" aria-expanded="false">
        <span class="dai-launch-mark" aria-hidden="true">DO</span>
      </button>
      <section class="dai-panel" id="daiPanel" aria-label="DOI customer support" hidden>
        <header class="dai-head">
          <div class="dai-avatar">DO</div>
          <div class="dai-head-copy"><b>DOI <span>· DO Assistant</span></b><small><i></i> Here to help</small></div>
          <button class="dai-close" id="daiClose" type="button" aria-label="Close DOI">×</button>
        </header>
        <div class="dai-log" id="daiLog" role="log" aria-live="polite">
          <div class="dai-message bot">Welcome to DO — DESI OFFICIALS. I’m DOI, your website assistant. What can I help you explore?</div>
        </div>
        <div class="dai-quick" id="daiQuick">
          <button type="button" data-dai-prompt="How can I track my order?">Track order</button>
          <button type="button" data-dai-prompt="How do UPI payments work?">UPI payment</button>
          <button type="button" data-dai-prompt="How can I become a seller on DO?">Sell on DO</button>
          <button type="button" data-dai-prompt="How do I find products and check sizes?">Find products</button><button type="button" data-dai-prompt="What is Unique DO?">Unique DO</button><button type="button" data-dai-prompt="How do I contact DO support?">Contact DO</button>
        </div>
        <form class="dai-compose" id="daiForm">
          <input id="daiInput" type="text" maxlength="1200" autocomplete="off" placeholder="Type your question…" aria-label="Your message" required>
          <button id="daiSend" type="submit" aria-label="Send message">➤</button>
        </form>
        <div class="dai-foot"><span>Never share OTP, password or UPI PIN.</span><a href="/support.html">Contact support</a></div>
      </section>`;
    document.body.appendChild(host);
    const launch=$("#daiLaunch"), panel=$("#daiPanel"), log=$("#daiLog"), input=$("#daiInput"), form=$("#daiForm"), send=$("#daiSend");
    const history=[];
    let busy=false;
    const welcome=log.querySelector(".dai-message.bot");
    const refreshWelcome=()=>{
      if(!welcome||history.length)return;
      const greeting=getLocalDOIGreeting();
      const nightNote=greeting==="Hello"?" I hope you're having a peaceful night.":"";
      welcome.textContent=greeting+"! Welcome to DO — DESI OFFICIALS. Hi, I’m DOI, your DO website assistant. I can help you explore products, understand the website, check membership and seller information, and find the right support."+nightNote+" What can I help you with today?";
    };
    refreshWelcome();
    const open=()=>{refreshWelcome();panel.hidden=false;launch.setAttribute("aria-expanded","true");launch.classList.add("is-open");input.focus();};
    const close=()=>{panel.hidden=true;launch.setAttribute("aria-expanded","false");launch.classList.remove("is-open");};
    const addBubble=(message,role)=>{const node=document.createElement("div");node.className="dai-message "+(role==="user"?"user":"bot");node.textContent=message;log.appendChild(node);log.scrollTop=log.scrollHeight;return node;};
    async function ask(question) {
      const clean=String(question||"").trim(); if(!clean||busy)return;
      history.push({role:"user",content:clean}); addBubble(clean,"user"); input.value=""; busy=true; send.disabled=true;
      const typing=addBubble("DOI is thinking…","assistant"); typing.classList.add("typing");
      try {
        const response=await fetch("/api/support/chat",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({messages:history.slice(-10),page:location.pathname+(location.hash||"/"),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"})});
        const data=await response.json();
        if(!response.ok) throw new Error(data.error||"DOI is temporarily unavailable.");
        const reply=String(data.reply||"I couldn’t prepare an answer. Please contact DO support.");
        history.push({role:"assistant",content:reply}); typing.remove(); addBubble(reply,"assistant");
      } catch(error) {
        typing.remove(); addBubble((error?.message||"Connection issue.")+" You can still contact the DO team using the support link below.","assistant");
      } finally {busy=false;send.disabled=false;input.focus();}
    }
    launch.addEventListener("click",()=>panel.hidden?open():close());
    $("#daiClose").addEventListener("click",close);
    form.addEventListener("submit",e=>{e.preventDefault();ask(input.value);});
    $("#daiQuick").addEventListener("click",e=>{const b=e.target.closest("[data-dai-prompt]");if(b)ask(b.dataset.daiPrompt);});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden)close();});
  }

  window.addEventListener("hashchange", () => { closePanels(); closeModal(); render(false); });
  setInterval(() => $$("[data-countdown]").forEach(el => el.textContent = timeLeft(el.dataset.countdown)), 30000);

  /* Entry screen with the DO logo: once per visit, auto-enters when the store is ready. */
  const splashStart = Date.now();
  function closeSplash(now) {
    const sp = $("#splash"); if (!sp || sp.hidden || sp.classList.contains("out")) return;
    const wait = 0;
    setTimeout(() => { sp.classList.add("out"); try { sessionStorage.setItem("do-entered", "1"); } catch { } setTimeout(() => { sp.hidden = true; }, 600); }, wait);
  }
  $("#splashEnter")?.addEventListener("click", () => closeSplash(true));
  $("#splash")?.addEventListener("click", e => { if (e.target.id === "splash") closeSplash(true); });
  (async function boot() {
    updateCount(); renderAuthUI();
    app.innerHTML = `<div class="wrap" style="padding:48px var(--pad)">${skeletonGrid(4)}</div>`;
    const mode = await S.init();
    try { [catalog, user] = await Promise.all([S.products(), S.me()]); } catch (e) { catalog = catalog || []; toast("Couldn't load products"); }
    if (mode === "live" && user) {
      await S.recordVisit();
      try { user = await S.me(); } catch { /* retain the signed-in profile */ }
    }
    if (mode === "demo") { const b = $("#modeBanner"); b.hidden = false; b.innerHTML = "<b>Preview mode</b> · products, sign-in and orders are saved on this device. On the live Worker this store uses your real D1 catalogue and Google sign-in."; }
    renderAuthUI(); updateCount(); updateSaved(); render(false);
    initDaiWidget();
    closeSplash(false);
  })();
})();
