/* DO product discovery — deterministic, offline search with typo tolerance. */
(function (root) {
  "use strict";
  function normalize(value) {
    return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }
  function distanceAtMostOne(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a === b) return true;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
    if (i < a.length || j < b.length) edits++;
    return edits <= 1;
  }
  function tokenScore(token, field, weight) {
    if (!field) return 0;
    const words = field.split(" ");
    if (words.includes(token)) return weight;
    if (words.some(word => word.startsWith(token) && token.length >= 2)) return weight * 0.82;
    if (field.includes(token) && token.length >= 3) return weight * 0.68;
    if (token.length >= 4 && words.some(word => distanceAtMostOne(token, word))) return weight * 0.55;
    return 0;
  }
  function score(product, query) {
    const q = normalize(query);
    if (!q) return 0;
    const tokens = q.split(" ").filter(Boolean);
    const fields = [
      [normalize(product?.name), 12],
      [normalize(product?.category), 8],
      [normalize(product?.sellerName), 7],
      [normalize(product?.description), 3]
    ];
    let total = 0;
    for (const token of tokens) {
      let best = 0;
      for (const [field, weight] of fields) best = Math.max(best, tokenScore(token, field, weight));
      if (!best) return 0;
      total += best;
    }
    const name = normalize(product?.name);
    if (name === q) total += 18;
    else if (name.includes(q)) total += 10;
    return total;
  }
  function rank(products, query) {
    return products.map((product, index) => ({ product, index, score: score(product, query) }))
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(item => item.product);
  }
  root.DOProductSearch = Object.freeze({ normalize, score, rank });
})(typeof window !== "undefined" ? window : globalThis);
