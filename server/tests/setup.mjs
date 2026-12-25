/**
 * Loaded before every test file (see "test" in package.json). Tests must never
 * reach a real service or database, whatever the developer's .env holds. A
 * variable set to nothing here wins over the file.
 */
import { readFileSync } from "node:fs";

const example = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
for (const [, name] of example.matchAll(/^(?:# )?([A-Z][A-Z0-9_]+)=/gm)) process.env[name] = "";
process.env.DATABASE = "mongodb://unused.invalid/plancrest";
