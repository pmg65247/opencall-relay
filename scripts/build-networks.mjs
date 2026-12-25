#!/usr/bin/env node
/**
 * Rebuild both spec-shaped network files with the official builder.
 *
 * The official repository is a reference checkout, not vendored here:
 *   git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web.git reference/agentic-web
 *   npm run build:networks
 *
 * The generated network JSON, discovery files, and bridge are committed, so
 * this step is only needed after editing a .hocon file or a manifest.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const builder = path.join(ROOT, "reference", "agentic-web", "skills", "agentify-website", "scripts", "build_network.mjs");

if (!existsSync(builder)) {
  console.error("The official builder was not found.");
  console.error("Clone it first:");
  console.error("  git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web.git reference/agentic-web");
  process.exit(1);
}

const jobs = [
  { label: "Site A (student)", cwd: ROOT, hocon: "student_agent.hocon", manifest: "agent-manifest.json" },
  { label: "Site B (directory)", cwd: path.join(ROOT, "site-b"), hocon: "directory_agent.hocon", manifest: "agent-manifest.json" },
];

for (const job of jobs) {
  console.log(`\n=== ${job.label} ===`);
  const result = spawnSync(process.execPath, [builder, job.hocon, "--manifest", job.manifest], {
    cwd: job.cwd,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
console.log("\nBoth networks built. Run: npm run check:local");
