#!/usr/bin/env node
/**
 * Run the official Open Agentic Web conformance checker against both local sites.
 *
 *   npm run conformance
 *   npm run conformance -- --scripted-only
 *
 * Needs the official repo at reference/agentic-web (gitignored):
 *   git clone https://github.com/cognizant-ai-labs/agentic-web reference/agentic-web
 *
 * The script starts the local two-origin server when it is not already running.
 * It writes the full outputs to docs/conformance-a.txt and docs/conformance-b.txt.
 * Set CONFORMANCE_CHROME to pass --chrome <path> to the checker.
 * Without a real Otari key, the checker skips its live model request; this is
 * reported as INFO, not as a failure.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECKER = path.join(ROOT, "reference/agentic-web/conformance/check_site.mjs");
const SITES = [
  { name: "a", label: "Site A (student)", url: "http://127.0.0.1:8080/" },
  { name: "b", label: "Site B (sample peer)", url: "http://localhost:8081/" },
];

if (!existsSync(CHECKER)) {
  console.error("The official conformance checker is missing.");
  console.error("Clone the official repo first:");
  console.error("  git clone https://github.com/cognizant-ai-labs/agentic-web reference/agentic-web");
  process.exit(1);
}

async function healthy(url) {
  try {
    const response = await fetch(new URL("__health", url), { signal: AbortSignal.timeout(800) });
    return response.ok;
  } catch {
    return false;
  }
}

async function serversReady() {
  const checks = await Promise.all(SITES.map((site) => healthy(site.url)));
  return checks.every(Boolean);
}

async function waitForServers(timeoutMs = 8000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await serversReady()) return true;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return false;
}

let server = null;
const alreadyRunning = await serversReady();
if (!alreadyRunning) {
  server = spawn(process.execPath, [path.join(ROOT, "scripts/serve.mjs")], { cwd: ROOT, stdio: "ignore" });
  if (!(await waitForServers())) {
    console.error("Could not start the local server on ports 8080 and 8081.");
    console.error("Run npm run serve in another terminal and try again.");
    if (server) server.kill("SIGTERM");
    process.exit(1);
  }
}

const extraArgs = process.argv.slice(2);
const chrome = process.env.CONFORMANCE_CHROME;
let failed = 0;
mkdirSync(path.join(ROOT, "docs"), { recursive: true });

for (const site of SITES) {
  const args = [CHECKER, site.url, "--local-site", ...(chrome ? ["--chrome", chrome] : []), ...extraArgs];
  console.log(`\n== Official conformance: ${site.label} (${site.url}) ==`);
  const result = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", env: process.env, maxBuffer: 16 * 1024 * 1024 });
  const output = `${result.stdout || ""}${result.stderr || ""}`;
  const target = path.join(ROOT, "docs", `conformance-${site.name}.txt`);
  writeFileSync(target, output);
  if (result.error) {
    console.error(result.error.message);
    failed += 1;
    continue;
  }
  for (const line of output.split("\n")) {
    if (/^(FAIL|WARN|REVIEW)/.test(line)) console.log(line);
  }
  const resultLine = output.split("\n").find((line) => line.startsWith("Result:")) || "No Result line was printed.";
  console.log(resultLine);
  console.log(`Full output: docs/conformance-${site.name}.txt`);
  if (result.status !== 0 || /^FAIL/m.test(output)) failed += 1;
}

if (server) {
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1500))]);
  if (server.exitCode === null) server.kill("SIGKILL");
}

console.log(`\nConformance run: ${failed === 0 ? "PASS" : "FAIL"} for ${SITES.length - failed}/${SITES.length} sites.`);
if (failed === 0 && !chrome) {
  console.log("If Chrome was not found, install it or rerun with CONFORMANCE_CHROME=/path/to/chrome npm run conformance.");
}
process.exit(failed === 0 ? 0 : 1);
