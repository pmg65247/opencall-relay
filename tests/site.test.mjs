import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CARD_FIELDS, planningEnd } from "../site-b/relay/peer-agent.js";
import { readPublishedPeer } from "../relay/student-agent.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = JSON.parse(readFileSync(path.join(ROOT, "site-b/data/peer.json"), "utf8"));

test("the peer data has one verified call, a labeled sample peer, and a 10-field card", () => {
  assert.equal(DATA.schema, "teampact-peer/1");
  assert.equal(DATA.checked_on, "2026-12-25");
  assert.equal(DATA.peer.label, "sample_peer");
  assert.equal(DATA.peer.display_name, "Sample peer page");
  assert.match(DATA.peer.note, /not a real student/i);
  assert.equal(DATA.peer.is_adult, true);
  assert.equal(DATA.peer.students_only, true);
  assert.equal(DATA.peer.team_max, 3);
  assert.equal(DATA.peer.min_hours, 8);
  assert.deepEqual(Object.keys(DATA.peer.card).sort(), [...CARD_FIELDS].sort());
  assert.equal(Object.keys(DATA.peer.card).length, 10);
  assert.equal(DATA.call.id, "cognizant-open-agentic-web");
  assert.equal(DATA.call.name, "Open Agentic Web Challenge");
  assert.equal(DATA.call.organizer, "Cognizant AI Lab");
  assert.equal(DATA.call.deadline, "2027-01-11T08:00:00-08:00");
  assert.equal(DATA.call.deadline_label, "Jan 11, 2027, 8:00 am PT");
  assert.equal(DATA.call.verified_on, DATA.checked_on);
  assert.ok(Date.parse(DATA.call.deadline) > planningEnd(DATA.checked_on));
  assert.match(DATA.call.url, /^https:\/\/cognizant-agenticweb\.devpost\.com\//);
  assert.match(DATA.call.rules_url, /^https:\/\/cognizant-agenticweb\.devpost\.com\/rules/);
  assert.ok(Array.isArray(DATA.call.submission) && DATA.call.submission.length >= 3);
  assert.ok(DATA.peer.card.team_size <= DATA.peer.team_max);
  assert.ok(DATA.peer.card.weekly_hours >= DATA.peer.min_hours);
  for (const token of ["cognizant-open-agentic-web", "sample_peer", "teampact-peer/1"]) {
    assert.match(JSON.stringify(DATA), new RegExp(token));
  }
  assert.equal(DATA.peer.card.name, undefined);
  assert.equal(DATA.peer.card.email, undefined);
});

test("both sites publish valid, same-origin spec manifests and resolved networks", () => {
  for (const site of [
    { dir: ROOT, networkName: "student_agent", role: "student_pact_agent", module: "./relay/student-agent.js" },
    { dir: path.join(ROOT, "site-b"), networkName: "peer_agent", role: "peer_pact_agent", module: "./relay/peer-agent.js" },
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
    assert.equal(relay.protocol, "teampact/1");
    assert.equal(relay.role, site.role);
    assert.equal(relay.module, site.module);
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
  const peerManifest = JSON.parse(readFileSync(path.join(ROOT, "site-b/agent-manifest.json"), "utf8"));
  assert.equal(peerManifest.relay_agent.transport, "peer-module-over-http");
  assert.ok(existsSync(path.join(ROOT, "site-b/data/peer.json")));
  assert.equal(existsSync(path.join(ROOT, "site-b/data/calls.json")), false, "the old calls directory is gone");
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
  const peerHtml = readFileSync(path.join(ROOT, "site-b/index.html"), "utf8");
  assert.match(peerHtml, /href="\.\/data\/peer\.json"/);
  assert.match(peerHtml, /href="\.\/agent-manifest\.json"/);
  assert.match(peerHtml, /not a real student/i);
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

test("the two-origin server serves both sites with CORS and the student relay can read the peer over HTTP", async () => {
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

    const peerResponse = await fetch(`http://127.0.0.1:${bPort}/data/peer.json`, {
      headers: { Origin: "http://127.0.0.1:8080" },
    });
    assert.equal(peerResponse.status, 200);
    assert.equal(peerResponse.headers.get("access-control-allow-origin"), "*");
    assert.equal((await peerResponse.json()).peer.label, "sample_peer");

    const options = await fetch(`http://127.0.0.1:${bPort}/agent-manifest.json`, { method: "OPTIONS" });
    assert.equal(options.status, 204);
    assert.match(options.headers.get("access-control-allow-methods"), /GET/);

    const published = await readPublishedPeer(`http://127.0.0.1:${bPort}/`);
    assert.equal(published.origin, `http://127.0.0.1:${bPort}`);
    assert.equal(published.network.name, "peer_agent");
    assert.equal(published.manifest.relay_agent.protocol, "teampact/1");
    const moduleText = await (await fetch(published.moduleUrl)).text();
    assert.match(moduleText, /export function createPeerAgent/);
    assert.equal((await (await fetch(published.dataUrl)).json()).peer.card.team_size, 3);

    assert.equal((await fetch(`http://127.0.0.1:${bPort}/does-not-exist.json`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${bPort}/data/calls.json`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${bPort}/%2e%2e%2f%2e%2e%2fpackage.json`)).status, 403);
  } finally {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1500))]);
    if (child.exitCode === null) child.kill("SIGKILL");
  }
});
