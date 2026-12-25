#!/usr/bin/env node
/** Run the fast local checks: data validation, then all Node tests. */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(label, args) {
  console.log(`\n== ${label} ==`);
  const result = spawnSync(process.execPath, args, { cwd: ROOT, stdio: "inherit" });
  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

let status = run("Call data check", ["scripts/verify-data.mjs"]);
const testFiles = readdirSync(path.join(ROOT, "tests"))
  .filter((name) => name.endsWith(".test.mjs"))
  .sort()
  .map((name) => path.join("tests", name));
const tests = run("Node tests", ["--test", ...testFiles]);
if (tests !== 0) status = tests;

console.log(`\nLocal checks: ${status === 0 ? "PASS" : "FAIL"}`);
process.exit(status);
