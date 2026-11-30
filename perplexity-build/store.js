/* DO — Perplexity Build: shared data layer.
   LIVE mode: talks to the existing Worker API (/api/products, /api/order, /api/admin/products).
   DEMO mode: when the API isn't reachable (static preview), uses a local catalogue in localStorage
   so the storefront and admin studio are fully clickable without touching production data. */
(function () {
  "use strict";

  const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "One Size"];
  const KEY = { catalog: "do-pb-catalog-v1", cart: "do-pb-cart-v1", theme: "do-pb-theme", address: "do-pb-address", orders: "do-pb-orders" };
  const FAR_FUTURE_YEARS = 10;

  // Seed catalogue copied from the existing storefront fallback (do-001..003) plus campaign pieces.
  const SEED = [
    { id: "do-001", name: "Full-Sleeve Polo Tee", category: "The Essential", type: "buy", price: 4999, image: "img/tee.webp", description: "Heavyweight full-sleeve polo with a relaxed street fit and embroidered DO mark. The foundation of every DO fit.", stock: { S: 6, M: 10, L: 8, XL: 3, XXL: 0 }, status: "live", createdAt: "2026-11-01" },
    { id: "do-002", name: "Premium Cargo Joggers", category: "Street Culture", type: "buy", price: 9999, image: "img/joggers.webp", description: "White cargo joggers with black utility panels, drawcord waist and deep pockets. Built for movement.", stock: { S: 4, M: 7, L: 2, XL: 5, XXL: 1 }, status: "live", createdAt: "2026-11-05" },
    { id: "do-003", name: "Premium Zipper Hoodie", category: "The Signature", type: "buy", price: 11999, image: "img/hoodie.webp", description: "The signature DO zip hoodie. Heavy, structured, white sleeve stripes and a DO chest mark made to be noticed.", stock: { S: 3, M: 9, L: 9, XL: 4, XXL: 2 }, status: "live", createdAt: "2026-11-10" },
    { id: "do-004", name: "Frequency Track Jacket", category: "Unique DO", type: "auction", price: 14999, startingBid: 7999, auctionEnd: daysFromNow(4), image: "img/jacket.webp", description: "One-of-one track jacket from the Enter the Frequency drop. Neon DO graffiti back, custom zipper, secure pockets.", stock: { L: 1 }, status: "live", createdAt: "2026-11-20" },
    { id: "do-005", name: "Till Infinite Set", category: "The Essential", type: "buy", price: 13999, image: "img/hero.webp", description: "Black DO tee plus white cargo joggers, packed in the DO shopper. The complete Till Infinite look.", stock: { S: 2, M: 4, L: 4, XL: 2 }, status: "live", createdAt: "2026-11-25" }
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
      price: Number(p.price) || 0, startingBid: Number(p.starting_price) || 0,
      currentBid: p.current_bid ? Number(p.current_bid) : null,
      auctionEnd: isAuction ? p.auction_end : null,
      image: p.image_url || guessImage(p.name), description: p.description || "",
      stock: stock && typeof stock === "object" ? stock : {},
      status: p.status === "closed" ? "soldout" : (p.status || "draft"),
      createdAt: p.created_at || ""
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
      price: Math.round(p.price), starting_price: Math.round(auction ? p.startingBid : p.price),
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
      const r = await fetch("/api/products", { headers: { accept: "application/json" }, credentials: "same-origin" });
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
    async placeOrder(customer, items) {
      await detect();
      if (mode === "live") {
        const r = await fetch("/api/order", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ customer, items }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Could not place the order.");
        // Hand the order to the existing storefront's tracker (same localStorage key), so the
        // customer finishes UPI + UTR submission with the proven flow on the main site.
        const order = { id: d.id, ts: d.ts, total: d.total, lines: d.lines, status: d.status, upi: d.upi };
        try { const prev = read("do-orders", []); write("do-orders", [order, ...prev.filter(x => x.id !== order.id)].slice(0, 30)); } catch { }
        return { id: d.id, total: d.total, live: true };
      }
      const all = await this.products();
      const total = items.reduce((s, l) => s + (all.find(p => p.id === l.id)?.price || 0) * l.qty, 0);
      const id = "DO-" + Date.now().toString(36).toUpperCase().slice(-6);
      const orders = read(KEY.orders, []); orders.unshift({ id, customer: { name: customer.name }, items, total, at: new Date().toISOString() }); write(KEY.orders, orders.slice(0, 20));
      return { id, total, live: false };
    },

    /* Theme */
    theme() { return localStorage.getItem(KEY.theme) || "frequency"; },
    setTheme(t) { localStorage.setItem(KEY.theme, t); document.documentElement.dataset.theme = t; document.dispatchEvent(new CustomEvent("theme:change", { detail: t })); },

    /* Helpers */
    inr(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); },
    totalStock(p) { return Object.values(p.stock || {}).reduce((s, n) => s + (Number(n) || 0), 0); },
    sizesOf(p) { const k = Object.keys(p.stock || {}); return k.length ? SIZES.filter(s => k.includes(s)) : ["One Size"]; }
  };

  document.documentElement.dataset.theme = Store.theme();
  window.DOStore = Store;
})();
