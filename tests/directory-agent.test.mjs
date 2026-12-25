import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AGENT_NAME,
  CARD_FIELDS,
  PROTOCOL,
  RelayProtocolError,
  createDirectoryAgent,
  hardEligibility,
  negotiatePlan,
  planningEnd,
  sanitizeCard,
  scoreCall,
  searchDirectory,
  TOO_CLOSE_DAYS,
  MAX_SHORTLIST,
} from "../site-b/relay/directory-agent.js";
import { buildStudentCard } from "../relay/student-agent.js";

const DATA = JSON.parse(readFileSync(new URL("../site-b/data/calls.json", import.meta.url), "utf8"));
const CARD = buildStudentCard({
  themes: ["ai-agents", "voice", "dev-tools", "science"],
  stack: ["javascript", "python", "github-pages"],
  teamSize: 4,
  weeklyHours: 15,
});
const clone = (value) => JSON.parse(JSON.stringify(value));
const byId = (id) => DATA.calls.find((call) => call.id === id);
const codes = (result) => result.conflicts.map((conflict) => conflict.code);

function syntheticCall(overrides = {}) {
  return {
    id: "synthetic-call",
    name: "Synthetic Call",
    organizer: "Test",
    summary: "A test call.",
    url: "https://example.com/",
    rules_url: "https://example.com/rules",
    deadline: "2027-02-01T12:00:00Z",
    deadline_label: "Feb 1, 2027",
    prize: "Test prize",
    prize_detail: "None",
    cash_prize_usd: 0,
    prize_is_cash: false,
    eligibility: { min_age: 18, region_scope: "Global", team_max: 4, students_only: false, note: "Test." },
    format: "online",
    format_note: "Online.",
    travel_support: "none",
    travel_note: "No travel.",
    themes: ["ai-agents"],
    tools_required: [],
    tools_note: "No tool.",
    submission: ["A demo"],
    effort: "Low",
    effort_hours: 10,
    pitch_outline: ["One.", "Two.", "Three."],
    apply_checklist: ["Do the thing."],
    verified_on: "2026-12-25",
    confidence: "high",
    notes: "Test only.",
    ...overrides,
  };
}

test("the card allowlist has exactly the ten public fields", () => {
  assert.deepEqual([...CARD_FIELDS], [
    "age_band", "is_adult", "is_student", "region", "work_modes",
    "travel", "themes", "team_size", "weekly_hours", "stack",
  ]);
  assert.equal(CARD_FIELDS.length, 10);
});

test("sanitizeCard keeps allowed fields, drops private fields, and clamps values", () => {
  const dirty = {
    ...CARD,
    name: "Private Name",
    email: "private@example.com",
    school: "Private School",
    github: "private-handle",
    api_key: "SECRET_MARKER_123",
    age_band: "18-19-and-a-long-tail",
    region: "US-NC-extra-long-tail",
    work_modes: ["online", "online", "teleport", "hybrid"],
    travel: "unlimited-budget",
    themes: ["ai-agents", "ai-agents", "not-a-theme", 7],
    team_size: 99,
    weekly_hours: -4,
    stack: [" JavaScript ", "javascript", "PYTHON", "", 12],
  };
  const clean = sanitizeCard(dirty);
  assert.deepEqual(Object.keys(clean).sort(), [...CARD_FIELDS].sort());
  assert.deepEqual(clean.work_modes, ["online", "hybrid"]);
  assert.equal(clean.travel, "none");
  assert.deepEqual(clean.themes, ["ai-agents"]);
  assert.equal(clean.team_size, 8);
  assert.equal(clean.weekly_hours, 1);
  assert.deepEqual(clean.stack, ["javascript", "python", "12"]);
  assert.equal(clean.age_band.length, 12);
  assert.equal(clean.region.length, 16);
  const serialized = JSON.stringify(clean);
  for (const secret of ["Private Name", "private@example.com", "Private School", "private-handle", "SECRET_MARKER_123"]) {
    assert.equal(serialized.includes(secret), false);
  }
});

test("sanitizeCard rejects missing or non-object cards", () => {
  for (const bad of [null, undefined, "card", 7, []]) {
    assert.throws(() => sanitizeCard(bad), (error) => error instanceof RelayProtocolError && error.code === "bad_card");
  }
});

test("hard eligibility checks age, student status, and region", () => {
  const adultOnly = syntheticCall();
  assert.equal(hardEligibility(adultOnly, { ...CARD, is_adult: false }).code, "age");
  assert.equal(hardEligibility(adultOnly, { ...CARD, age_band: "16-17" }).code, "age");
  assert.equal(hardEligibility(adultOnly, { ...CARD, age_band: "16-17", is_adult: true }).code, "age");

  const studentsOnly = syntheticCall({ eligibility: { min_age: 18, region_scope: "Global", students_only: true } });
  assert.equal(hardEligibility(studentsOnly, { ...CARD, is_student: false }).code, "student_only");

  const usOnly = syntheticCall({ eligibility: { min_age: 18, region_scope: "United States only" } });
  assert.equal(hardEligibility(usOnly, { ...CARD, region: "GB" }).code, "region");
  assert.equal(hardEligibility(usOnly, CARD), null);
  assert.equal(hardEligibility(syntheticCall(), CARD), null);
});

