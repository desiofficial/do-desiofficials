import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const configPath = "wrangler.preview-migrations.jsonc";
const forbiddenConfig = "wrangler.jsonc";
const expectedDatabase = "do-desiofficials-test";
if (process.argv.includes(forbiddenConfig) || process.argv.includes("--config=wrangler.jsonc")) {
  throw new Error("SAFETY STOP: Preview seed refuses production wrangler.jsonc.");
}
const config = readFileSync(configPath, "utf8");
const name = config.match(/"database_name"\s*:\s*"([^"]+)"/)?.[1];
const id = config.match(/"database_id"\s*:\s*"([^"]+)"/)?.[1];
if (name !== expectedDatabase || !id || config.includes('"database_name": "do-desiofficials-db"')) {
  throw new Error("SAFETY STOP: Preview config must target only do-desiofficials-test.");
}
if (process.argv.slice(2).some(arg => arg.includes("wrangler.jsonc"))) {
  throw new Error("SAFETY STOP: production config is forbidden.");
}
console.log("Safety check passed: seeding Preview database " + expectedDatabase);
const result = spawnSync("npx", [
  "wrangler", "d1", "execute", expectedDatabase, "--remote",
  "--config", configPath, "--file", "seed-preview.sql"
], { stdio: "inherit", shell: process.platform === "win32" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
