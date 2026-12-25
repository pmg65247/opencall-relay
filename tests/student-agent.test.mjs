import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_DIRECTORY_URL,
  DIRECTORY_AGENT,
  PRIVATE_FIELDS_NEVER_SHARED,
  PROTOCOL,
  STUDENT_AGENT,
  assertDirectoryReply,
  buildStudentCard,
  checkLocalConstraints,
  connectDirectory,
  defaultDirectoryUrl,
  fetchPublic,
  makeMessage,
  normalizeBaseUrl,
  readPublishedDirectory,
} from "../relay/student-agent.js";
import { CARD_FIELDS } from "../site-b/relay/directory-agent.js";

const MANIFEST_TEXT = readFileSync(new URL("../site-b/agent-manifest.json", import.meta.url), "utf8");
const NETWORK_TEXT = readFileSync(new URL("../site-b/directory_agent.network.json", import.meta.url), "utf8");
const BASE = "https://directory.example/opencall-directory/";

function cardFromProfile() {
  return buildStudentCard({
    themes: ["ai-agents", "voice", "dev-tools", "science"],
    stack: ["javascript", "python", "github-pages"],
    teamSize: 4,
    weeklyHours: 15,
  });
}

test("buildStudentCard emits only the allowlisted fields and deduplicates lists", () => {
  const card = buildStudentCard({
    name: "Private Name",
    email: "private@example.com",
    apiKey: "SECRET_MARKER_123",
    themes: ["ai-agents", "voice", "ai-agents"],
    stack: ["JavaScript", "javascript", "Python"],
    teamSize: 4.9,
    weeklyHours: 15.7,
  });
  assert.deepEqual(Object.keys(card).sort(), [...CARD_FIELDS].sort());
  assert.equal(Object.keys(card).length, 10);
  assert.deepEqual(card.themes, ["ai-agents", "voice"]);
  assert.deepEqual(card.stack, ["JavaScript", "javascript", "Python"]);
  assert.equal(card.age_band, "18-19");
  assert.equal(card.is_adult, true);
  assert.equal(card.is_student, true);
  assert.equal(card.region, "US-NC");
  assert.equal(card.travel, "with_support");
  assert.equal(card.team_size, 4);
  assert.equal(card.weekly_hours, 15);
  const text = JSON.stringify(card);
  for (const secret of ["Private Name", "private@example.com", "SECRET_MARKER_123"]) {
    assert.equal(text.includes(secret), false);
  }
  assert.deepEqual(PRIVATE_FIELDS_NEVER_SHARED, ["name", "GitHub handle", "school", "email", "API keys", "messages to other sites"]);
});

test("buildStudentCard falls back safely for bad team and hour values", () => {
  const card = buildStudentCard({ themes: [], stack: [], teamSize: 0, weeklyHours: "not a number" });
  assert.equal(card.team_size, 1);
  assert.equal(card.weekly_hours, 10);
  assert.deepEqual(card.themes, []);
  assert.deepEqual(card.stack, []);
});

test("local hard-constraint checks stay on the student side", () => {
  const card = cardFromProfile();
  const checks = checkLocalConstraints(card);
  assert.equal(checks.length, 5);
  assert.deepEqual(checks.map((item) => item.id), ["adult", "student", "region", "online_or_funded", "runway"]);
  assert.ok(checks.every((item) => item.passed));
  const failed = checkLocalConstraints({ ...card, is_adult: false, is_student: false, region: "US-CA", travel: "none" });
  assert.deepEqual(failed.filter((item) => !item.passed).map((item) => item.id), ["adult", "student", "region", "online_or_funded"]);
});

test("normalizeBaseUrl accepts HTTPS and loopback HTTP, and normalizes paths", () => {
  assert.equal(normalizeBaseUrl("https://example.com").href, "https://example.com/");
  assert.equal(normalizeBaseUrl("https://example.com/dir").href, "https://example.com/dir/");
  assert.equal(normalizeBaseUrl("  https://example.com/dir?x=1#top  ").href, "https://example.com/dir/");
  assert.equal(normalizeBaseUrl("http://localhost:8081").href, "http://localhost:8081/");
  assert.equal(normalizeBaseUrl("http://127.0.0.1:8081/dir").href, "http://127.0.0.1:8081/dir/");
  assert.equal(normalizeBaseUrl("http://[::1]:8081").href, "http://[::1]:8081/");
  assert.throws(() => normalizeBaseUrl("http://example.com/"), /Use HTTPS/);
  assert.throws(() => normalizeBaseUrl("ftp://example.com/"), /must start with http/);
  assert.throws(() => normalizeBaseUrl("not a url"), /full directory URL/);
  assert.throws(() => normalizeBaseUrl(""), /full directory URL/);
});

