/* DO COLLECTIVE — client-side, privacy-light price comparison.
   No product prices are invented or fetched from third-party stores.
   Shoppers enter comparable offers; verified partner feeds can be connected later. */
(() => {
  "use strict";
  const rows = document.getElementById("doCompareRows");
  const add = document.getElementById("doCompareAdd");
  const run = document.getElementById("doCompareRun");
  const clear = document.getElementById("doCompareClear");
  const results = document.getElementById("doCompareResults");
  if (!rows || !add || !run || !clear || !results) return;

  const MAX = 3;
  const number = value => Number(String(value).replace(/,/g, "").trim());
  const money = value => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2
  }).format(value);

  function entry(index) {
    const wrap = document.createElement("div");
    wrap.className = "do-compare-entry";
    wrap.dataset.compareEntry = String(index);
    const fields = [
      ["product", "BRAND / PRODUCT", "e.g. Label / cotton tee", "text"],
      ["price", "ITEM PRICE ₹", "e.g. 1499", "number"],
      ["shipping", "DELIVERY ₹", "e.g. 80", "number"],
      ["wears", "EST. WEARS", "e.g. 60", "number"]
    ];
    fields.forEach(([name, label, placeholder, type]) => {
      const field = document.createElement("label");
      field.textContent = label;
      const input = document.createElement("input");
      input.type = type;
      input.name = name;
      input.dataset.field = name;
      input.placeholder = placeholder;
      input.required = true;
      input.autocomplete = "off";
      if (type === "number") {
        input.min = name === "wears" ? "1" : "0";
        input.step = name === "wears" ? "1" : "0.01";
        input.inputMode = "decimal";
      }
      field.append(input);
      wrap.append(field);
    });
    return wrap;
  }

  function addEntry() {
    if (rows.children.length >= MAX) return;
    rows.append(entry(rows.children.length + 1));
    updateControls();
  }

  function updateControls() {
    add.disabled = rows.children.length >= MAX;
    add.textContent = rows.children.length >= MAX ? "MAXIMUM 3 OPTIONS" : "+ ADD ANOTHER PRODUCT";
  }

  function readEntries() {
    return [...rows.querySelectorAll(".do-compare-entry")].map((row, index) => {
      const get = name => row.querySelector('[data-field="' + name + '"]').value.trim();
      const name = get("product");
      const price = number(get("price"));
      const shippingRaw = get("shipping");
      const shipping = number(shippingRaw);
      const wears = number(get("wears"));
      if (!name && !get("price") && !get("shipping") && !get("wears")) return null;
      if (!name || !Number.isFinite(price) || price <= 0 ||
          shippingRaw === "" || !Number.isFinite(shipping) || shipping < 0 ||
          !Number.isInteger(wears) || wears < 1 || wears > 10000) {
        throw new Error("Complete each option with a name, positive price, delivery fee and estimated wears.");
      }
      const delivered = price + shipping;
      return { name, price, shipping, wears, delivered, perWear: delivered / wears, index };
    }).filter(Boolean);
  }

  function compare() {
    results.replaceChildren();
    try {
      const items = readEntries();
      if (items.length < 2) {
        const p = document.createElement("p");
        p.textContent = "Add at least two complete products to compare.";
        results.append(p);
        return;
      }
      const lowest = Math.min(...items.map(item => item.perWear));
      items.sort((a, b) => a.perWear - b.perWear);
      items.forEach((item, rank) => {
        const row = document.createElement("div");
        row.className = "do-compare-result" + (rank === 0 ? " is-lowest" : "");
        const detail = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = (rank === 0 ? "LOWEST COST PER WEAR · " : "") + item.name;
        const sub = document.createElement("small");
        sub.textContent = "Item " + money(item.price) + " + delivery " + money(item.shipping) + " = " + money(item.delivered) + " delivered";
        const value = document.createElement("div");
        const perWear = document.createElement("b");
        perWear.textContent = money(item.perWear);
        const caption = document.createElement("em");
        caption.textContent = "per estimated wear";
        detail.append(name, sub);
        value.append(perWear, caption);
        row.append(detail, value);
        results.append(row);
      });
      const note = document.createElement("p");
      note.textContent = "Lowest cost per wear is a price calculation only. It does not mean the product is better made or more suitable.";
      note.style.marginTop = "12px";
      results.append(note);
    } catch (error) {
      const p = document.createElement("p");
      p.textContent = error.message;
      p.setAttribute("role", "alert");
      results.append(p);
    }
  }

  add.addEventListener("click", addEntry);
  run.addEventListener("click", compare);
  clear.addEventListener("click", () => {
    rows.replaceChildren(entry(1), entry(2));
    results.replaceChildren();
    const p = document.createElement("p");
    p.textContent = "Comparison reset. Add two products to begin again.";
    results.append(p);
    updateControls();
  });

  rows.append(entry(1), entry(2));
  updateControls();
})();