test("the default card finds the five expected top calls on the checked date", () => {
  const result = searchDirectory(DATA, CARD, { planning_date: "2026-12-25", limit: 5 });
  assert.equal(result.total_calls, 10);
  assert.equal(result.planning_date, "2026-12-25");
  assert.deepEqual(result.matches.map((match) => match.call_id), [
    "cognizant-open-agentic-web",
    "hack-nation-global-ai",
    "syntaxhacks-2026",
    "callin-voice-ai",
    "aws-amplify-your-ideas",
  ]);
  assert.equal(result.matches.length, 5);
  assert.equal(result.also_eligible.length, 5);
  assert.equal(result.excluded.length, 0);
  assert.equal(result.matches[0].fit_score, 97);
  assert.equal(result.matches[1].fit_score, 97);
  for (const match of [...result.matches, ...result.also_eligible]) {
    assert.ok(Number.isInteger(match.fit_score) && match.fit_score >= 0 && match.fit_score <= 100);
    assert.equal(match.eligible, true);
    assert.equal(match.pitch_outline.length, 3);
    assert.ok(match.apply_checklist.length > 0);
    assert.ok(match.name && match.deadline && match.url);
    assert.equal("card" in match, false);
  }
  const sorted = [...result.matches, ...result.also_eligible].map((match) => match.fit_score);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => b - a));
});

test("Twilio has a tool conflict and scores 89 without a key", () => {
  const result = scoreCall(byId("twilio-voice-ai"), CARD, "2026-12-25", DATA);
  assert.equal(result.status, "needs_check");
  assert.equal(result.fit_score, 89);
  assert.deepEqual(codes(result), ["tool_requirement"]);
  assert.match(result.conflicts[0].message, /twilio/i);
  assert.ok(result.reasons.some((reason) => reason.includes("Strong theme match")));
  assert.ok(result.reasons.some((reason) => reason.includes("Online")));
  assert.equal(result.pitch_outline.length, 3);
});

test("a tight planning date adds time and too-close conflicts without hiding eligible calls", () => {
  const result = searchDirectory(DATA, CARD, { planning_date: "2027-01-05", limit: 5 });
  assert.deepEqual(result.matches.map((match) => match.call_id), [
    "hack-nation-global-ai",
    "twilio-voice-ai",
    "syntaxhacks-2026",
    "mindcase-break-the-feed",
    "cognizant-open-agentic-web",
  ]);
  const cognizant = result.matches.find((match) => match.call_id === "cognizant-open-agentic-web");
  assert.equal(cognizant.eligible, true);
  assert.ok(codes(cognizant).includes("too_close"));
  assert.ok(codes(cognizant).includes("not_enough_time"));
  assert.ok(cognizant.conflicts.some((conflict) => conflict.message.includes(`${TOO_CLOSE_DAYS}`)));
  assert.equal(result.matches[0].fit_score, 97);
  assert.deepEqual(codes(result.matches[0]), []);
  const future = result.also_eligible.find((match) => match.call_id === "future-agi-hacks");
  assert.ok(codes(future).includes("too_close"));
});

test("deadlines in the past are excluded, not scored", () => {
  const result = searchDirectory(DATA, CARD, { planning_date: "2027-01-08", limit: 5 });
  assert.deepEqual(result.excluded.map((entry) => entry.call_id), ["future-agi-hacks"]);
  assert.equal(result.excluded[0].excluded_code, "deadline_passed");
  assert.equal(result.excluded[0].eligible, false);
  assert.equal(result.excluded[0].fit_score, 0);
  assert.match(result.excluded[0].excluded_reason, /Deadline has passed/);
  const closed = scoreCall(byId("future-agi-hacks"), CARD, "2027-01-08", DATA);
  assert.equal(closed.status, "closed");
  assert.deepEqual(closed.conflicts, []);
  assert.deepEqual(closed.pitch_outline, []);
});