test("defaultDirectoryUrl follows query, local loopback, config, then the production default", () => {
  const savedLocation = globalThis.location;
  const savedConfig = globalThis.OPENCALL_CONFIG;
  try {
    globalThis.OPENCALL_CONFIG = { directoryUrl: "https://configured.example/dir/" };
    globalThis.location = { search: "", hostname: "127.0.0.1" };
    assert.equal(defaultDirectoryUrl(), "http://localhost:8081/");
    globalThis.location = { search: "", hostname: "localhost" };
    assert.equal(defaultDirectoryUrl(), "http://127.0.0.1:8081/");
    globalThis.location = { search: "", hostname: "student.example" };
    assert.equal(defaultDirectoryUrl(), "https://configured.example/dir/");
    globalThis.location = { search: "?directory=https%3A%2F%2Fother.example%2Fdir%2F", hostname: "student.example" };
    assert.equal(defaultDirectoryUrl(), "https://other.example/dir/");
    globalThis.OPENCALL_CONFIG = undefined;
    globalThis.location = { search: "", hostname: "student.example" };
    assert.equal(defaultDirectoryUrl(), DEFAULT_DIRECTORY_URL);
    assert.equal(DEFAULT_DIRECTORY_URL, "https://pmg65247.github.io/opencall-directory/");
  } finally {
    if (savedLocation === undefined) delete globalThis.location;
    else globalThis.location = savedLocation;
    if (savedConfig === undefined) delete globalThis.OPENCALL_CONFIG;
    else globalThis.OPENCALL_CONFIG = savedConfig;
  }
});

test("messages use the relay envelope and replies are checked", () => {
  const custom = makeMessage("search", { request_id: "fixed-id", planning_date: "2026-12-25" });
  assert.equal(custom.protocol, PROTOCOL);
  assert.equal(custom.from, STUDENT_AGENT);
  assert.equal(custom.to, DIRECTORY_AGENT);
  assert.equal(custom.type, "search");
  assert.equal(custom.request_id, "fixed-id");
  const generated = makeMessage("hello");
  assert.match(generated.request_id, /^hello-/);
  assert.notEqual(generated.request_id, makeMessage("hello").request_id);

  const reply = { protocol: PROTOCOL, from: DIRECTORY_AGENT, to: STUDENT_AGENT, type: "ready", in_reply_to: "x" };
  assert.equal(assertDirectoryReply(reply, "ready"), reply);
  assert.throws(() => assertDirectoryReply(null), /empty reply/);
  assert.throws(() => assertDirectoryReply({ ...reply, protocol: "other/1" }, "ready"), /unexpected protocol or sender/);
  assert.throws(() => assertDirectoryReply({ ...reply, from: "impostor" }, "ready"), /unexpected protocol or sender/);
  assert.throws(() => assertDirectoryReply(reply, "matches"), /instead of matches/);
});

test("fetchPublic records HTTP starts and completions and sends no cross-origin credentials", async () => {
  const events = [];
  const seen = [];
  const result = await fetchPublic("https://directory.example/agent-manifest.json", {
    fetchImpl: async (url, init) => {
      seen.push({ url, init });
      return new Response('{"ok":true}', { status: 200, headers: { "Content-Type": "application/json" } });
    },
    onEvent: (event) => events.push(event),
    label: "Directory manifest",
  });
  assert.equal(result.text, '{"ok":true}');
  assert.equal(result.response.status, 200);
  assert.equal(seen[0].init.method, "GET");
  assert.equal(seen[0].init.mode, "cors");
  assert.equal(seen[0].init.credentials, "same-origin");
  assert.equal(seen[0].init.cache, "no-store");
  assert.match(seen[0].init.headers.Accept, /application\/json/);
  assert.deepEqual(events.map((event) => event.phase), ["start", "done"]);
  assert.equal(events[0].label, "Directory manifest");
  assert.equal(events[1].status, 200);
  assert.equal(events[1].bytes, Buffer.byteLength('{"ok":true}'));
  assert.equal(typeof events[1].ms, "number");
});

test("fetchPublic reports HTTP failures and network failures as errors", async () => {
  const events = [];
  await assert.rejects(
    fetchPublic("https://directory.example/missing.json", {
      fetchImpl: async () => new Response("no", { status: 404 }),
      onEvent: (event) => events.push(event),
    }),
    /returned HTTP 404/,
  );
  assert.equal(events.at(-1).phase, "error");
  assert.equal(events.at(-1).status, 404);

  const networkEvents = [];
  await assert.rejects(
    fetchPublic("https://directory.example/offline.json", {
      fetchImpl: async () => { throw new TypeError("connection refused"); },
      onEvent: (event) => networkEvents.push(event),
    }),
    /Could not fetch/,
  );
  assert.equal(networkEvents.at(-1).phase, "error");
  assert.match(networkEvents.at(-1).error, /connection refused/);
});

