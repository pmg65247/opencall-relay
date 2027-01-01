import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AGENT_NAME,
  CARD_FIELDS,
  PROTOCOL,
  RelayProtocolError,
  STUDENT_AGENT,
  buildPact,
  createPeerAgent,
  hardEligibility,
  planningEnd,
  sanitizeCard,
  scorePeer,
} from "../site-b/relay/peer-agent.js";
import { buildStudentCard } from "../relay/student-agent.js";

const DATA = JSON.parse(readFileSync(new URL("../site-b/data/peer.json", import.meta.url), "utf8"));
const CARD = buildStudentCard({
  themes: ["ai-agents", "web"],
  brings: ["javascript", "python", "github-pages", "agents"],
  needs: ["design", "research", "video"],
  role: "builder",
  teamSize: 4,
  weeklyHours: 15,
});
const codes = (result) => result.conflicts.map((conflict) => conflict.code);
const score = (card = CARD, planningDate = "2027-01-01") => scorePeer(card, DATA.peer, DATA.call, planningDate, DATA.labels);

test("the card allowlist has exactly the ten public fields", () => {
  assert.deepEqual([...CARD_FIELDS], [
    "is_adult", "is_student", "region", "work_modes", "themes",
    "brings", "needs", "role", "weekly_hours", "team_size",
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
    region: "US-NC-extra-long-tail",
    work_modes: ["online", "online", "teleport", "hybrid"],
    themes: ["ai-agents", "ai-agents", "not-a-theme", 7],
    brings: [" JavaScript ", "javascript", "PYTHON", "", 12],
    needs: ["design", "not-a-skill"],
    role: "not-a-role",
    team_size: 99,
    weekly_hours: -4,
  };
  const clean = sanitizeCard(dirty);
  assert.deepEqual(Object.keys(clean).sort(), [...CARD_FIELDS].sort());
  assert.deepEqual(clean.work_modes, ["online", "hybrid"]);
  assert.deepEqual(clean.themes, ["ai-agents"]);
  assert.deepEqual(clean.brings, ["javascript", "python"]);
  assert.deepEqual(clean.needs, ["design"]);
  assert.equal(clean.role, "generalist");
  assert.equal(clean.team_size, 6);
  assert.equal(clean.weekly_hours, 1);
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

test("hard eligibility checks adult status, student status, work mode, and deadline", () => {
  const refusal = (card, planningDate = "2027-01-01") => hardEligibility(sanitizeCard(card), DATA.peer, DATA.call, planningDate);
  assert.equal(refusal({ ...CARD, is_adult: false }).code, "adult");
  assert.equal(refusal({ ...CARD, is_student: false }).code, "student_only");
  assert.equal(refusal({ ...CARD, work_modes: ["in-person"] }).code, "mode_mismatch");
  assert.equal(refusal(CARD, "2027-01-11").code, "deadline_passed");
  assert.equal(refusal(CARD), null);
});

test("the default card gets a 90 counter-offer with one team-size conflict", () => {
  const result = score();
  assert.equal(result.status, "needs_check");
  assert.equal(result.eligible, true);
  assert.equal(result.fit_score, 90);
  assert.equal(result.days_left, 10);
  assert.deepEqual(codes(result), ["team_size"]);
  assert.match(result.conflicts[0].message, /team of 4/i);
  assert.match(result.conflicts[0].message, /commit to 3/i);
  assert.ok(result.reasons.some((reason) => reason.includes("AI agents and Open web")));
  assert.ok(result.reasons.some((reason) => reason.includes("You cover what the peer needs")));
  assert.ok(result.reasons.some((reason) => reason.includes("peer covers what you need")));
  assert.ok(result.reasons.some((reason) => reason.includes("Builder")));
  assert.equal(result.counter.proposed_team_size, 3);
  assert.deepEqual(result.counter.roles, [
    { who: "you", role: "builder" },
    { who: "peer", role: "designer" },
    { who: "teammate 3", role: "TBD" },
  ]);
  assert.deepEqual(result.counter.hours, { you: 15, peer: 10, total: 25 });
  assert.deepEqual(result.counter.milestones.map((item) => item.due_date), ["2027-01-05", "2027-01-08", "2027-01-10"]);
  assert.equal(result.counter.milestones.length, 3);
});

test("a team of 3 meets the peer limit and becomes pact_ready with no conflicts", () => {
  const result = score({ ...CARD, team_size: 3 });
  assert.equal(result.status, "pact_ready");
  assert.equal(result.fit_score, 100);
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.counter.proposed_team_size, 3);
});

test("hours, role and skill gaps add conflicts and lower the score", () => {
  const slow = score({ ...CARD, team_size: 3, weekly_hours: 5 });
  assert.ok(codes(slow).includes("hours_gap"));
  assert.equal(slow.fit_score, 87);

  const overlap = score({ ...CARD, team_size: 3, role: "designer" });
  assert.deepEqual(codes(overlap), ["role_overlap"]);
  assert.equal(overlap.fit_score, 89);

  const empty = score({ ...CARD, team_size: 3, brings: [], needs: [] });
  assert.deepEqual(codes(empty), ["skill_gap", "skill_gap"]);
  assert.equal(empty.fit_score, 60);
});

test("a short runway adds too_close but does not refuse the pact", () => {
  const result = score({ ...CARD, team_size: 3 }, "2027-01-10");
  assert.equal(result.eligible, true);
  assert.equal(result.days_left, 1);
  assert.deepEqual(codes(result), ["too_close"]);
  assert.equal(result.fit_score, 95);
});

test("hard refusals return no_pact without a counter-offer", () => {
  const student = score({ ...CARD, is_student: false });
  assert.equal(student.status, "no_pact");
  assert.equal(student.eligible, false);
  assert.equal(student.fit_score, 0);
  assert.equal(student.excluded_code, "student_only");
  assert.equal(student.counter, null);
  assert.match(student.excluded_reason, /current student/i);

  const late = score(CARD, "2027-01-11");
  assert.equal(late.excluded_code, "deadline_passed");
  assert.throws(() => buildPact({ ...CARD, is_student: false }, DATA.peer, DATA.call, "2027-01-01", DATA.labels),
    (error) => error instanceof RelayProtocolError && error.code === "no_pact");
});

test("buildPact returns the call, roles, milestones, clauses and sample label", () => {
  const pact = buildPact(CARD, DATA.peer, DATA.call, "2027-01-01", DATA.labels);
  assert.equal(pact.call.name, "Open Agentic Web Challenge");
  assert.equal(pact.call.deadline_label, "Jan 11, 2027, 8:00 am PT");
  assert.equal(pact.peer_label, "sample_peer");
  assert.equal(pact.peer_display_name, "Sample peer page");
  assert.equal(pact.proposed_team_size, 3);
  assert.equal(pact.fit_score, 90);
  assert.equal(pact.status, "needs_check");
  assert.equal(pact.milestones.length, 3);
  assert.ok(pact.clauses.some((clause) => clause.includes("No meeting, booking, payment or submission")));
  assert.match(pact.note, /has not confirmed this specific pact/i);
  assert.match(pact.where, /Local to this browser tab/i);
});

test("private fields sent in an offer are never echoed in the counter or pact", async () => {
  const dirtyCard = {
    ...CARD,
    name: "Private Name",
    email: "private@example.com",
    school: "Private School",
    github: "private-handle",
    api_key: "SECRET_MARKER_123",
  };
  const agent = createPeerAgent({
    dataUrl: "https://peer.example/data/peer.json",
    fetchImpl: async () => new Response(JSON.stringify(DATA), { status: 200 }),
  });
  const base = { protocol: PROTOCOL, from: STUDENT_AGENT, to: AGENT_NAME, request_id: "x" };
  const counter = await agent.receive({ ...base, type: "offer", planning_date: "2027-01-01", card: dirtyCard });
  const pact = await agent.receive({ ...base, type: "commit", planning_date: "2027-01-01", card: dirtyCard });
  const text = JSON.stringify({ counter, pact });
  assert.equal(counter.type, "counter");
  assert.equal(pact.type, "pact");
  for (const secret of ["Private Name", "private@example.com", "Private School", "private-handle", "SECRET_MARKER_123"]) {
    assert.equal(text.includes(secret), false);
  }
});

test("createPeerAgent loads data once and follows hello, offer, commit", async () => {
  let fetches = 0;
  const events = [];
  const agent = createPeerAgent({
    dataUrl: "https://peer.example/data/peer.json",
    fetchImpl: async (url) => {
      fetches += 1;
      assert.equal(url, "https://peer.example/data/peer.json");
      return new Response(JSON.stringify(DATA), { status: 200 });
    },
    onEvent: (event) => events.push(event),
  });
  const base = { protocol: PROTOCOL, from: STUDENT_AGENT, to: AGENT_NAME };
  const hello = await agent.receive({ ...base, request_id: "h1", type: "hello" });
  assert.equal(hello.type, "ready");
  assert.equal(hello.peer_label, "sample_peer");
  assert.equal(hello.display_name, "Sample peer page");
  assert.match(hello.label_note, /not a real student/i);
  assert.deepEqual(hello.card_fields_read, [...CARD_FIELDS]);
  assert.equal(hello.call.name, "Open Agentic Web Challenge");
  assert.match(hello.disclosure, /does not contact the peer owner/i);

  const counter = await agent.receive({ ...base, request_id: "o1", type: "offer", planning_date: "2027-01-01", card: CARD });
  assert.equal(counter.type, "counter");
  assert.equal(counter.fit_score, 90);
  const pact = await agent.receive({ ...base, request_id: "c1", type: "commit", planning_date: "2027-01-01", card: CARD });
  assert.equal(pact.type, "pact");
  assert.equal(pact.pact.pact_id, "PACT-20270101");
  assert.equal(fetches, 1, "peer data is fetched once");
  assert.equal(events.filter((event) => event.kind === "http" && event.phase === "done").length, 1);
  assert.equal((await agent.info()).call, "Open Agentic Web Challenge");
});

test("createPeerAgent rejects bad protocol, sender, recipient, type, and data", async () => {
  const make = (data = DATA) => createPeerAgent({
    dataUrl: "https://peer.example/data/peer.json",
    fetchImpl: async () => new Response(JSON.stringify(data), { status: 200 }),
  });
  const agent = make();
  const good = { protocol: PROTOCOL, from: STUDENT_AGENT, to: AGENT_NAME, request_id: "x", type: "hello" };
  await assert.rejects(agent.receive(null), (error) => error.code === "bad_message");
  await assert.rejects(agent.receive({ ...good, protocol: "other/1" }), (error) => error.code === "bad_protocol");
  await assert.rejects(agent.receive({ ...good, to: "other" }), (error) => error.code === "bad_recipient");
  await assert.rejects(agent.receive({ ...good, from: "impostor" }), (error) => error.code === "bad_sender");
  await assert.rejects(agent.receive({ ...good, type: "search" }), (error) => error.code === "unknown_type");
  await assert.rejects(make({ ...DATA, schema: "wrong" }).receive(good), (error) => error.code === "bad_data");
  await assert.rejects(make({ ...DATA, peer: null }).receive(good), (error) => error.code === "bad_data");
});

test("planningEnd parses a local day as its UTC end and rejects bad dates", () => {
  assert.equal(planningEnd("2027-01-01"), Date.UTC(2027, 0, 1, 23, 59, 59));
  assert.throws(() => planningEnd("Jan 1"), (error) => error.code === "bad_date");
});
