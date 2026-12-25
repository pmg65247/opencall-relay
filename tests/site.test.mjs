import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planningEnd } from "../site-b/relay/directory-agent.js";
import { readPublishedDirectory } from "../relay/student-agent.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = JSON.parse(readFileSync(path.join(ROOT, "site-b/data/calls.json"), "utf8"));
const EXPECTED_DEADLINES = {
  "cognizant-open-agentic-web": "2027-01-11T08:00:00-08:00",
  "aws-amplify-your-ideas": "2027-01-15T23:59:00-08:00",
  "twilio-voice-ai": "2027-01-25T17:00:00-08:00",
  "cloud9-jetbrains": "2027-01-12T11:00:00-08:00",
  "pico-space-program": "2027-02-01T12:00:00-08:00",
  "hack-nation-global-ai": "2027-02-28T09:00:00-05:00",
  "future-agi-hacks": "2027-01-07T23:59:00+05:30",
  "callin-voice-ai": "2027-01-10T18:00:00+01:00",
  "syntaxhacks-2026": "2027-01-17T17:00:00-05:00",
  "mindcase-break-the-feed": "2027-01-17T23:59:00-08:00",
};

test("the calls file has the ten verified listings and exact checked deadlines", () => {
  assert.equal(DATA.schema, "opencall-directory/1");
  assert.equal(DATA.checked_on, "2026-12-25");
  assert.equal(DATA.calls.length, 10);
  assert.deepEqual(DATA.calls.map((call) => call.id).sort(), Object.keys(EXPECTED_DEADLINES).sort());
  assert.equal(new Set(DATA.calls.map((call) => call.id)).size, 10);
  assert.match(DATA.effort_note, /estimate/i);
  for (const call of DATA.calls) {
    assert.equal(call.deadline, EXPECTED_DEADLINES[call.id], `${call.id} deadline`);
    assert.ok(Number.isFinite(Date.parse(call.deadline)), `${call.id} deadline parses`);
    assert.ok(Date.parse(call.deadline) > planningEnd(DATA.checked_on), `${call.id} is still open on the checked date`);
  }
  const mindcase = DATA.calls.find((call) => call.id === "mindcase-break-the-feed");
  assert.ok(mindcase.deadline.startsWith("2027-01-17"), "Mindcase uses the official Jan 17, 2027 deadline");
  const future = DATA.calls.find((call) => call.id === "future-agi-hacks");
  assert.ok(future.deadline.startsWith("2027-01-07"));
});