test("readPublishedDirectory fetches the manifest, network, and relay paths from one origin", async () => {
  const events = [];
  const calls = [];
  const published = await readPublishedDirectory(BASE, {
    fetchImpl: async (url) => {
      calls.push(url);
      if (url === `${BASE}agent-manifest.json`) return new Response(MANIFEST_TEXT, { status: 200 });
      if (url === `${BASE}directory_agent.network.json`) return new Response(NETWORK_TEXT, { status: 200 });
      return new Response("missing", { status: 404 });
    },
    onEvent: (event) => events.push(event),
  });
  assert.deepEqual(calls, [`${BASE}agent-manifest.json`, `${BASE}directory_agent.network.json`]);
  assert.equal(published.baseUrl, BASE);
  assert.equal(published.origin, "https://directory.example");
  assert.equal(published.manifest.brand, "OpenCall Directory");
  assert.equal(published.manifestRaw, MANIFEST_TEXT);
  assert.equal(published.networkRaw, NETWORK_TEXT);
  assert.equal(published.network.name, "directory_agent");
  assert.equal(published.network.front_man, "directory_agent");
  assert.equal(published.moduleUrl, `${BASE}relay/directory-agent.js`);
  assert.equal(published.dataUrl, `${BASE}data/calls.json`);
  assert.equal(published.relay.protocol, PROTOCOL);
  assert.equal(events.filter((event) => event.phase === "done").length, 2);
  assert.equal(events.filter((event) => event.phase === "start").length, 2);
});

test("readPublishedDirectory rejects bad JSON, missing networks, bad protocol, mixed origins, and missing front agents", async () => {
  const manifest = JSON.parse(MANIFEST_TEXT);
  const network = JSON.parse(NETWORK_TEXT);
  const makeFetch = ({ manifestText = MANIFEST_TEXT, networkText = NETWORK_TEXT, status = 200 } = {}) => async (url) => {
    if (url.endsWith("agent-manifest.json")) return new Response(manifestText, { status });
    if (url.endsWith("directory_agent.network.json")) return new Response(networkText, { status: 200 });
    return new Response("missing", { status: 404 });
  };

  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: "not json" }) }), /not valid JSON/);
  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify({ networks: [] }) }) }), /no networks list/);
  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify({}) }) }), /no networks list/);
  await assert.rejects(
    readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify({ ...manifest, networks: [{ name: "x" }] }) }) }),
    /needs name, front_man, and hocon/,
  );

  const wrongProtocol = { ...manifest, relay_agent: { ...manifest.relay_agent, protocol: "other/1" } };
  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify(wrongProtocol) }) }), /relay_agent/);

  const mixedModule = { ...manifest, relay_agent: { ...manifest.relay_agent, module: "https://evil.example/agent.js" } };
  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify(mixedModule) }) }), /own origin/);
  const mixedData = { ...manifest, relay_agent: { ...manifest.relay_agent, data: "https://evil.example/calls.json" } };
  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ manifestText: JSON.stringify(mixedData) }) }), /own origin/);

  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ networkText: "not json" }) }), /network file is not valid JSON/);
  await assert.rejects(
    readPublishedDirectory(BASE, { fetchImpl: makeFetch({ networkText: JSON.stringify({ ...network, tools: [{ name: "someone_else" }] }) }) }),
    /does not define its front agent/,
  );
  await assert.rejects(readPublishedDirectory(BASE, { fetchImpl: makeFetch({ status: 500 }) }), /HTTP 500/);
});

test("connectDirectory loads the declared module and logs the module fetch", async () => {
  const events = [];
  const source = "export function createDirectoryAgent({ dataUrl, manifest, onEvent }) { onEvent({ kind: 'test-inside' }); return { fake: true, dataUrl, manifest }; }";
  const moduleUrl = `data:text/javascript,${encodeURIComponent(source)}`;
  const manifest = { networks: [{ name: "directory_agent" }] };
  const agent = await connectDirectory(
    { moduleUrl, dataUrl: "https://directory.example/data/calls.json", manifest },
    { onEvent: (event) => events.push(event) },
  );
  assert.equal(agent.fake, true);
  assert.equal(agent.dataUrl, "https://directory.example/data/calls.json");
  assert.deepEqual(agent.manifest, manifest);
  assert.equal(events[0].phase, "start");
  assert.equal(events[0].label, "Directory agent module");
  assert.equal(events[0].url, moduleUrl);
  const moduleDone = events.find((event) => event.phase === "done");
  assert.equal(moduleDone.label, "Directory agent module");
  assert.equal(moduleDone.status, 200);
  assert.ok(events.some((event) => event.kind === "test-inside"));
});

test("connectDirectory reports a module without the factory and a module that fails to load", async () => {
  const manifest = { networks: [] };
  await assert.rejects(
    connectDirectory({ moduleUrl: "data:text/javascript,export const nope = 1;", dataUrl: "https://directory.example/data/calls.json", manifest }),
    /does not export createDirectoryAgent/,
  );
  const events = [];
  await assert.rejects(
    connectDirectory(
      { moduleUrl: "data:text/javascript,this is not javascript", dataUrl: "https://directory.example/data/calls.json", manifest },
      { onEvent: (event) => events.push(event) },
    ),
    /Could not load the directory agent module/,
  );
  assert.equal(events[0].phase, "start");
  assert.equal(events.at(-1).phase, "error");
});
