/* DO — Perplexity Build: admin product studio. */
(function () {
  "use strict";
  const S = window.DOStore;
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const GRID_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
  const PICKS = ["tee", "joggers", "hoodie", "jacket", "hero", "beyond", "frequency"];
  const pickPath = n => (S.mode === "live" ? location.pathname.replace(/[^/]*$/, "") : "") + "img/" + n + ".webp";

  let items = [], current = null, filter = "all", dirty = false;
  const blank = () => ({ id: null, type: "buy", name: "", category: "", price: "", startingBid: "", auctionEnd: "", image: "", description: "", stock: { S: 0, M: 0, L: 0, XL: 0 }, status: "live" });

  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }
  const lowStock = p => p.type !== "auction" && S.totalStock(p) > 0 && Object.values(p.stock).some(n => n > 0 && n <= 2);

  /* ---------- Stats + list ---------- */
  function renderStats() {
    const live = items.filter(p => p.status === "live").length;
    const units = items.reduce((s, p) => s + S.totalStock(p), 0);
    const low = items.filter(lowStock).length;
    const out = items.filter(p => p.status === "live" && S.totalStock(p) === 0).length;
    $("#stats").innerHTML = `<div class="stat"><span>Live products</span><b>${live}</b></div><div class="stat"><span>Units in stock</span><b>${units}</b></div><div class="stat ${low ? "warn" : ""}"><span>Low stock</span><b>${low}</b></div><div class="stat ${out ? "warn" : ""}"><span>Live but empty</span><b>${out}</b></div>`;
  }
  function renderList() {
    const q = $("#listQ").value.toLowerCase();
    const list = items.filter(p => (filter === "all" || (filter === "low" ? lowStock(p) : p.status === filter)) && (!q || (p.name + " " + p.category).toLowerCase().includes(q)));
    $("#list").innerHTML = list.length ? list.map(p => `<div class="pitem" role="button" tabindex="0" data-id="${esc(p.id)}" aria-current="${current?.id === p.id}">
      <img src="${esc(p.image)}" alt="" loading="lazy"><div><b>${esc(p.name)}</b><span><i class="dot ${p.status}"></i>${p.type === "auction" ? "Unique · bid from " : ""}${S.inr(S.priceInfo(p).amount)} · ${S.totalStock(p)} in stock</span></div>
      <button class="toggle" data-toggle="${esc(p.id)}" title="Switch live / draft">${p.status === "live" ? "Hide" : "Go live"}</button></div>`).join("")
      : `<div class="empty" style="padding:28px 12px"><b>No products here</b>${items.length ? "Try another filter." : "Add your first product with the form."}</div>`;
    $("#cats").innerHTML = [...new Set(items.map(p => p.category).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join("");
  }
  $("#listQ").addEventListener("input", renderList);
  $("#statusFilter").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; filter = b.dataset.f; $$("#statusFilter button").forEach(x => x.setAttribute("aria-pressed", x === b)); renderList(); });
  $("#list").addEventListener("click", async e => {
    const t = e.target.closest("[data-toggle]");
    if (t) {
      e.stopPropagation(); const p = items.find(x => x.id === t.dataset.toggle);
      const next = { ...p, status: p.status === "live" ? "draft" : "live" };
      try { await S.save(next); Object.assign(p, next); toast(`${p.name} is now ${next.status}`); renderAll(); if (current?.id === p.id) load(p); } catch (err) { toast(err.message); }
      return;
    }
    const row = e.target.closest(".pitem"); if (row) selectProduct(row.dataset.id);
  });
  $("#list").addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("pitem")) { e.preventDefault(); selectProduct(e.target.dataset.id); } });
  function selectProduct(id) { if (dirty && !window.__skipDirty && !confirmLeave()) return; const p = items.find(x => x.id === id); if (p) load(p); if (innerWidth < 820) $(".editor-panel").scrollIntoView({ behavior: "smooth" }); }
  function confirmLeave() { return true; /* unsaved edits are kept in the preview until replaced; keep flow fast */ }

  /* ---------- Editor ---------- */
  const f = $("#ed");
  function load(p) {
    current = JSON.parse(JSON.stringify(p));
    $("#edTitle").textContent = p.id ? "Edit product" : "New product";
    f.name.value = p.name; f.category.value = p.category; f.price.value = p.price; f.description.value = p.description;
    f.startingBid.value = p.startingBid || ""; f.auctionEnd.value = p.auctionEnd ? toLocal(p.auctionEnd) : "";
    f.image.value = p.image && !p.image.startsWith("data:") ? p.image : "";
    setType(p.type, true); setStatus(p.status); renderStock(); renderImage();
    $("#dupBtn").hidden = !p.id; $("#delBtn").hidden = !p.id;
    $$(".field.invalid", f).forEach(x => { x.classList.remove("invalid"); x.querySelector(".err").textContent = ""; });
    dirty = false; $("#dirty").textContent = ""; renderList(); preview();
  }
  function toLocal(iso) { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); }
  function touch() { dirty = true; $("#dirty").textContent = "Unsaved changes"; preview(); }

  function setType(t, silent) {
    current.type = t;
    $$("#typeSeg button").forEach(b => { const on = b.dataset.type === t; b.setAttribute("aria-pressed", on); b.setAttribute("aria-checked", on); });
    $$(".auction-only").forEach(el => el.hidden = t !== "auction");
    $$(".buy-only").forEach(el => el.hidden = t === "auction"); f.price.required = t !== "auction";
    if (t === "auction") {
      if (!f.auctionEnd.value) { const d = new Date(Date.now() + 3 * 864e5); d.setHours(21, 0, 0, 0); f.auctionEnd.value = toLocal(d.toISOString()); current.auctionEnd = d.toISOString(); }
      if (!silent && S.totalStock(current) !== 1) { current.stock = { L: 1 }; renderStock(); }
    }
    if (!silent) touch();
  }
  $("#typeSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setType(b.dataset.type); });
  function setStatus(s) { current.status = s; $$("#statusSeg button").forEach(b => { const on = b.dataset.status === s; b.setAttribute("aria-pressed", on); b.setAttribute("aria-checked", on); }); }
  $("#statusSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { setStatus(b.dataset.status); touch(); } });

  f.addEventListener("input", e => {
    const el = e.target; if (!el.name) return;
    if (el.name === "price" || el.name === "startingBid") current[el.name] = el.value === "" ? "" : Number(el.value);
    else if (el.name === "auctionEnd") current.auctionEnd = el.value ? new Date(el.value).toISOString() : "";
    else if (el.name === "image") { current.image = el.value.trim(); renderImage(); }
    else current[el.name] = el.value;
    if (el.closest(".field")?.classList.contains("invalid")) validate();
    touch();
  });

  /* Stock grid */
  function renderStock() {
    const st = current.stock || {}; const isOne = Object.keys(st).length === 1 && "One Size" in st;
    const sizes = isOne ? ["One Size"] : GRID_SIZES;
    $("#stockGrid").innerHTML = sizes.map(s => { const on = s in st; return `<div class="stock-cell ${on ? "" : "off"}"><label for="st-${s}">${s}<input type="checkbox" data-sz="${s}" ${on ? "checked" : ""} aria-label="Offer size ${s}"></label><input id="st-${s}" type="number" min="0" max="9999" inputmode="numeric" data-qty="${s}" value="${on ? st[s] : 0}"></div>`; }).join("");
    $("#oneSize").textContent = isOne ? "Use sizes" : "One size";
    stockTotal();
  }
  function stockTotal() { const t = S.totalStock(current); $("#stockTotal").textContent = `${t} unit${t === 1 ? "" : "s"} across ${Object.keys(current.stock).length} size${Object.keys(current.stock).length === 1 ? "" : "s"}`; }
  $("#stockGrid").addEventListener("input", e => {
    const q = e.target.dataset.qty; const c = e.target.dataset.sz;
    if (q) { current.stock[q] = Math.max(0, Math.min(9999, parseInt(e.target.value || "0", 10) || 0)); }
    if (c) { if (e.target.checked) current.stock[c] = 0; else delete current.stock[c]; renderStock(); }
    e.stopPropagation(); stockTotal(); touch();
  });
  $("#fillAll").addEventListener("click", () => { const n = Math.max(0, Math.min(9999, parseInt($("#fillN").value || "0", 10) || 0)); Object.keys(current.stock).forEach(k => current.stock[k] = n); renderStock(); touch(); });
  $("#oneSize").addEventListener("click", () => { const isOne = "One Size" in current.stock; current.stock = isOne ? { S: 0, M: 0, L: 0, XL: 0 } : { "One Size": S.totalStock(current) }; renderStock(); touch(); });

  /* Image */
  function renderImage() {
    const img = $("#dropImg"); const src = current.image;
    if (src) { img.src = src; img.hidden = false; $("#drop").classList.add("has"); } else { img.hidden = true; img.removeAttribute("src"); $("#drop").classList.remove("has"); }
    $$("#pick button").forEach(b => b.setAttribute("aria-pressed", src === pickPath(b.dataset.pick)));
  }
  $("#pick").innerHTML = PICKS.map(n => `<button type="button" data-pick="${n}" aria-label="Use ${n} image" aria-pressed="false"><img src="img/${n}.webp" alt=""></button>`).join("");
  $("#pick").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; current.image = pickPath(b.dataset.pick); f.image.value = current.image; renderImage(); touch(); });
  const drop = $("#drop"), file = $("#file");
  drop.addEventListener("click", () => file.click());
  drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
  ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => { const fl = e.dataTransfer.files[0]; if (fl) handleFile(fl); });
  file.addEventListener("change", () => { if (file.files[0]) handleFile(file.files[0]); file.value = ""; });
  function handleFile(fl) {
    if (!fl.type.startsWith("image/")) { toast("Please choose an image file."); return; }
    if (S.mode === "live") { $("#imgNote").textContent = "Direct upload needs the R2 image route (suggested next step). For now, pick a DO image or paste an image URL."; toast("Upload needs R2 on the live Worker"); return; }
    const reader = new FileReader();
    reader.onload = () => { const im = new Image(); im.onload = () => {
      const max = 900, k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      current.image = c.toDataURL("image/jpeg", .82); f.image.value = ""; $("#imgNote").textContent = "Uploaded and resized for the web."; renderImage(); touch();
    }; im.src = reader.result; };
    reader.readAsDataURL(fl);
  }

  /* Preview */
  function preview() {
    const p = current; const total = S.totalStock(p); const sizes = Object.keys(p.stock);
    const priceTxt = S.priceHTML({ ...p, price: Number(p.price) || 0, startingBid: Number(p.startingBid) || 0 });
    $("#preview").innerHTML = `<article class="card" style="pointer-events:none">
      <div class="card-media">${p.type === "auction" ? `<span class="badge">Unique · bid</span>` : p.status === "soldout" || total === 0 ? `<span class="badge muted">Sold out</span>` : total <= 5 ? `<span class="badge muted">Only ${total} left</span>` : ""}
      ${p.status === "draft" ? `<span class="badge muted right">Draft · hidden</span>` : ""}
      ${p.image ? `<img src="${esc(p.image)}" alt="">` : `<div style="height:100%;display:grid;place-items:center;color:var(--muted);font-size:13px">Add an image</div>`}</div>
      <div class="card-body"><span class="eyebrow">${esc(p.category || "Collection")}</span><h3 class="card-title">${esc(p.name || "Product name")}</h3>
      <div class="card-row"><span class="price">${priceTxt}</span></div>
      ${p.type === "auction" ? `<span class="note">${p.auctionEnd ? "Ends " + new Date(p.auctionEnd).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""}</span>` : `<div class="quick-sizes">${GRID_SIZES.concat("One Size").filter(s => sizes.includes(s)).map(s => `<span class="qs" style="display:grid;place-items:center;${p.stock[s] > 0 ? "" : "opacity:.35;text-decoration:line-through"}">${s === "One Size" ? "OS" : s}</span>`).join("")}</div>`}
      </div></article>`;
  }

  /* Validate + save */
  function validate() {
    const errs = {};
    if (!current.name.trim()) errs.name = "Give the product a name.";
    if (current.type !== "auction" && !(Number(current.price) > 0)) errs.price = "Enter a price above ₹0.";
    if (current.type === "auction") {
      if (!(Number(current.startingBid) >= 0) || current.startingBid === "") errs.startingBid = "Set a starting bid.";
      else if (!(Number(current.startingBid) > 0)) errs.startingBid = "Starting bid must be above ₹0.";
      if (!current.auctionEnd || new Date(current.auctionEnd) <= new Date()) errs.auctionEnd = "Pick an end time in the future.";
    }
    if (current.image.startsWith("data:") && S.mode === "live") errs.image = "Use an image URL on the live store.";
    $$(".field", f).forEach(fld => { const inp = fld.querySelector("[name]"); if (!inp || !(inp.name in { name: 1, price: 1, startingBid: 1, auctionEnd: 1 })) return; const m = errs[inp.name]; fld.classList.toggle("invalid", !!m); const e = fld.querySelector(".err"); if (e) e.textContent = m || ""; });
    return errs;
  }
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const errs = validate(); if (Object.keys(errs).length) { const first = f.querySelector(".field.invalid [name]"); first?.focus(); toast(Object.values(errs)[0]); return; }
    const btn = $("#saveBtn"); btn.disabled = true; btn.textContent = "Saving…";
    const data = { ...current, name: current.name.trim(), category: current.category.trim() || "DO", price: current.type === "auction" ? Number(current.startingBid || 0) : Number(current.price), startingBid: Number(current.startingBid || 0), image: current.image || pickPath("tee") };
    try {
      const saved = await S.save(data); const wasNew = !current.id;
      items = await S.adminList(); load(items.find(x => x.id === saved.id) || saved);
      toast(wasNew ? `${saved.name} added${saved.status === "live" ? " and live" : ""}` : "Changes saved"); renderAll();
    } catch (err) { if (err.auth) return showAuth(); toast(err.message); }
    finally { btn.disabled = false; btn.textContent = "Save product"; }
  });
  $("#dupBtn").addEventListener("click", () => { const copy = { ...JSON.parse(JSON.stringify(current)), id: null, name: current.name + " (copy)", status: "draft" }; load(copy); $("#edTitle").textContent = "New product (duplicate)"; dirty = true; $("#dirty").textContent = "Not saved yet"; f.name.focus(); f.name.select(); });
  $("#delBtn").addEventListener("click", () => { $("#cText").textContent = `"${current.name}" will be removed from the store. This can't be undone.`; $("#confirm").hidden = false; $("#cYes").focus(); });
  $("#cNo").addEventListener("click", () => $("#confirm").hidden = true);
  $("#cYes").addEventListener("click", async () => {
    $("#confirm").hidden = true;
    try { await S.remove(current.id); toast(`${current.name} deleted`); items = await S.adminList(); load(blank()); renderAll(); } catch (err) { toast(err.message); }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("#confirm").hidden = true; if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); f.requestSubmit(); } });
  $("#newBtn").addEventListener("click", () => { load(blank()); f.name.focus(); });

  function renderAll() { renderStats(); renderList(); }
  function showAuth() {
    $("#studio").innerHTML = `<div class="auth-card panel"><h2 style="font-size:24px">Admin sign-in needed</h2><p class="note">The product studio uses your existing DO admin login. Only emails in ADMIN_EMAILS can open it.</p><a class="btn solid" href="/admin/?next=studio">Sign in as admin</a></div>`;
  }

  (async function boot() {
    const mode = await S.init();
    if (mode === "live") {
      /* The Worker already blocks non-admins; this is a second check in the browser. */
      try { const r = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" }); const me = await r.json(); if (me?.user?.role !== "admin") { location.replace("/admin/?next=studio"); return; } }
      catch { location.replace("/admin/?next=studio"); return; }
    }
    if (mode === "demo") { const b = $("#modeBanner"); b.hidden = false; b.innerHTML = `<b>Preview mode</b> · changes are saved on this device so you can try the studio safely. <button class="toggle" id="resetDemo" style="margin-left:8px">Reset demo data</button>`; $("#resetDemo").addEventListener("click", async () => { S.resetDemo(); items = await S.adminList(); load(blank()); renderAll(); toast("Demo catalogue reset"); }); }
    try { items = await S.adminList(); } catch (err) { if (err.auth) return showAuth(); toast(err.message); items = []; }
    load(blank()); renderAll();
  })();
})();