test("synthetic team, travel, and time cases produce the matching conflict codes", () => {
  const bigTeam = clone(byId("hack-nation-global-ai"));
  bigTeam.eligibility.team_max = 2;
  const teamResult = scoreCall(bigTeam, CARD, "2026-12-25", DATA);
  assert.ok(codes(teamResult).includes("team_size"));
  assert.equal(teamResult.fit_score, 86);

  const travel = clone(byId("pico-space-program"));
  travel.format = "in-person";
  travel.travel_support = "none";
  const picoCard = { ...CARD, stack: [...CARD.stack, "pico-sdk"] };
  const travelResult = scoreCall(travel, picoCard, "2026-12-25", DATA);
  assert.deepEqual(codes(travelResult), ["travel"]);
  travel.travel_support = "stipend";
  const fundedResult = scoreCall(travel, picoCard, "2026-12-25", DATA);
  assert.deepEqual(codes(fundedResult), []);
  assert.ok(fundedResult.fit_score > travelResult.fit_score);

  const slowCard = { ...CARD, weekly_hours: 1 };
  const timeResult = scoreCall(byId("cognizant-open-agentic-web"), slowCard, "2026-12-25", DATA);
  assert.ok(codes(timeResult).includes("not_enough_time"));
  assert.equal(codes(timeResult).includes("too_close"), false);
  assert.match(timeResult.conflicts.find((conflict) => conflict.code === "not_enough_time").message, /focus hours/);
});

test("extra private fields never appear in a directory reply", () => {
  const dirtyCard = {
    ...CARD,
    name: "Private Name",
    email: "private@example.com",
    school: "Private School",
    github: "private-handle",
    api_key: "SECRET_MARKER_123",
  };
  const matches = searchDirectory(DATA, dirtyCard, { planning_date: "2026-12-25" });
  const plan = negotiatePlan(DATA, dirtyCard, ["cognizant-open-agentic-web"], "2026-12-25");
  const text = JSON.stringify({ matches, plan });
  for (const secret of ["Private Name", "private@example.com", "Private School", "private-handle", "SECRET_MARKER_123"]) {
    assert.equal(text.includes(secret), false);
  }
});

test("negotiatePlan builds a short checklist for a valid shortlist and rejects bad input", () => {
  const plan = negotiatePlan(DATA, CARD, ["cognizant-open-agentic-web", "syntaxhacks-2026"], "2026-12-25");
  assert.equal(plan.planning_date, "2026-12-25");
  assert.equal(plan.shortlist.length, 2);
  assert.equal(plan.shortlist[0].call_id, "cognizant-open-agentic-web");
  assert.ok(plan.shortlist[0].checks.some((check) => check.startsWith("Re-check the deadline")));
  assert.ok(plan.shortlist[0].checks.some((check) => check.startsWith("Confirm eligibility")));
  assert.match(plan.note, /planning aid/);
  assert.deepEqual(negotiatePlan(DATA, CARD, ["cognizant-open-agentic-web", "cognizant-open-agentic-web"], "2026-12-25").shortlist.length, 1);

  assert.throws(() => negotiatePlan(DATA, CARD, [], "2026-12-25"), (error) => error.code === "empty_shortlist");
  assert.throws(
    () => negotiatePlan(DATA, CARD, ["cognizant-open-agentic-web", "syntaxhacks-2026", "hack-nation-global-ai", "twilio-voice-ai"], "2026-12-25"),
    (error) => error.code === "shortlist_too_long",
  );
  assert.equal(MAX_SHORTLIST, 3);
  assert.throws(() => negotiatePlan(DATA, CARD, ["no-such-call"], "2026-12-25"), (error) => error.code === "unknown_call");
  assert.throws(() => negotiatePlan(DATA, CARD, ["future-agi-hacks"], "2027-01-08"), (error) => error.code === "not_eligible");
  assert.throws(
    () => negotiatePlan(DATA, { ...CARD, is_adult: false }, ["cognizant-open-agentic-web"], "2026-12-25"),
    (error) => error.code === "not_eligible",
  );
});

test("planningEnd uses the end of the given UTC day and rejects bad dates", () => {
  assert.equal(planningEnd("2026-12-25"), Date.UTC(2026, 11, 25, 23, 59, 59));
  assert.throws(() => planningEnd("25-12-2026"), (error) => error.code === "bad_date");
  assert.throws(() => planningEnd(""), (error) => error.code === "bad_date");
});

