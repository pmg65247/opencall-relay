import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_PEER_URL,
  PEER_AGENT,
  PRIVATE_FIELDS_NEVER_SHARED,
  PROTOCOL,
  STUDENT_AGENT,
  assertPeerReply,
  buildStudentCard,
  checkLocalConstraints,
  defaultPeerUrl,
  fetchPublic,
  makeMessage,
  normalizePeerUrl,
  readPublishedPeer,
} from "../relay/student-agent.js";
import { CARD_FIELDS } from "../site-b/relay/peer-agent.js";
import { buildPactMarkdown } from "../app.js";

const MANIFEST_TEXT = readFileSync(new URL("../site-b/agent-manifest.json", import.meta.url), "utf8");
const NETWORK_TEXT = readFileSync(new URL("../site-b/peer_agent.network.json", import.meta.url), "utf8");
const BASE = "https://peer.example/opencall-directory/";

function cardFromProfile() {
  return buildStudentCard({
    themes: ["ai-agents", "web", "voice"],
    brings: ["javascript", "python", "github-pages", "agents"],
    needs: ["design", "research", "video"],
    role: "builder",
    teamSize: 4,
    weeklyHours: 15,
  });
}

test("buildStudentCard emits only the ten allowlisted fields and drops private input", () => {
  const card = buildStudentCard({
    name: "Private Name",
    email: "private@example.com",
    apiKey: "SECRET_MARKER_123",
    themes: ["ai-agents", "voice", "ai-agents"],
    brings: ["javascript", "javascript", "python"],
    needs: ["design", "design", "research"],
    role: "builder",
    teamSize: 4.9,
    weeklyHours: 15.7,
  });
  assert.deepEqual(Object.keys(card).sort(), [...CARD_FIELDS].sort());
  assert.equal(Object.keys(card).length, 10);
  assert.deepEqual(card.themes, ["ai-agents", "voice"]);
  assert.deepEqual(card.brings, ["javascript", "python"]);
  assert.deepEqual(card.needs, ["design", "research"]);
  assert.equal(card.is_adult, true);
  assert.equal(card.is_student, true);
  assert.equal(card.region, "US-NC");
  assert.deepEqual(card.work_modes, ["online", "hybrid"]);
  assert.equal(card.team_size, 4);
  assert.equal(card.weekly_hours, 15);
  const text = JSON.stringify(card);
  for (const secret of ["Private Name", "private@example.com", "SECRET_MARKER_123"]) {
    assert.equal(text.includes(secret), false);
  }
  assert.ok(PRIVATE_FIELDS_NEVER_SHARED.includes("email"));
  assert.ok(PRIVATE_FIELDS_NEVER_SHARED.includes("Discord or other contact handle"));
  assert.ok(PRIVATE_FIELDS_NEVER_SHARED.includes("API keys"));
});

test("buildStudentCard falls back safely for bad values and unknown roles", () => {
  const card = buildStudentCard({ role: "wizard", teamSize: 0, weeklyHours: "not a number" });
  assert.equal(card.role, "builder");
  assert.equal(card.team_size, 2);
  assert.equal(card.weekly_hours, 15);
  assert.deepEqual(card.themes, []);
  assert.deepEqual(card.brings, []);
});

test("local hard-constraint checks stay on the student side", () => {
  const card = cardFromProfile();
  const checks = checkLocalConstraints(card);
  assert.deepEqual(checks.map((item) => item.id), ["adult", "student", "online", "hours", "contact"]);
  assert.ok(checks.every((item) => item.passed));
  const failed = checkLocalConstraints({ ...card, is_adult: false, is_student: false, work_modes: ["in-person"], weekly_hours: 4 });
  assert.deepEqual(failed.filter((item) => !item.passed).map((item) => item.id), ["adult", "student", "online", "hours"]);
});

test("normalizePeerUrl accepts HTTPS and loopback HTTP, and normalizes paths", () => {
  assert.equal(normalizePeerUrl("https://example.com").href, "https://example.com/");
  assert.equal(normalizePeerUrl("https://example.com/peer").href, "https://example.com/peer/");
  assert.equal(normalizePeerUrl("  https://example.com/peer?x=1#top  ").href, "https://example.com/peer/");
  assert.equal(normalizePeerUrl("http://localhost:8081").href, "http://localhost:8081/");
  assert.equal(normalizePeerUrl("http://127.0.0.1:8081/peer").href, "http://127.0.0.1:8081/peer/");
  assert.equal(normalizePeerUrl("http://[::1]:8081").href, "http://[::1]:8081/");
  assert.throws(() => normalizePeerUrl("http://example.com/"), /Use HTTPS/);
  assert.throws(() => normalizePeerUrl("ftp://example.com/"), /must start with http/);
  assert.throws(() => normalizePeerUrl("not a url"), /full peer page URL/);
  assert.throws(() => normalizePeerUrl(""), /full peer page URL/);
});

