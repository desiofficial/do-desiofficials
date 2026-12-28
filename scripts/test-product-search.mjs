import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const source = readFileSync(new URL("../assets/js/product-search.js", import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox);
const search = sandbox.window.DOProductSearch;
assert.ok(search, "search helper exports its API");
assert.equal(search.normalize("  Premium   HÓODIE! "), "premium hoodie");
const products = [
  { id: "1", name: "Premium Hoodie", category: "Hoodies", description: "Heavy cotton streetwear", sellerName: "North Label" },
  { id: "2", name: "Cargo Joggers", category: "Bottoms", description: "Utility trousers" },
  { id: "3", name: "Graphic Tee", category: "T-shirts", description: "Cotton graphic shirt" }
];
assert.equal(search.rank(products, "hoodie")[0].id, "1");
assert.equal(search.rank(products, "hoodi")[0].id, "1", "one-character omission is tolerated for longer tokens");
assert.equal(search.rank(products, "north label")[0].id, "1", "seller names are searchable");
assert.equal(search.rank(products, "utility")[0].id, "2", "descriptions are searchable");
assert.equal(search.rank(products, "joggers")[0].id, "2");
assert.equal(search.rank(products, "zzzzunknown").length, 0, "unrelated terms do not produce false positives");
assert.equal(search.score(products[2], "tee"), 0, "short terms are not typo-expanded");
assert.equal(search.rank(products, "premium hoodie")[0].id, "1", "exact phrase receives a relevance boost");
console.log("PASS DO product discovery: normalization, typo tolerance, seller/description search and relevance ranking");
