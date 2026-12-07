/* DESI OFFICIALS — DO New-Generation Shopping Experiences
 * Integrates with the existing hash-routed store. No fake products, payments,
 * stock, member privileges or seller data are created by this layer.
 */
(() => {
  "use strict";

  const app = document.getElementById("app");
  if (!app) return;

  const MOODS = [
    { id: "street", label: "STREET", title: "Move your way.", terms: ["street", "hoodie", "tee", "jogger", "oversize", "urban"], copy: "Street-led pieces from the live DO catalogue." },
    { id: "minimal", label: "MINIMAL", title: "Less, with intent.", terms: ["minimal", "shirt", "basic", "essential", "classic"], copy: "Clean, versatile pieces from available collections." },
    { id: "sport", label: "ACTIVE", title: "Made to move.", terms: ["sport", "active", "track", "jogger", "performance"], copy: "Explore active-inspired pieces currently listed." },
    { id: "heritage", label: "DESI EDIT", title: "Rooted. Reimagined.", terms: ["desi", "heritage", "traditional", "ethnic", "jaipur"], copy: "Discover the Desi side of the DO catalogue." },
    { id: "future", label: "FUTURE", title: "Own the next drop.", terms: ["unique", "limited", "one of one", "future"], copy: "Find exclusive and limited DO releases." }
  ];

  const slug = value => String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function categoryLinks() {
    return [...app.querySelectorAll(".do-discovery .category-tile")]
      .map(link => ({ label: link.querySelector("b")?.textContent?.trim() || "", href: link.getAttribute("href") || "" }))
      .filter(item => item.label && !["shop all", "lookbook"].includes(item.label.toLowerCase()));
  }

  function categoryForMood(mood, categories) {
    if (mood.id === "future") {
      return categories.find(item => /unique/i.test(item.label)) || { label: "All pieces", href: "#/shop" };
    }
    const found = categories.find(item => mood.terms.some(term => item.label.toLowerCase().includes(term)));
    return found || { label: "All pieces", href: "#/shop" };
  }

  function buildDiscovery() {
    const section = make("section", "do-era-discovery");
    section.id = "do-era-experiences";
    section.setAttribute("aria-labelledby", "do-era-title");

    const header = make("div", "do-era-heading");
    const intro = make("div");
    intro.append(make("p", "eyebrow", "DO DISCOVERY · YOUR FREQUENCY"));
    const h2 = make("h2", "", "Find your DO.");
    h2.id = "do-era-title";
    intro.append(h2, make("p", "do-era-intro", "Start with a mood. Explore the collections that are actually available in the store."));
    header.append(intro, make("span", "do-era-index", "01 / DISCOVER"));
    section.append(header);

    const picker = make("div", "do-mood-picker");
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", "Choose a shopping mood");
    const details = make("div", "do-mood-detail");
    const copy = make("div", "do-mood-copy");
    const title = make("h3", "", "Move your way.");
    const description = make("p", "", MOODS[0].copy);
    const status = make("p", "do-mood-status", "Choose a frequency to explore a matching live collection.");
    copy.append(make("span", "do-mood-kicker", "YOUR MOOD / YOUR EDIT"), title, description, status);
    const cta = make("a", "do-era-cta", "EXPLORE COLLECTION ↗");
    cta.href = "#/shop";
    details.append(copy, cta);

    const categories = categoryLinks();
    MOODS.forEach((mood, index) => {
      const button = make("button", "do-mood-option" + (index === 0 ? " is-active" : ""), mood.label);
      button.type = "button";
      button.dataset.mood = mood.id;
      button.setAttribute("aria-pressed", String(index === 0));
      button.addEventListener("click", () => {
        const target = categoryForMood(mood, categories);
        picker.querySelectorAll("button").forEach(item => {
          const active = item === button;
          item.classList.toggle("is-active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        title.textContent = mood.title;
        description.textContent = mood.copy;
        cta.href = target.href;
        cta.textContent = target.label.toUpperCase() === "ALL PIECES" ? "EXPLORE ALL PIECES ↗" : "EXPLORE " + target.label.toUpperCase() + " ↗";
        status.textContent = target.label === "All pieces"
          ? "No dedicated category is live for this mood yet. Browse all current pieces."
          : "Your route: " + target.label + ". Only published store listings are shown.";
      });
      picker.append(button);
    });
    section.append(picker, details);
    return section;
  }


  function buildDOCompass() {
    const section = make("section", "do-compass");
    section.setAttribute("aria-labelledby", "do-compass-title");
    const head = make("div", "do-compass-head");
    const intro = make("div");
    intro.append(make("p", "eyebrow", "DO / ROUTE COMPOSER"));
    const title = make("h2", "", "Your route. Your rules.");
    title.id = "do-compass-title";
    intro.append(title, make("p", "do-compass-intro", "Shape a real shop search around what you want. The Compass only uses current DO catalogue filters — no account, tracking or personal details."));
    head.append(intro, make("span", "do-compass-index", "02 / COMPOSE"));
    section.append(head);

    const form = make("form", "do-compass-form");
    const collectionField = make("div", "do-compass-field");
    const collectionLabel = make("label", "", "01 — COLLECTION");
    collectionLabel.htmlFor = "doCompassCollection";
    const collection = make("select");
    collection.id = "doCompassCollection";
    collection.name = "collection";
    const all = make("option", "", "All live collections");
    all.value = "all";
    collection.append(all);
    categoryLinks().forEach(item => {
      const params = new URLSearchParams((item.href.split("?")[1] || "").split("#")[0]);
      const value = params.get("c") || slug(item.label);
      if (!value || [...collection.options].some(option => option.value === value)) return;
      const option = make("option", "", item.label);
      option.value = value;
      collection.append(option);
    });
    collectionField.append(collectionLabel, collection);

    const budgetField = make("div", "do-compass-field");
    const budgetLabel = make("label", "", "02 — YOUR PRICE RANGE (₹)");
    budgetLabel.htmlFor = "doCompassMin";
    const budget = make("div", "do-compass-budget");
    const min = make("input");
    min.id = "doCompassMin";
    min.name = "min";
    min.type = "number";
    min.min = "0";
    min.step = "50";
    min.inputMode = "numeric";
    min.placeholder = "From ₹";
    min.setAttribute("aria-label", "Minimum price in rupees");
    const max = make("input");
    max.id = "doCompassMax";
    max.name = "max";
    max.type = "number";
    max.min = "0";
    max.step = "50";
    max.inputMode = "numeric";
    max.placeholder = "Up to ₹";
    max.setAttribute("aria-label", "Maximum price in rupees");
    budget.append(min, max);
    budgetField.append(budgetLabel, budget);

    const sellerField = make("div", "do-compass-field");
    const sellerLabel = make("label", "", "03 — WHO DO YOU WANT TO SHOP FROM?");
    sellerLabel.htmlFor = "doCompassSeller";
    const seller = make("select");
    seller.id = "doCompassSeller";
    seller.name = "source";
    [["all", "DO + independent sellers"], ["do", "DO originals"], ["sellers", "Independent sellers"]].forEach(([value, label]) => {
      const option = make("option", "", label);
      option.value = value;
      seller.append(option);
    });
    sellerField.append(sellerLabel, seller);

    const availability = make("label", "do-compass-stock");
    const stock = make("input");
    stock.type = "checkbox";
    stock.name = "availability";
    stock.value = "stock";
    const stockCopy = make("span", "", "Only show pieces currently marked in stock");
    availability.append(stock, stockCopy);

    const actions = make("div", "do-compass-actions");
    const submit = make("button", "do-compass-submit", "BUILD MY ROUTE ↗");
    submit.type = "submit";
    const reset = make("button", "do-compass-reset", "RESET");
    reset.type = "reset";
    const status = make("p", "do-compass-status", "Nothing is saved. Filters apply only when you open the shop.");
    status.setAttribute("role", "status");
    actions.append(submit, reset);
    form.append(collectionField, budgetField, sellerField, availability, actions, status);

    form.addEventListener("submit", event => {
      event.preventDefault();
      const lower = min.value.trim() ? Number(min.value) : 0;
      const upper = max.value.trim() ? Number(max.value) : 0;
      if ((lower && lower < 0) || (upper && upper < 0) || (lower && upper && lower > upper)) {
        status.textContent = "Check the price range: the minimum must not be higher than the maximum.";
        (lower && upper && lower > upper ? max : min).focus();
        return;
      }
      const params = new URLSearchParams();
      if (collection.value !== "all") params.set("c", collection.value);
      if (lower) params.set("min", String(Math.floor(lower)));
      if (upper) params.set("max", String(Math.floor(upper)));
      if (seller.value !== "all") params.set("source", seller.value);
      if (stock.checked) params.set("availability", "stock");
      params.set("s", "new");
      status.textContent = "Your DO route is ready. Opening the live shop with these filters.";
      location.hash = "#/shop" + (params.toString() ? "?" + params.toString() : "");
    });
    form.addEventListener("reset", () => {
      status.textContent = "Compass reset. Choose a new route.";
    });
    section.append(form);
    return section;
  }

  function buildExperienceHub() {
    const section = make("section", "do-era-hub");
    section.setAttribute("aria-label", "DO shopping experiences");
    const head = make("div", "do-era-hub-head");
    head.append(make("p", "eyebrow", "MORE THAN A STORE"), make("h2", "", "Enter the DO world."));
    section.append(head);

    const grid = make("div", "do-era-feature-grid");
    const features = [
      { number: "03", tag: "CREATE", title: "Custom Studio", copy: "Design a personal garment concept with your DO account.", href: "/custom-studio.html", action: "CREATE YOUR DESIGN ↗", className: "studio" },
      { number: "04", tag: "LIMITED RELEASES", title: "Drop Radar", copy: "Track the Unique DO collection and discover limited releases listed by DO.", href: "#/shop?c=unique-do", action: "VIEW UNIQUE DO ↗", className: "radar" },
      { number: "05", tag: "YOUR IDENTITY", title: "DO ID Passport", copy: "Open your account for orders, saved pieces and available membership options.", href: "#/account", action: "OPEN MY DO ID ↗", className: "passport" },
      { number: "06", tag: "INDEPENDENT CREATORS", title: "Creator Market", copy: "Discover independent seller listings or learn how to open a store on DO.", href: "#/shop?source=sellers", action: "DISCOVER SELLERS ↗", className: "market" }
    ];

    features.forEach(feature => {
      const card = make("article", "do-era-feature do-era-" + feature.className);
      card.append(make("span", "do-era-number", feature.number), make("p", "do-era-tag", feature.tag), make("h3", "", feature.title), make("p", "do-era-feature-copy", feature.copy));
      const link = make("a", "do-era-feature-link", feature.action);
      link.href = feature.href;
      card.append(link);
      if (feature.className === "market") {
        const seller = make("a", "do-era-secondary-link", "BECOME A DO SELLER ↗");
        seller.href = "/seller.html";
        card.append(seller);
      }
      grid.append(card);
    });
    section.append(grid);
    return section;
  }

  function enhanceHome() {
    const discovery = app.querySelector(".do-discovery");
    if (!discovery || app.querySelector("#do-era-experiences")) return;
    const mood = buildDiscovery();
    const compass = buildDOCompass();
    const hub = buildExperienceHub();
    discovery.insertAdjacentElement("afterend", mood);
    mood.insertAdjacentElement("afterend", compass);
    compass.insertAdjacentElement("afterend", hub);
  }

  const observer = new MutationObserver(() => enhanceHome());
  observer.observe(app, { childList: true, subtree: true });
  enhanceHome();
})();