test("defaultPeerUrl follows query, local loopback, config, then the production default", () => {
  const savedLocation = globalThis.location;
  const savedConfig = globalThis.OPENCALL_CONFIG;
  try {
    globalThis.OPENCALL_CONFIG = { peerUrl: "https://configured.example/peer/" };
    globalThis.location = { search: "", hostname: "127.0.0.1" };
    assert.equal(defaultPeerUrl(), "http://localhost:8081/");
    globalThis.location = { search: "", hostname: "localhost" };
    assert.equal(defaultPeerUrl(), "http://127.0.0.1:8081/");
    globalThis.location = { search: "", hostname: "student.example" };
    assert.equal(defaultPeerUrl(), "https://configured.example/peer/");
    globalThis.location = { search: "?peer=https%3A%2F%2Fother.example%2Fpeer%2F", hostname: "student.example" };
    assert.equal(defaultPeerUrl(), "https://other.example/peer/");
    globalThis.location = { search: "?directory=https%3A%2F%2Fold.example%2Fdir%2F", hostname: "student.example" };
    assert.equal(defaultPeerUrl(), "https://old.example/dir/");
    globalThis.OPENCALL_CONFIG = undefined;
    globalThis.location = { search: "", hostname: "student.example" };
    assert.equal(defaultPeerUrl(), DEFAULT_PEER_URL);
    assert.equal(DEFAULT_PEER_URL, "https://pmg65247.github.io/opencall-directory/");
  } finally {
    if (savedLocation === undefined) delete globalThis.location;
    else globalThis.location = savedLocation;
    if (savedConfig === undefined) delete globalThis.OPENCALL_CONFIG;
    else globalThis.OPENCALL_CONFIG = savedConfig;
  }
});

test("messages use the Team Pact envelope and replies are checked", () => {
  const custom = makeMessage("offer", { request_id: "fixed-id", planning_date: "2027-01-01" });
  assert.equal(custom.protocol, PROTOCOL);
  assert.equal(custom.from, STUDENT_AGENT);
  assert.equal(custom.to, PEER_AGENT);
  assert.equal(custom.type, "offer");
  assert.equal(custom.request_id, "fixed-id");
  const generated = makeMessage("hello");
  assert.match(generated.request_id, /^hello-/);
  assert.notEqual(generated.request_id, makeMessage("hello").request_id);

  const reply = { protocol: PROTOCOL, from: PEER_AGENT, to: STUDENT_AGENT, type: "ready", in_reply_to: "x" };
  assert.equal(assertPeerReply(reply, "ready"), reply);
  assert.throws(() => assertPeerReply(null), /empty reply/);
  assert.throws(() => assertPeerReply({ ...reply, protocol: "other/1" }, "ready"), /unexpected protocol or sender/);
  assert.throws(() => assertPeerReply({ ...reply, from: "impostor" }, "ready"), /unexpected protocol or sender/);
  assert.throws(() => assertPeerReply(reply, "counter"), /instead of counter/);
});

test("fetchPublic records HTTP starts and completions and sends no cross-origin credentials", async () => {
  const events = [];
  const seen = [];
  const result = await fetchPublic("https://peer.example/agent-manifest.json", {
    fetchImpl: async (url, init) => {
      seen.push({ url, init });
      return new Response('{"ok":true}', { status: 200, headers: { "Content-Type": "application/json" } });
    },
    onEvent: (event) => events.push(event),
    label: "Peer manifest",
  });
  assert.equal(result.text, '{"ok":true}');
  assert.equal(result.response.status, 200);
  assert.equal(seen[0].init.method, "GET");
  assert.equal(seen[0].init.mode, "cors");
  assert.equal(seen[0].init.credentials, "same-origin");
  assert.equal(seen[0].init.cache, "no-store");
  assert.match(seen[0].init.headers.Accept, /application\/json/);
  assert.deepEqual(events.map((event) => event.phase), ["start", "done"]);
  assert.equal(events[0].label, "Peer manifest");
  assert.equal(events[1].status, 200);
  assert.equal(events[1].bytes, Buffer.byteLength('{"ok":true}'));
  assert.equal(typeof events[1].ms, "number");
});

test("fetchPublic reports HTTP failures and network failures as errors", async () => {
  const events = [];
  await assert.rejects(
    fetchPublic("https://peer.example/missing.json", {
      fetchImpl: async () => new Response("no", { status: 404 }),
      onEvent: (event) => events.push(event),
    }),
    /returned HTTP 404/,
  );
  assert.equal(events.at(-1).phase, "error");
  assert.equal(events.at(-1).status, 404);

  const networkEvents = [];
  await assert.rejects(
    fetchPublic("https://peer.example/offline.json", {
      fetchImpl: async () => { throw new TypeError("connection refused"); },
      onEvent: (event) => networkEvents.push(event),
    }),
    /Could not fetch/,
  );
  assert.equal(networkEvents.at(-1).phase, "error");
  assert.match(networkEvents.at(-1).error, /connection refused/);
});