test("the directory agent speaks the relay protocol and loads data once", async () => {
  const raw = JSON.stringify(DATA);
  const events = [];
  const fetchCalls = [];
  const agent = createDirectoryAgent({
    dataUrl: "https://directory.example/data/calls.json",
    manifest: { brand: "OpenCall Directory", networks: [{ name: AGENT_NAME }] },
    fetchImpl: async (url, init) => {
      fetchCalls.push({ url, init });
      return new Response(raw, { status: 200, headers: { "Content-Type": "application/json" } });
    },
    onEvent: (event) => events.push(event),
  });

  assert.equal(agent.info().loaded, false);
  const hello = await agent.receive({
    protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, request_id: "hello-1", type: "hello",
  });
  assert.equal(hello.type, "ready");
  assert.equal(hello.from, AGENT_NAME);
  assert.equal(hello.to, "student_portfolio_agent");
  assert.equal(hello.in_reply_to, "hello-1");
  assert.equal(hello.calls_loaded, 10);
  assert.equal(hello.checked_on, "2026-12-25");
  assert.deepEqual(hello.card_fields_read, [...CARD_FIELDS]);
  assert.deepEqual(hello.capabilities, ["hello", "search", "negotiate"]);
  assert.equal(agent.info().loaded, true);
  assert.equal(agent.info().calls_loaded, 10);

  const search = await agent.receive({
    protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, request_id: "search-1",
    type: "search", planning_date: "2026-12-25", limit: 3,
    card: { ...CARD, name: "Private Name", email: "private@example.com", api_key: "SECRET_MARKER_123" },
  });
  assert.equal(search.type, "matches");
  assert.equal(search.in_reply_to, "search-1");
  assert.equal(search.matches.length, 3);
  assert.equal(search.method, "Deterministic rules. No LLM key was used.");
  assert.deepEqual(search.card_fields_read, [...CARD_FIELDS]);
  assert.equal(fetchCalls.length, 1, "calls data is fetched once and reused");
  assert.equal(fetchCalls[0].init.credentials, "same-origin", "no cookies go to another origin");
  assert.equal(fetchCalls[0].init.mode, "cors");
  const searchText = JSON.stringify(search);
  for (const secret of ["Private Name", "private@example.com", "SECRET_MARKER_123"]) {
    assert.equal(searchText.includes(secret), false);
  }

  const plan = await agent.receive({
    protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, request_id: "plan-1",
    type: "negotiate", planning_date: "2026-12-25", shortlist: ["syntaxhacks-2026"], card: CARD,
  });
  assert.equal(plan.type, "plan");
  assert.equal(plan.in_reply_to, "plan-1");
  assert.equal(plan.shortlist.length, 1);
  assert.equal(plan.shortlist[0].call_id, "syntaxhacks-2026");
  assert.equal(fetchCalls.length, 1);

  const done = events.find((event) => event.phase === "done");
  assert.equal(done.kind, "http");
  assert.equal(done.status, 200);
  assert.equal(done.label, "Directory calls data");
  assert.ok(done.bytes > 1000);
  assert.equal(typeof done.ms, "number");
});

test("the directory agent rejects bad protocol, wrong recipient, and unknown message types", async () => {
  const raw = JSON.stringify(DATA);
  const makeAgent = () => createDirectoryAgent({
    dataUrl: "https://directory.example/data/calls.json",
    fetchImpl: async () => new Response(raw, { status: 200 }),
  });
  const agent = makeAgent();
  const base = { protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, request_id: "x" };
  await assert.rejects(agent.receive({ ...base, protocol: "other/9", type: "hello" }), (error) => error.code === "bad_protocol");
  await assert.rejects(agent.receive({ ...base, to: "other_agent", type: "hello" }), (error) => error.code === "wrong_recipient");
  await assert.rejects(agent.receive({ ...base, type: "delete-everything" }), (error) => error.code === "unknown_type");
  await assert.rejects(agent.receive(null), (error) => error.code === "bad_protocol");
});

test("directory agent surfaces data fetch, HTTP, and JSON errors", async () => {
  const events = [];
  const offline = createDirectoryAgent({
    dataUrl: "https://directory.example/data/calls.json",
    fetchImpl: async () => { throw new TypeError("network down"); },
    onEvent: (event) => events.push(event),
  });
  await assert.rejects(
    offline.receive({ protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, type: "hello" }),
    (error) => error.code === "data_fetch",
  );
  assert.equal(events.at(-1).phase, "error");

  const broken = createDirectoryAgent({
    dataUrl: "https://directory.example/data/calls.json",
    fetchImpl: async () => new Response("server error", { status: 503 }),
  });
  await assert.rejects(
    broken.receive({ protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, type: "hello" }),
    (error) => error.code === "data_http" && /503/.test(error.message),
  );

  const badJson = createDirectoryAgent({
    dataUrl: "https://directory.example/data/calls.json",
    fetchImpl: async () => new Response("<html>not json</html>", { status: 200 }),
  });
  await assert.rejects(
    badJson.receive({ protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, type: "hello" }),
    (error) => error.code === "bad_data",
  );

  const wrongSchema = createDirectoryAgent({
    dataUrl: "https://directory.example/data/calls.json",
    fetchImpl: async () => new Response(JSON.stringify({ schema: "something-else", calls: [] }), { status: 200 }),
  });
  await assert.rejects(
    wrongSchema.receive({ protocol: PROTOCOL, from: "student_portfolio_agent", to: AGENT_NAME, type: "hello" }),
    (error) => error.code === "bad_data",
  );
});
