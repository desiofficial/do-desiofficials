/* DO — Perplexity Build: shared data layer.
   LIVE mode: talks to the existing Worker API (/api/products, /api/order, /api/admin/products).
   DEMO mode: when the API isn't reachable (static preview), uses a local catalogue in localStorage
   so the storefront and admin studio are fully clickable without touching production data. */
(function () {
  "use strict";

  const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];

  // Bound startup requests so a slow API cannot leave the storefront loading forever.
  function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
  }
  const KEY = { catalog: "do-pb-catalog-v3", user: "do-pb-user", layout: "do-pb-layout", viewed: "do-pb-viewed", cart: "do-pb-cart-v1", theme: "do-pb-theme", address: "do-pb-address", orders: "do-pb-orders", saved: "do-pb-saved" };
  const FAR_FUTURE_YEARS = 10;
  const THEME_IDS = new Set(["frequency","studio","jaipur","chrome","diwali","monsoon","holi","concrete","nightmarket","rose","ocean","forest","lavender","ember","arctic","cobalt","cocoa","sand","cyber","ruby","jade"]);
  const LAYOUT_IDS = new Set(["drop","editorial","hype","swipe","split","mosaic","catalog","gallery","minimal","brutal","soft","luxe","sport","mono","neon","archive","runway","story","compact","showcase","asym"]);

  // Seed catalogue copied from the existing storefront fallback (do-001..003) plus campaign pieces.
  const SEED = [
    { id: "do-001", name: "Full-Sleeve Polo Tee", category: "The Essential", type: "buy", price: 4999, image: "img/tee.webp", description: "Heavyweight full-sleeve polo with a relaxed street fit and embroidered DO mark. The foundation of every DO fit.", stock: { S: 6, M: 10, L: 8, XL: 3, XXL: 0 }, status: "live", createdAt: "2026-11-01" },
    { id: "do-002", name: "Premium Cargo Joggers", category: "Street Culture", type: "buy", price: 9999, image: "img/joggers.webp", description: "White cargo joggers with black utility panels, drawcord waist and deep pockets. Built for movement.", stock: { S: 4, M: 7, L: 2, XL: 5, XXL: 1 }, status: "live", createdAt: "2026-11-05" },
    { id: "do-003", name: "Premium Zipper Hoodie", category: "The Signature", type: "buy", price: 11999, image: "img/hoodie.webp", description: "The signature DO zip hoodie. Heavy, structured, white sleeve stripes and a DO chest mark made to be noticed.", stock: { S: 3, M: 9, L: 9, XL: 4, XXL: 2 }, status: "live", createdAt: "2026-11-10" },
    { id: "do-004", name: "Frequency Track Jacket", category: "Unique DO", type: "auction", price: 15000, startingBid: 15000, auctionEnd: daysFromNow(4), image: "img/jacket.webp", description: "One-of-one track jacket from the Enter the Frequency drop. Neon DO graffiti back, custom zipper, secure pockets.", stock: { L: 1 }, status: "live", createdAt: "2026-11-20" }
  ];

  function daysFromNow(d) { return new Date(Date.now() + d * 864e5).toISOString(); }
  const read = (k, f) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? f; } catch { return f; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn("Storage full", e); throw e; } };

  let mode = null; // "live" | "demo"
  let cache = null;

  /* Convert a Worker product row into the shape the new UI uses. */
  function fromApi(p) {
    const start = p.auction_start ? new Date(p.auction_start) : null;
    const end = p.auction_end ? new Date(p.auction_end) : null;
    const isAuction = !!(start && end && end - start < 365 * 864e5);
    let stock = p.stock_by_size;
    if (typeof stock === "string") { try { stock = JSON.parse(stock); } catch { stock = {}; } }
    return {
      id: p.id, slug: p.slug, name: p.name || "Untitled", category: p.category || "DO",
      type: isAuction ? "auction" : "buy",
      price: isAuction ? (Number(p.starting_price) || Number(p.price) || 0) : (Number(p.price) || 0), startingBid: Number(p.starting_price) || 0,
      currentBid: p.current_bid ? Number(p.current_bid) : null,
      auctionEnd: isAuction ? p.auction_end : null,
      image: p.image_url || guessImage(p.name), backImage: p.back_image_url || "", description: p.description || "",
      stock: stock && typeof stock === "object" ? stock : {},
      status: p.status === "closed" ? "soldout" : (p.status || "draft"),
      createdAt: p.created_at || "",
      bidCount: Number(p.bid_count) || 0,
      sellerName: p.seller_name || "",
      sellerSlug: p.seller_slug || "",
      mrp: Number(p.mrp) > Number(p.price) ? Number(p.mrp) : null
    };
  }
  /* Convert UI product into the body the existing Worker createProduct/updateProduct expects.
     Buy-now products get an automatic far-future window so admins never fill auction dates. */
  function toApi(p) {
    const now = new Date();
    const far = new Date(now); far.setFullYear(far.getFullYear() + FAR_FUTURE_YEARS);
    const auction = p.type === "auction";
    return {
      name: p.name, description: p.description, category: p.category,
      price: Math.round(auction ? p.startingBid : p.price), starting_price: Math.round(auction ? p.startingBid : p.price),
      image_url: p.image, status: p.status === "soldout" ? "closed" : p.status,
      auction_start: now.toISOString(),
      auction_end: auction ? new Date(p.auctionEnd).toISOString() : far.toISOString(),
      stock_by_size: p.stock
    };
  }
  function guessImage(name) {
    const n = String(name || "").toLowerCase();
    if (n.includes("jogger") || n.includes("cargo")) return "img/joggers.webp";
    if (n.includes("hood")) return "img/hoodie.webp";
    if (n.includes("jacket")) return "img/jacket.webp";
    return "img/tee.webp";
  }

  async function detect() {
    if (mode) return mode;
    try {
      const r = await fetchWithTimeout("/api/products", { headers: { accept: "application/json" }, credentials: "same-origin" }, 10000);
      const ct = r.headers.get("content-type") || "";
      if (r.ok && ct.includes("json")) {
        const data = await r.json();
        if (Array.isArray(data.products)) { mode = "live"; cache = data.products.map(fromApi); return mode; }
      }
    } catch { /* fall through */ }
    mode = "demo";
    return mode;
  }

  function demoCatalog() {
    let c = read(KEY.catalog, null);
    if (!Array.isArray(c) || !c.length) { c = SEED.map(x => ({ ...x })); write(KEY.catalog, c); }
    return c;
  }

  const Store = {
    SIZES,
    get mode() { return mode; },
    async init() { await detect(); return mode; },

    /* Public catalogue (live + sold out only). */
    async products() {
      await detect();
      if (mode === "live") return cache.filter(p => p.status === "live" || p.status === "soldout");
      return demoCatalog().filter(p => p.status === "live" || p.status === "soldout");
    },
    async product(id) { return (await this.products()).find(p => p.id === id || p.slug === id) || null; },

    /* Admin */
    async adminList() {
      await detect();
      if (mode === "demo") return demoCatalog();
      const r = await fetch("/api/admin/products", { credentials: "same-origin" });
      if (r.status === 401 || r.status === 403) { const e = new Error("auth"); e.auth = true; throw e; }
      if (!r.ok) throw new Error("Could not load products (" + r.status + ")");
      const d = await r.json();
      return (d.products || []).map(fromApi);
    },
    async save(p) {
      await detect();
      if (mode === "demo") {
        const c = demoCatalog();
        if (p.id) { const i = c.findIndex(x => x.id === p.id); if (i >= 0) c[i] = { ...c[i], ...p }; else c.unshift(p); }
        else { p.id = "do-" + Math.random().toString(36).slice(2, 8); p.createdAt = new Date().toISOString(); c.unshift(p); }
        write(KEY.catalog, c);
        return p;
      }
      const url = p.id ? "/api/admin/products/" + encodeURIComponent(p.id) : "/api/admin/products";
      const r = await fetch(url, { method: p.id ? "PUT" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(toApi(p)) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Save failed (" + r.status + ")");
      return d.product ? fromApi(d.product) : p;
    },
    async remove(id) {
      await detect();
      if (mode === "demo") { write(KEY.catalog, demoCatalog().filter(x => x.id !== id)); return; }
      const r = await fetch("/api/admin/products/" + encodeURIComponent(id), { method: "DELETE", credentials: "same-origin" });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || "Delete failed"); }
    },
    resetDemo() { localStorage.removeItem(KEY.catalog); },

    /* Cart */
    cart() { return read(KEY.cart, []); },
    setCart(c) { write(KEY.cart, c); document.dispatchEvent(new CustomEvent("cart:change")); },
    addToCart(id, size, qty = 1) {
      const c = this.cart(); const line = c.find(l => l.id === id && l.size === size);
      if (line) line.qty = Math.min(10, line.qty + qty); else c.push({ id, size, qty });
      this.setCart(c);
    },

    /* Orders */
    savedAddress() { return read(KEY.address, null); },
    saveAddress(a) { write(KEY.address, a); },
    /* Checkout config from the Worker: Turnstile and hosted Razorpay payment details. */
    async checkoutConfig() {
      await detect();
      if (mode !== "live") return { demo: true, upi_ready: true, payment_link: "https://razorpay.me/@dodesiofficials", payment_qr: "/img/do-upi-qr.webp", turnstile_site_key: "", order_hold_minutes: 120 };
      try { const r = await fetch("/api/checkout-config", { credentials: "same-origin" }); if (r.ok) return await r.json(); } catch { }
      return { upi_ready: true, payment_link: "https://razorpay.me/@dodesiofficials", payment_qr: "/img/do-upi-qr.webp", turnstile_site_key: "", order_hold_minutes: 120 };
    },
    async placeOrder(customer, items, turnstileToken) {
      await detect();
      if (mode === "live") {
        const r = await fetch("/api/order", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ customer, items, turnstileToken: turnstileToken || "" }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Could not place the order. Please try again.");
        // Same record shape + localStorage key as the classic site's tracker, so both sites show the order.
        const order = { id: d.id, ts: d.ts, total: d.total, lines: d.lines, status: d.status, hold_minutes: d.hold_minutes, upi: d.upi, live: true };
        this.putOrder(order);
        return order;
      }
      const all = await this.products();
      const lines = items.map(l => { const p = all.find(x => x.id === l.id) || {}; return { code: p.code || l.id, name: p.name || l.id, size: l.size, qty: l.qty, price: p.price || 0 }; });
      const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
      const id = Array.from({ length: 24 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
      const order = { id, ts: new Date().toISOString(), total, lines, status: "awaiting_payment", hold_minutes: 120, upi: { id: "preview@upi", name: "DO DESI OFFICIALS" }, live: false };
      const orders = read(KEY.orders, []); orders.unshift({ ...order, customer: { name: customer.name }, items, at: order.ts }); write(KEY.orders, orders.slice(0, 20));
      return order;
    },
    putOrder(o) { const prev = read("do-orders", []); write("do-orders", [o, ...prev.filter(x => x.id !== o.id)].slice(0, 30)); },
    /* Find an order placed on this device (live tracker or preview list). */
    localOrder(id) { return read("do-orders", []).find(o => o.id === id) || read(KEY.orders, []).find(o => o.id === id) || null; },
    async refreshOrder(id) {
      await detect();
      const o = this.localOrder(id);
      if (mode !== "live") return o;
      try { const r = await fetch("/api/order/" + encodeURIComponent(id)); if (r.ok) { const d = await r.json(); const merged = { ...(o || {}), id, status: d.status, payment_status: d.payment_status, ts: d.ts || o?.ts, hold_minutes: d.hold_minutes, expires_at: d.expires_at }; if (o) this.putOrder(merged); return merged; } } catch { }
      return o;
    },
    async cancelOrder(id, phoneLast4) {
      await detect();
      if (mode !== "live") throw new Error("Order cancellation is available for live orders only.");
      const r = await fetch("/api/order/cancel", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, phone_last4: phoneLast4 })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not cancel this order.");
      const o = this.localOrder(id);
      if (o) this.putOrder({ ...o, status: "cancelled", payment_status: "pending" });
      return d;
    },
    /* Submit the 12-digit UPI reference (UTR) for verification by the DO team. */
    async submitPayment(id, data) {
      await detect();
      if (mode !== "live") {
        const list = read(KEY.orders, []).map(o => o.id === id ? { ...o, status: "payment_submitted" } : o); write(KEY.orders, list);
        return { success: true, status: "payment_submitted" };
      }
      const r = await fetch("/api/order/pay", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...data }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not submit the payment reference.");
      const o = this.localOrder(id); if (o) this.putOrder({ ...o, status: d.status || "payment_submitted", payment_status: "submitted" });
      return d;
    },

    /* Theme */
    theme() { const saved = localStorage.getItem(KEY.theme); return THEME_IDS.has(saved) ? saved : "frequency"; },
    setTheme(t) {
      if (!THEME_IDS.has(t)) throw new Error("Choose a supported DO colour theme.");
      localStorage.setItem(KEY.theme, t);
      document.documentElement.dataset.theme = t;
      document.dispatchEvent(new CustomEvent("theme:change", { detail: t }));
    },

    /* ONE price rule used by every screen (cards, product page, bag, admin list, admin preview).
       Buy now  -> the product price.
       Unique DO -> the highest bid if there is one, otherwise the starting bid. */
    priceInfo(p) {
      if (p.type === "auction") {
        const cur = Number(p.currentBid) || 0, start = Number(p.startingBid || p.price) || 0;
        return cur > 0 ? { amount: cur, label: "Current bid" } : { amount: start, label: "Starting bid" };
      }
      return { amount: Number(p.price) || 0, label: "" };
    },
    priceHTML(p) {
      const i = this.priceInfo(p);
      const off = !i.label && p.mrp ? ` <s class="mrp">${this.inr(p.mrp)}</s> <em class="off">${Math.round((1 - i.amount / p.mrp) * 100)}% off</em>` : "";
      return (i.label ? `<small>${i.label}</small>` : "") + this.inr(i.amount) + off;
    },
    /* Unique DO bidding (members bid in the store; the Worker checks the auction window and minimum). */
    bidStep(p) { const base = Math.max(Number(p.currentBid) || 0, Number(p.startingBid || p.price) || 0); return Math.max(100, Math.round(base * 0.02 / 50) * 50); },
    async placeBid(p, amount) {
      await detect();
      amount = Math.round(Number(amount));
      const base = Math.max(Number(p.currentBid) || 0, Number(p.startingBid || p.price) || 0);
      if (!(amount > base)) throw new Error(`Bid more than ${this.inr(base)}.`);
      if (mode === "demo") { p.currentBid = amount; p.bidCount = (p.bidCount || 0) + 1; return { success: true, message: "Preview: bid recorded on this device.", amount }; }
      const r = await fetch("/api/bids", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ product_id: p.id, amount }) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) throw new Error("Sign in with your DO ID to bid.");
      if (!r.ok) throw new Error(d.error || "Bid failed (" + r.status + ")");
      p.currentBid = amount; p.bidCount = (p.bidCount || 0) + 1;
      return d;
    },

    /* Account */
    async me() {
      await detect();
      if (mode === "demo") return read(KEY.user, null);
      try { const r = await fetchWithTimeout("/api/me", { credentials: "same-origin" }, 8000); if (!r.ok) return null; const d = await r.json(); return d.authenticated ? d.user : null; } catch { return null; }
    },
    /* Live: Google sign-in opens in a pop-up (the Worker returns it to /#account); we watch /api/me
       until the session cookie is set, then close the pop-up. Falls back to a full-page redirect. */
    async signIn(demoName) {
      await detect();
      if (mode === "demo") {
        const name = (demoName || "DO Member").trim();
        const user = { customerId: "demo-" + Math.random().toString(36).slice(2, 8), name, email: name.toLowerCase().replace(/[^a-z0-9]+/g, ".") + "@example.com", picture: "", role: "customer", memberId: "DO-" + String(Math.floor(100000 + Math.random() * 899999)), joined: new Date().toISOString() };
        write(KEY.user, user); document.dispatchEvent(new CustomEvent("auth:change", { detail: user })); return user;
      }
      const w = window.open("/auth/google?mode=customer", "do-signin", "width=480,height=640");
      if (!w) { location.href = "/auth/google?mode=customer"; return null; }
      return new Promise(resolve => {
        const started = Date.now();
        const t = setInterval(async () => {
          const u = await this.me();
          if (u) { clearInterval(t); try { w.close(); } catch { } document.dispatchEvent(new CustomEvent("auth:change", { detail: u })); resolve(u); }
          else if (w.closed || Date.now() - started > 180000) { clearInterval(t); resolve(null); }
        }, 1500);
      });
    },
    async recordVisit() {
      await detect();
      if (mode !== "live") return false;
      try {
        if (sessionStorage.getItem("do-visit-recorded") === "1") return false;
        const response = await fetch("/api/visit", {
          method: "POST", credentials: "same-origin",
          headers: { "content-type": "application/json" }, body: "{}"
        });
        if (!response.ok) return false;
        sessionStorage.setItem("do-visit-recorded", "1");
        return true;
      } catch { return false; }
    },
    async signOut() {
      await detect();
      try { sessionStorage.removeItem("do-visit-recorded"); } catch { }
      if (mode === "demo") localStorage.removeItem(KEY.user);
      else { try { await fetch("/auth/logout", { method: "POST", credentials: "same-origin" }); } catch { } }
      document.dispatchEvent(new CustomEvent("auth:change", { detail: null }));
    },
    async membership() {
      await detect();
      if (mode === "demo") { const u = read(KEY.user, null); return u ? { customer: { name: u.name, email: u.email, member_id: u.memberId, created_at: u.joined }, membership: read("do-pb-demo-plan", null), pending_payments: 0 } : null; }
      try { const r = await fetch("/api/membership", { credentials: "same-origin" }); return r.ok ? r.json() : null; } catch { return null; }
    },
    async plans() {
      await detect();
      // Same plans and prices as MEMBERSHIP_PLANS in worker.js.
      const fallback = { infinite: { label: "Join The DO", price: 49, lifetime: true }, m1: { label: "1 Month", price: 99, days: 30 }, m6: { label: "6 Months", price: 499, days: 183 }, m12: { label: "12 Months", price: 899, days: 365 } };
      if (mode === "demo") return fallback;
      try { const r = await fetch("/api/membership/plans"); const d = await r.json(); return d.plans || fallback; } catch { return fallback; }
    },
    /* Plans + UPI details for paying a membership inside the store. */
    /* Public shop page for a DO seller (collab theme + info). */
    async shopInfo(slug) {
      await detect();
      if (mode !== "live") return null;
      try { const r = await fetch("/api/shops/" + encodeURIComponent(slug)); return r.ok ? (await r.json()).shop : null; } catch { return null; }
    },
    async membershipCheckout() {
      await detect();
      const plans = await this.plans();
      if (mode === "demo") return { plans, upi_id: "preview@upi", payee: "DO DESI OFFICIALS", demo: true, payment_link: "", payment_qr: "" };
      try { const r = await fetch("/api/membership/plans"); const d = await r.json(); return { plans: d.plans || plans, upi_id: d.upi_id || "", payee: d.payee || "DESI OFFICIALS", payment_link: d.payment_link || "", payment_qr: d.payment_qr || "" }; }
      catch { return { plans, upi_id: "", payee: "DESI OFFICIALS", payment_link: "", payment_qr: "" }; }
    },
    async payMembership(plan, utr) {
      await detect();
      if (mode === "demo") return { success: true, message: "Preview: payment recorded on this device." };
      const r = await fetch("/api/membership/pay", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan, utr, accept_terms: true }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not submit the membership payment.");
      return d;
    },
    async myBids() {
      await detect();
      if (mode === "demo") return read("do-pb-demo-bids", []);
      try { const r = await fetch("/api/my-bids", { credentials: "same-origin" }); if (!r.ok) return []; return (await r.json()).bids || []; } catch { return []; }
    },
    /* Orders this device placed: the main site's tracker (do-orders) plus preview orders. Live statuses are refreshed. */
    async myOrders() {
      await detect();
      const list = mode === "demo" ? read(KEY.orders, []).map(o => ({ ...o, ts: o.ts || o.at, status: o.status || "awaiting_payment", payment_status: "pending" })) : read("do-orders", []);
      if (mode === "live") await Promise.all(list.slice(0, 10).map(async o => { try { const r = await fetch("/api/order/" + encodeURIComponent(o.id)); if (r.ok) { const d = await r.json(); o.status = d.status; o.payment_status = d.payment_status; } } catch { } }));
      return list;
    },

    /* Layout (storefront experience) */
    layout() { const saved = localStorage.getItem(KEY.layout); return LAYOUT_IDS.has(saved) ? saved : "drop"; },
    setLayout(l) {
      if (!LAYOUT_IDS.has(l)) throw new Error("Choose a supported DO storefront layout.");
      localStorage.setItem(KEY.layout, l);
      document.documentElement.dataset.layout = l;
      document.dispatchEvent(new CustomEvent("layout:change", { detail: l }));
    },

    /* Saved (wishlist) */
    saved() { return read(KEY.saved, []); },
    isSaved(id) { return read(KEY.saved, []).includes(id); },
    toggleSaved(id) { const cur = read(KEY.saved, []); const on = !cur.includes(id); write(KEY.saved, on ? [id, ...cur] : cur.filter(x => x !== id)); document.dispatchEvent(new CustomEvent("saved:change", { detail: { id, on } })); return on; },
    /* Recently viewed */
    viewed() { return read(KEY.viewed, []); },
    markViewed(id) { write(KEY.viewed, [id, ...read(KEY.viewed, []).filter(x => x !== id)].slice(0, 8)); },

    /* Helpers */
    inr(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); },
    totalStock(p) { return Object.values(p.stock || {}).reduce((s, n) => s + (Number(n) || 0), 0); },
    sizesOf(p) { const k = Object.keys(p.stock || {}); return k.length ? SIZES.filter(s => k.includes(s)) : ["One Size"]; }
  };

  document.documentElement.dataset.theme = Store.theme();
  document.documentElement.dataset.layout = Store.layout();
  window.DOStore = Store;
})();
