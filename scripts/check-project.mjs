import { readFileSync, readdirSync } from "node:fs";
import { Script } from "node:vm";
import assert from "node:assert/strict";

function parseJsonc(source, filename) {
  let cleaned = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inString) {
      cleaned += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      cleaned += ch;
    } else if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i++;
      cleaned += "\n";
    } else if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i++;
    } else {
      cleaned += ch;
    }
  }

  let result = "";
  inString = false;
  escaped = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      result += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      result += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (/\s/.test(cleaned[j] || "")) j++;
      if (cleaned[j] === "}" || cleaned[j] === "]") continue;
    }
    result += ch;
  }
  try {
    return JSON.parse(result);
  } catch (error) {
    throw new Error(filename + " is not valid JSONC: " + error.message);
  }
}

function checkInlineScripts(path) {
  const html = readFileSync(path, "utf8");
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (const [, attrs, code] of blocks) {
    if (/application\/(?:ld\+)?json/i.test(attrs)) continue;
    new Script(code, { filename: path + " inline script " + (checked + 1) });
    checked++;
  }
  console.log("PASS " + path + ": " + checked + " inline JavaScript block(s)");
}

const worker = readFileSync("worker.js", "utf8").replace(/\bexport\s+default\s+/, "const __worker = ");
new Script(worker, { filename: "worker.js" });
console.log("PASS worker.js: JavaScript syntax");

checkInlineScripts("index.html");
checkInlineScripts("admin.html");

const storefront = readFileSync("index.html", "utf8");
assert.ok(!/(?<!\\$)\\$\\([^)]*\\)\\s*\\.forEach\\s*\\(/.test(storefront), "Single-element $() queries must not call forEach; use $() for querySelectorAll");
assert.ok(/\\$\\$\\("dialog"\\)\\.forEach/.test(storefront), "Dialog close handlers must bind to every dialog");
for (const [snippet, description] of [
  ["next>10", "Cart additions must respect the server's 10-item line limit"],
  ["l.qty<=10", "Restored cart lines above the checkout limit must be blocked"],
  ["Math.min(stock,10)", "Cart quantity controls must stop at the checkout limit"],
  ["Maximum 10 items per product and size", "The cart must explain the per-line checkout limit"],
  ['document.addEventListener("click",e=>{', "Dialog close delegation must remain present"],
  ['dialog [data-close]', "Dynamically rendered dialog close controls must be delegated"]
]) {
  assert.ok(storefront.includes(snippet), description);
}
console.log("PASS storefront contracts: checkout quantity limit and dialog close delegation");

const config = parseJsonc(readFileSync("wrangler.jsonc", "utf8"), "wrangler.jsonc");
const migrationConfig = parseJsonc(
  readFileSync("wrangler.preview-migrations.jsonc", "utf8"),
  "wrangler.preview-migrations.jsonc"
);
const productionDb = config.d1_databases?.find(db => db.binding === "DB");
const previewDb = config.previews?.d1_databases?.find(db => db.binding === "DB");
const migrationDb = migrationConfig.d1_databases?.find(db => db.binding === "PREVIEW_DB");

assert.ok(productionDb?.database_id, "Production D1 binding is missing");
assert.ok(previewDb?.database_id, "Preview D1 binding is missing");
assert.notEqual(productionDb.database_id, previewDb.database_id, "Preview must not share the production D1 database");
assert.equal(previewDb.database_id, migrationDb?.database_id, "Preview binding and migration config must target the same D1 database");
assert.equal(previewDb.database_name, migrationDb?.database_name, "Preview binding and migration config database names must match");
assert.equal(migrationDb?.migrations_dir, "migrations", "Preview migration directory must be explicit");
console.log("PASS Wrangler configs: isolated Preview D1 and migration target match");

const migrations = readdirSync("migrations").filter(name => /^\d+_.+\.sql$/.test(name)).sort();
assert.ok(migrations.length >= 2, "Expected storefront migrations were not found");
for (const required of ["0002_store_orders.sql", "0003_product_inventory.sql"]) {
  assert.ok(migrations.includes(required), "Missing migration: " + required);
  readFileSync("migrations/" + required, "utf8");
}
console.log("PASS D1 migrations: " + migrations.join(", "));

const ignore = readFileSync(".assetsignore", "utf8");
for (const entry of ["node_modules/", ".github/", "scripts/", "migrations/", "package.json", "wrangler*.jsonc", "*.sql"]) {
  assert.ok(ignore.split(/\r?\n/).includes(entry), "Static asset ignore rule missing: " + entry);
}
console.log("PASS asset exclusions: build files and database migrations are not published as site assets");
