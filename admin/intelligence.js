(() => {
  "use strict";
  const tab = document.querySelector('[data-tab="intelligence"]');
  const refresh = document.getElementById("refreshIntelligence");
  const statsBox = document.getElementById("intelligenceStats");
  const trendBox = document.getElementById("intelligenceTrend");
  const productsBox = document.getElementById("intelligenceTopProducts");
  const generatedBox = document.getElementById("intelligenceGenerated");
  if (!tab || !refresh || !statsBox || !trendBox || !productsBox || !generatedBox) return;

  const number = value => Number(value || 0).toLocaleString("en-IN");
  const money = value => "₹" + Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function render(data) {
    const o = data.orders || {}, stock = data.inventory || {}, p = data.products || {};
    const cards = [
      ["Verified revenue", money(o.verified_revenue)],
      ["Paid orders", number(o.paid_orders)],
      ["Payment reviews", number(o.payment_reviews)],
      ["Cancelled orders", number(o.cancelled_orders)],
      ["Low-stock sizes", number(stock.low_stock_variants)],
      ["Out-of-stock sizes", number(stock.out_of_stock_variants)],
      ["Live products", number(p.live_products)]
    ];
    statsBox.innerHTML = cards.map(([label, value]) =>
      '<article class="stat"><small>' + safe(label) + '</small><strong>' + safe(value) + '</strong></article>'
    ).join("");

    const days = Array.isArray(data.recent_sales) ? data.recent_sales : [];
    if (!days.length) {
      trendBox.innerHTML = '<p class="empty">No verified sales recorded in the last 14 days.</p>';
    } else {
      const peak = Math.max(1, ...days.map(day => Number(day.revenue || 0)));
      trendBox.innerHTML = '<div style="display:flex;align-items:flex-end;gap:8px;min-height:170px;overflow-x:auto;padding:12px 4px 4px">' +
        days.map(day => {
          const amount = Number(day.revenue || 0);
          const height = Math.max(3, Math.round(amount / peak * 125));
          const label = String(day.day || "").slice(5);
          return '<div title="' + safe(day.day) + ': ' + safe(money(amount)) + '" style="min-width:34px;flex:1;text-align:center">' +
            '<div style="height:130px;display:flex;align-items:flex-end;justify-content:center"><div style="height:' + height + 'px;width:100%;max-width:28px;background:var(--acc);border-radius:3px 3px 0 0"></div></div>' +
            '<small class="muted">' + safe(label) + '</small></div>';
        }).join("") + '</div><p class="muted" style="font-size:11px;margin:8px 0 0">Bars show verified revenue by day. Days without recorded sales are omitted.</p>';
    }

    const top = Array.isArray(data.top_products) ? data.top_products : [];
    if (!top.length) {
      productsBox.innerHTML = '<p class="empty">No verified product sales recorded yet.</p>';
    } else {
      productsBox.innerHTML = '<div class="list">' + top.map((item, index) =>
        '<article class="item"><div><h3>' + (index + 1) + '. ' + safe(item.product_name || item.product_code || "Product") +
        '</h3><p>' + safe(number(item.units_sold)) + ' units sold</p></div><strong class="price">' +
        safe(money(item.revenue)) + '</strong></article>'
      ).join("") + '</div>';
    }
    generatedBox.textContent = "Updated " + new Date(data.generated_at || Date.now()).toLocaleString("en-IN") +
      ". Revenue counts paid, non-cancelled orders only.";
  }

  async function load() {
    refresh.disabled = true;
    refresh.textContent = "Refreshing…";
    generatedBox.textContent = "Loading verified business data…";
    try {
      const response = await fetch("/api/admin/intelligence", {
        method: "GET", credentials: "same-origin",
        headers: { "Accept": "application/json" }, cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load business intelligence.");
      render(data);
    } catch (error) {
      generatedBox.textContent = error.message || "Business intelligence could not be loaded.";
    } finally {
      refresh.disabled = false;
      refresh.textContent = "Refresh intelligence";
    }
  }
  tab.addEventListener("click", load);
  refresh.addEventListener("click", load);
})();