test("readPublishedPeer fetches the manifest, network, and relay paths from one origin", async () => {
  const events = [];
  const calls = [];
  const published = await readPublishedPeer(BASE, {
    fetchImpl: async (url) => {
      calls.push(url);
      if (url === `${BASE}agent-manifest.json`) return new Response(MANIFEST_TEXT, { status: 200 });
      if (url === `${BASE}peer_agent.network.json`) return new Response(NETWORK_TEXT, { status: 200 });
      return new Response("missing", { status: 404 });
    },
    onEvent: (event) => events.push(event),
  });
  assert.deepEqual(calls, [`${BASE}agent-manifest.json`, `${BASE}peer_agent.network.json`]);
  assert.equal(published.baseUrl, BASE);
  assert.equal(published.origin, "https://peer.example");
  assert.equal(published.manifest.brand, "OpenCall Peer");
  assert.equal(published.manifestRaw, MANIFEST_TEXT);
  assert.equal(published.networkRaw, NETWORK_TEXT);
  assert.equal(published.network.name, "peer_agent");
  assert.equal(published.network.front_man, "peer_agent");
  assert.equal(published.moduleUrl, `${BASE}relay/peer-agent.js`);
  assert.equal(published.dataUrl, `${BASE}data/peer.json`);
  assert.equal(published.relay.protocol, PROTOCOL);
  assert.equal(events.filter((event) => event.phase === "done").length, 2);
  assert.equal(events.filter((event) => event.phase === "start").length, 2);
});

test("readPublishedPeer rejects bad JSON, missing networks, bad protocol, mixed origins, and missing front agents", async () => {
  const manifest = JSON.parse(MANIFEST_TEXT);
  const network = JSON.parse(NETWORK_TEXT);
  const makeFetch = ({ manifestText = MANIFEST_TEXT, networkText = NETWORK_TEXT, status = 200 } = {}) => async (url) => {
    if (url.endsWith("agent-manifest.json")) return new Response(manifestText, { status });
    if (url.endsWith("peer_agent.network.json")) return new Response(networkText, { status: 200 });
    return new Response("missing", { status: 404 });
  };

  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: "not json" }) }), /not valid JSON/);
  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify({ networks: [] }) }) }), /no networks list/);
  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify({}) }) }), /no networks list/);
  await assert.rejects(
    readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify({ ...manifest, networks: [{ name: "x" }] }) }) }),
    /needs name, front_man, and hocon/,
  );

  const wrongProtocol = { ...manifest, relay_agent: { ...manifest.relay_agent, protocol: "other/1" } };
  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify(wrongProtocol) }) }), /relay_agent/);

  const mixedModule = { ...manifest, relay_agent: { ...manifest.relay_agent, module: "https://evil.example/agent.js" } };
  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify(mixedModule) }) }), /own origin/);
  const mixedData = { ...manifest, relay_agent: { ...manifest.relay_agent, data: "https://evil.example/peer.json" } };
  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify(mixedData) }) }), /own origin/);

  await assert.rejects(readPublishedPeer(BASE, { fetchImpl: makeFetch({ networkText: "not json" }) }), /network file is not valid JSON/);
  await assert.rejects(
    readPublishedPeer(BASE, { fetchImpl: makeFetch({ networkText: JSON.stringify({ tools: [] }) }) }),
    /does not define its front agent peer_agent/,
  );
});

test("buildPactMarkdown writes the draft, open items, milestones and private fields", () => {
  const pact = {
    pact_id: "PACT-20270101",
    call: {
      name: "Open Agentic Web Challenge",
      organizer: "Cognizant AI Lab",
      deadline_label: "Jan 11, 2027, 8:00 am PT",
      url: "https://cognizant-agenticweb.devpost.com/",
      rules_url: "https://cognizant-agenticweb.devpost.com/rules",
    },
    peer_label: "sample_peer",
    peer_display_name: "Sample peer page",
    planning_date: "2027-01-01",
    status: "needs_check",
    fit_score: 90,
    proposed_team_size: 3,
    roles: [{ who: "you", role: "builder" }, { who: "peer", role: "designer" }, { who: "teammate 3", role: "TBD" }],
    hours: { you: 15, peer: 10, total: 25 },
    milestones: [{ due_date: "2027-01-05", title: "Lock the demo scope", detail: "Agree the story." }],
    conflicts: [{ code: "team_size", message: "Counter proposes 3." }],
    clauses: ["This is a draft."],
    where: "Local to this browser tab.",
    note: "Its owner has not confirmed this specific pact.",
  };
  const markdown = buildPactMarkdown(pact);
  assert.match(markdown, /# Team Pact — Open Agentic Web Challenge/);
  assert.match(markdown, /Draft only/);
  assert.match(markdown, /Label: Sample peer page \(sample_peer\)/);
  assert.match(markdown, /\[team_size\] Counter proposes 3\./);
  assert.match(markdown, /2027-01-05 — Lock the demo scope/);
  assert.match(markdown, /Still private/);
  assert.match(markdown, /email/);
  assert.match(markdown, /has not confirmed this specific pact/);
});