test("every call listing has the machine-readable facts a directory agent needs", () => {
  const labelIds = new Set(Object.keys(DATA.theme_labels));
  for (const call of DATA.calls) {
    for (const field of [
      "name", "organizer", "summary", "url", "rules_url", "deadline", "deadline_label",
      "prize", "prize_detail", "format", "format_note", "travel_support", "travel_note",
      "tools_note", "effort", "verified_on", "confidence", "notes",
    ]) {
      assert.equal(typeof call[field], "string", `${call.id}.${field} is a string`);
      assert.ok(call[field].trim().length > 0, `${call.id}.${field} is not empty`);
    }
    assert.match(call.url, /^https:\/\//, `${call.id} official URL is HTTPS`);
    assert.match(call.rules_url, /^https:\/\//, `${call.id} rules URL is HTTPS`);
    assert.ok(call.summary.length >= 40, `${call.id} has a useful summary`);
    assert.ok(call.eligibility && typeof call.eligibility === "object", `${call.id} has eligibility`);
    assert.equal(typeof call.eligibility.region_scope, "string", `${call.id} has a region scope`);
    assert.ok(call.eligibility.region_scope.length > 0);
    assert.ok(call.eligibility.min_age === null || Number.isFinite(call.eligibility.min_age), `${call.id} min_age is a number or null`);
    assert.ok(call.eligibility.team_max === null || Number.isFinite(call.eligibility.team_max), `${call.id} team_max is a number or null`);
    assert.ok(Array.isArray(call.themes) && call.themes.length > 0, `${call.id} has themes`);
    for (const theme of call.themes) {
      assert.ok(labelIds.has(theme), `${call.id} theme ${theme} has a display label`);
      assert.equal(typeof DATA.theme_labels[theme], "string");
    }
    assert.ok(Array.isArray(call.tools_required), `${call.id} tools_required is a list`);
    assert.ok(call.tools_required.every((tool) => typeof tool === "string" && tool.length > 0));
    assert.ok(Array.isArray(call.submission) && call.submission.length > 0, `${call.id} lists what to submit`);
    assert.ok(call.submission.every((item) => typeof item === "string" && item.length > 0));
    assert.ok(Array.isArray(call.pitch_outline), `${call.id} has a pitch outline list`);
    assert.equal(call.pitch_outline.length, 3, `${call.id} pitch outline has three steps`);
    assert.ok(call.pitch_outline.every((step) => typeof step === "string" && step.length > 10));
    assert.ok(Array.isArray(call.apply_checklist) && call.apply_checklist.length > 0, `${call.id} has an apply checklist`);
    assert.ok(Number.isFinite(call.effort_hours) && call.effort_hours > 0 && call.effort_hours <= 80, `${call.id} effort hours are sane`);
    assert.ok(["high", "medium"].includes(call.confidence), `${call.id} confidence is high or medium`);
    assert.equal(call.verified_on, DATA.checked_on, `${call.id} was checked on the snapshot date`);
    assert.equal(typeof call.prize_is_cash, "boolean", `${call.id} prize_is_cash is a boolean`);
    assert.ok(call.cash_prize_usd === null || Number.isFinite(call.cash_prize_usd), `${call.id} cash_prize_usd is a number or null`);
  }
});

test("both sites publish valid, same-origin spec manifests and resolved networks", () => {
  for (const site of [
    { dir: ROOT, networkName: "student_agent", role: "student_portfolio_agent" },
    { dir: path.join(ROOT, "site-b"), networkName: "directory_agent", role: "directory_agent" },
  ]) {
    const manifest = JSON.parse(readFileSync(path.join(site.dir, "agent-manifest.json"), "utf8"));
    assert.ok(Array.isArray(manifest.networks) && manifest.networks.length >= 1);
    const network = manifest.networks[0];
    assert.equal(network.name, site.networkName);
    assert.equal(network.front_man, site.networkName);
    assert.match(manifest.llm_router.base_url, /^https:\/\//);
    assert.ok(manifest.peer_policy && typeof manifest.peer_policy === "object");

    const networkPath = path.join(site.dir, network.hocon);
    assert.ok(existsSync(networkPath), `${site.networkName} network file exists`);
    const resolved = JSON.parse(readFileSync(networkPath, "utf8"));
    assert.ok(Array.isArray(resolved.tools), "network JSON is resolved data with a tools list");
    const agent = resolved.tools.find((item) => item.name === network.front_man);
    assert.ok(agent, "network defines its front agent");
    assert.equal(typeof agent.instructions, "string");
    assert.ok(agent.instructions.length > 50);
    assert.ok(Array.isArray(agent.tools) && agent.tools.length >= 1, "agent lists grounded tools");
    assert.equal(JSON.stringify(resolved).includes("${"), false, "no unresolved substitution");

    const relay = manifest.relay_agent;
    assert.equal(relay.protocol, "opencall-relay/1");
    assert.equal(relay.role, site.role);
    assert.ok(existsSync(path.join(site.dir, relay.module)), "relay module exists");
    for (const relative of [relay.module, ...(relay.data ? [relay.data] : []), ...(relay.policy ? [relay.policy] : [])]) {
      assert.ok(existsSync(path.join(site.dir, relative)), `${relative} exists`);
      assert.match(relative, /^\.\//, "published relay paths are relative to the same origin");
    }
    assert.ok(manifest.actions && Array.isArray(manifest.actions.agentTools) && manifest.actions.agentTools.length >= 1);
    assert.ok(existsSync(path.join(site.dir, manifest.actions.module)), "action module exists");
    assert.ok(existsSync(path.join(site.dir, "links.json")));
    const links = JSON.parse(readFileSync(path.join(site.dir, "links.json"), "utf8"));
    assert.equal(typeof links, "object");
  }
  const directoryManifest = JSON.parse(readFileSync(path.join(ROOT, "site-b/agent-manifest.json"), "utf8"));
  assert.equal(directoryManifest.relay_agent.transport, "peer-module-over-http");
  assert.ok(existsSync(path.join(ROOT, "site-b/data/calls.json")));
});

test("both HTML pages have unique ids and exactly one assistant mount", () => {
  for (const relative of ["index.html", "site-b/index.html"]) {
    const html = readFileSync(path.join(ROOT, relative), "utf8");
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    assert.deepEqual(duplicates, [], `${relative} has no duplicate ids`);
    assert.equal(ids.filter((id) => id === "assistant").length, 1, `${relative} has one assistant element`);
    assert.equal(ids.filter((id) => id === "assistant-section").length, 1, `${relative} has one assistant section`);
    assert.match(html, /<meta name="viewport"/);
    assert.match(html, /rel="icon"/);
    assert.match(html, /<html lang="en">/);
  }
  const directoryHtml = readFileSync(path.join(ROOT, "site-b/index.html"), "utf8");
  assert.match(directoryHtml, /href="\.\/data\/calls\.json"/);
  assert.match(directoryHtml, /href="\.\/agent-manifest\.json"/);
  const studentHtml = readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(studentHtml, /widget\/opencall-relay-consent\.css/);
  assert.match(readFileSync(path.join(ROOT, "app.js"), "utf8"), /widget\/opencall-relay-consent\.js/);
});

test("public site files contain no obvious API keys or private keys", () => {
  const skipDirs = new Set(["node_modules", ".git", "reference", "runtime", "screenshots", "docs", "tests", "scripts"]);
  const extensions = new Set([".js", ".mjs", ".json", ".html", ".css", ".hocon", ".svg"]);
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") && entry.name !== ".well-known") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        if (full === path.join(ROOT, "site-b", "runtime")) continue;
        walk(full);
      } else if (entry.isFile() && extensions.has(path.extname(entry.name))) {
        files.push(full);
      }
    }
  };
  walk(ROOT);
  assert.ok(files.length > 20, "the scan covers the published site files");
  const patterns = [
    /sk-[A-Za-z0-9_-]{20,}/,
    /AIza[0-9A-Za-z_-]{30,}/,
    /gh[pousr]_[A-Za-z0-9]{30,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /xox[baprs]-[A-Za-z0-9-]{20,}/,
    /AKIA[0-9A-Z]{16}/,
    /tvly-[A-Za-z0-9-]{20,}/,
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const pattern of patterns) {
      assert.equal(pattern.test(text), false, `${path.relative(ROOT, file)} matches secret pattern ${pattern}`);
    }
  }
});

async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitFor(url, timeoutMs = 8000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(800) });
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test("the two-origin server serves both sites with CORS and the student relay can read Site B over HTTP", async () => {
  const aPort = await freePort();
  const bPort = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, "scripts/serve.mjs"), "--a-port", String(aPort), "--b-port", String(bPort)], {
    cwd: ROOT,
    stdio: "ignore",
  });
  try {
    await waitFor(`http://127.0.0.1:${aPort}/__health`);
    await waitFor(`http://127.0.0.1:${bPort}/__health`);

    const manifestResponse = await fetch(`http://127.0.0.1:${aPort}/agent-manifest.json`, {
      headers: { Origin: "https://caller.example" },
    });
    assert.equal(manifestResponse.status, 200);
    assert.equal(manifestResponse.headers.get("access-control-allow-origin"), "*");
    assert.equal(manifestResponse.headers.get("cross-origin-resource-policy"), "cross-origin");
    assert.equal((await manifestResponse.json()).brand, "OpenCall Relay");

    const directoryResponse = await fetch(`http://127.0.0.1:${bPort}/data/calls.json`, {
      headers: { Origin: "http://127.0.0.1:8080" },
    });
    assert.equal(directoryResponse.status, 200);
    assert.equal(directoryResponse.headers.get("access-control-allow-origin"), "*");
    assert.equal((await directoryResponse.json()).calls.length, 10);

    const options = await fetch(`http://127.0.0.1:${bPort}/agent-manifest.json`, { method: "OPTIONS" });
    assert.equal(options.status, 204);
    assert.match(options.headers.get("access-control-allow-methods"), /GET/);

    const published = await readPublishedDirectory(`http://127.0.0.1:${bPort}/`);
    assert.equal(published.origin, `http://127.0.0.1:${bPort}`);
    assert.equal(published.network.name, "directory_agent");
    assert.equal(published.manifest.relay_agent.protocol, "opencall-relay/1");
    const moduleText = await (await fetch(published.moduleUrl)).text();
    assert.match(moduleText, /export function createDirectoryAgent/);
    assert.equal((await (await fetch(published.dataUrl)).json()).calls.length, 10);

    assert.equal((await fetch(`http://127.0.0.1:${bPort}/does-not-exist.json`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${bPort}/%2e%2e%2f%2e%2e%2fpackage.json`)).status, 403);
  } finally {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1500))]);
    if (child.exitCode === null) child.kill("SIGKILL");
  }
});
