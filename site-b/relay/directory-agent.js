/**
 * OpenCall Relay directory agent.
 *
 * This module is published by Site B and loaded by Site A after the visitor
 * approves contact. It has no imports and no DOM access, so it runs the same
 * way in a browser, in Node tests, or from a local server.
 *
 * The agent reads only the allowlisted fields of a student card. Extra fields
 * are ignored and never echoed back.
 */

export const PROTOCOL = "opencall-relay/1";
export const AGENT_NAME = "directory_agent";

export const CARD_FIELDS = Object.freeze([
  "age_band",
  "is_adult",
  "is_student",
  "region",
  "work_modes",
  "travel",
  "themes",
  "team_size",
  "weekly_hours",
  "stack",
]);

const THEME_IDS = new Set([
  "ai-agents", "voice", "dev-tools", "science", "web", "gaming", "xr",
  "data", "social-good", "open-source", "open-innovation", "any",
]);
const WORK_MODES = new Set(["online", "hybrid", "in-person"]);
const TRAVEL_MODES = new Set(["none", "with_support"]);
const MAX_SHORTLIST = 3;
const TOO_CLOSE_DAYS = 7;
const TEAM_LIMIT_SCORE = 6;
const CONFLICT_PENALTY = 5;

export class RelayProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RelayProtocolError";
    this.code = code;
  }
}

/**
 * Keep only the fields a directory needs, with safe types and bounds.
 * Unknown fields are dropped here; they are never stored or returned.
 */
export function sanitizeCard(card) {
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    throw new RelayProtocolError("bad_card", "The student card must be an object.");
  }
  const themes = Array.isArray(card.themes)
    ? [...new Set(card.themes.filter((theme) => THEME_IDS.has(theme)))].slice(0, 8)
    : [];
  const workModes = Array.isArray(card.work_modes)
    ? [...new Set(card.work_modes.filter((mode) => WORK_MODES.has(mode)))]
    : [];
  const stack = Array.isArray(card.stack)
    ? [...new Set(card.stack.map((item) => String(item).toLowerCase().trim()).filter(Boolean))].slice(0, 12)
    : [];
  const weekly = Number(card.weekly_hours);
  const teamSize = Number(card.team_size);
  return {
    age_band: typeof card.age_band === "string" ? card.age_band.slice(0, 12) : "unknown",
    is_adult: card.is_adult === true,
    is_student: card.is_student === true,
    region: typeof card.region === "string" ? card.region.slice(0, 16) : "unknown",
    work_modes: workModes,
    travel: TRAVEL_MODES.has(card.travel) ? card.travel : "none",
    themes,
    team_size: Number.isFinite(teamSize) ? Math.min(8, Math.max(1, Math.trunc(teamSize))) : 1,
    weekly_hours: Number.isFinite(weekly) ? Math.min(60, Math.max(1, Math.trunc(weekly))) : 5,
    stack,
  };
}

function ageBandMin(ageBand) {
  const first = String(ageBand).split("-").map(Number)[0];
  return Number.isFinite(first) ? first : 0;
}

function regionAllows(scope, region) {
  const text = String(scope || "").toLowerCase();
  if (text.includes("any country") || text.includes("global") || text.includes("anyone")) {
    return true;
  }
  if (text.startsWith("us") || text.includes("united states")) {
    return String(region || "").toUpperCase().startsWith("US");
  }
  return false;
}

/** Parse YYYY-MM-DD as the end of that day in UTC. */
export function planningEnd(day) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ""));
  if (!match) {
    throw new RelayProtocolError("bad_date", "planning_date must use YYYY-MM-DD.");
  }
  const [, y, m, d] = match.map(Number);
  return Date.UTC(y, m - 1, d, 23, 59, 59);
}

function addDays(day, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ""));
  if (!match) {
    return day;
  }
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

function shortLabel(theme, labels) {
  return labels[theme] || theme;
}

function unique(values) {
  return [...new Set(values)];
}

/**
 * Check hard eligibility. A failed check means the call is not offered to this student.
 * Returns null when eligible, or {code, message} when not.
 */
export function hardEligibility(call, rawCard) {
  const card = sanitizeCard(rawCard);
  const eligibility = call.eligibility || {};
  const minAge = Number.isFinite(eligibility.min_age) ? eligibility.min_age : null;

  if (minAge !== null) {
    if (minAge >= 18 && !card.is_adult) {
      return { code: "age", message: `Requires age ${minAge}+; the card does not confirm that.` };
    }
    if (ageBandMin(card.age_band) > 0 && ageBandMin(card.age_band) < minAge) {
      return { code: "age", message: `Requires age ${minAge}+; the card's age band is ${card.age_band}.` };
    }
  }
  if (eligibility.students_only === true && !card.is_student) {
    return { code: "student_only", message: "Open to students only; the card does not confirm student status." };
  }
  if (!regionAllows(eligibility.region_scope, card.region)) {
    return { code: "region", message: `Region does not allow ${card.region}.` };
  }
  return null;
}

/**
 * Score one call for one student card.
 * The weights add to 50; a base of 50 makes 100 the best possible score.
 * Each conflict takes 5 points off, but never removes a call that passes eligibility.
 */
export function scoreCall(call, rawCard, planningDate, meta = {}) {
  const card = sanitizeCard(rawCard);
  const labels = meta.theme_labels || {};
  const nowMs = planningEnd(planningDate);
  const deadlineMs = Date.parse(call.deadline);
  const daysLeft = Math.ceil((deadlineMs - nowMs) / 86400000);
  const eligibility = call.eligibility || {};

  if (!Number.isFinite(deadlineMs)) {
    throw new RelayProtocolError("bad_deadline", `Call ${call.id} has an invalid deadline.`);
  }

  const exclusion = hardEligibility(call, card);
  if (exclusion) {
    return {
      call_id: call.id,
      status: "ineligible",
      eligible: false,
      fit_score: 0,
      reasons: [],
      conflicts: [],
      excluded_reason: exclusion.message,
      excluded_code: exclusion.code,
      days_left: daysLeft,
      pitch_outline: [],
      apply_checklist: [],
    };
  }
  if (deadlineMs <= nowMs) {
    return {
      call_id: call.id,
      status: "closed",
      eligible: false,
      fit_score: 0,
      reasons: [],
      conflicts: [],
      excluded_reason: "Deadline has passed for the planning date.",
      excluded_code: "deadline_passed",
      days_left: daysLeft,
      pitch_outline: [],
      apply_checklist: [],
    };
  }

  const reasons = [];
  const conflicts = [];

  // Theme fit (0 to 18).
  let themeScore = 0;
  if (call.themes.includes("any")) {
    themeScore = 8;
    reasons.push("Open theme: any software project fits.");
  } else {
    const matches = call.themes.filter((theme) => card.themes.includes(theme));
    if (matches.length >= 2) {
      themeScore = 18;
      reasons.push(`Strong theme match: ${matches.map((theme) => shortLabel(theme, labels)).join(" and ")}.`);
    } else if (matches.length === 1) {
      themeScore = 15;
      reasons.push(`Theme match: ${shortLabel(matches[0], labels)}.`);
    } else {
      reasons.push("No overlap with your preferred themes.");
    }
  }

  // Format and travel fit (0 to 8).
  let formatScore = 0;
  const canOnline = call.format === "online" || call.format === "hybrid";
  if (canOnline) {
    formatScore = 8;
    reasons.push(call.format === "online" ? "Online: no travel needed." : "Hybrid: online option, no travel needed.");
  } else if (card.travel === "with_support" && ["yes", "stipend"].includes(call.travel_support)) {
    formatScore = 6;
    reasons.push("In person, with travel support.");
  } else {
    conflicts.push({ code: "travel", message: "Needs travel, and the card asks for funded travel." });
  }

  // Team fit (0 to 6).
  let teamScore = TEAM_LIMIT_SCORE;
  const teamMax = eligibility.team_max;
  if (Number.isFinite(teamMax)) {
    if (card.team_size <= teamMax) {
      teamScore = TEAM_LIMIT_SCORE;
      reasons.push(`Team size ${card.team_size} fits the limit of ${teamMax}.`);
    } else {
      teamScore = 0;
      conflicts.push({ code: "team_size", message: `Team size ${card.team_size} is over the limit of ${teamMax}.` });
    }
  } else {
    reasons.push("No team-size limit found; solo or small team is allowed.");
  }

  // Tool fit (0 to 8).
  let toolScore = 8;
  const tools = Array.isArray(call.tools_required) ? call.tools_required : [];
  if (tools.length === 0) {
    toolScore = 8;
    reasons.push("No required tool: your current stack fits.");
  } else if (tools.some((tool) => card.stack.includes(tool))) {
    toolScore = 8;
    reasons.push(`Tool overlap: ${tools.filter((tool) => card.stack.includes(tool)).join(", ")}.`);
  } else {
    toolScore = 2;
    conflicts.push({ code: "tool_requirement", message: `Requires ${tools.join(" + ")}, which is not in your stack.` });
  }

  // Time fit (0 to 10: 6 for enough capacity plus 4 for at least two weeks of runway).
  const effortHours = Number.isFinite(call.effort_hours) ? call.effort_hours : 15;
  const capacityHours = card.weekly_hours * Math.max(0, daysLeft) / 7;
  let timeScore = 0;
  if (capacityHours >= effortHours) {
    timeScore += 6;
  } else {
    conflicts.push({
      code: "not_enough_time",
      message: `About ${Math.floor(capacityHours)} focus hours fit before the deadline; this build needs about ${effortHours}.`,
    });
  }
  if (daysLeft >= 14) {
    timeScore += 4;
  }
  if (daysLeft < TOO_CLOSE_DAYS) {
    conflicts.push({ code: "too_close", message: `Too close: ${daysLeft} day(s) left; plan for at least ${TOO_CLOSE_DAYS}.` });
  } else if (timeScore >= 6) {
    reasons.push(daysLeft >= 14 ? `Time fits: about ${daysLeft} days left.` : `Time fits: ${daysLeft} days left.`);
  }

  const score = Math.max(0, Math.min(100, Math.round(
    50 + themeScore + formatScore + teamScore + toolScore + timeScore - conflicts.length * CONFLICT_PENALTY,
  )));

  const status = conflicts.length === 0 ? "eligible" : "needs_check";
  return {
    call_id: call.id,
    status,
    eligible: true,
    fit_score: score,
    reasons,
    conflicts,
    days_left: daysLeft,
    pitch_outline: Array.isArray(call.pitch_outline) ? call.pitch_outline.slice(0, 3) : [],
    apply_checklist: Array.isArray(call.apply_checklist) ? call.apply_checklist.slice(0, 5) : [],
  };
}

/**
 * Run a full search. Excluded calls are returned separately so the student can
 * see why a call was left out.
 */
export function searchDirectory(data, card, options = {}) {
  const planningDate = options.planning_date || new Date().toISOString().slice(0, 10);
  const limit = Math.min(10, Math.max(1, Math.trunc(Number(options.limit) || 5)));
  const results = data.calls.map((call) => scoreCall(call, card, planningDate, data));
  const eligible = results
    .filter((result) => result.eligible)
    .sort((a, b) => b.fit_score - a.fit_score
      || Date.parse(callById(data, a.call_id).deadline) - Date.parse(callById(data, b.call_id).deadline));
  const excluded = results.filter((result) => !result.eligible);

  return {
    planning_date: planningDate,
    total_calls: data.calls.length,
    matches: eligible.slice(0, limit).map((result) => decorate(data, result)),
    also_eligible: eligible.slice(limit).map((result) => decorate(data, result)),
    excluded: excluded.map((result) => ({
      ...decorate(data, result),
      excluded_reason: result.excluded_reason,
      excluded_code: result.excluded_code,
    })),
  };
}

function callById(data, id) {
  return data.calls.find((call) => call.id === id);
}

function decorate(data, result) {
  const call = callById(data, result.call_id);
  return {
    ...result,
    name: call.name,
    organizer: call.organizer,
    deadline: call.deadline,
    deadline_label: call.deadline_label,
    prize: call.prize,
    url: call.url,
    rules_url: call.rules_url,
    format: call.format,
    format_note: call.format_note,
    travel_note: call.travel_note,
    tools_note: call.tools_note,
    themes: call.themes,
    theme_labels: call.themes.map((theme) => (data.theme_labels || {})[theme] || theme),
    submission: call.submission,
    effort_hours: call.effort_hours,
    confidence: call.confidence,
    verified_on: call.verified_on,
    notes: call.notes,
    next_deadline_after: call.id === "future-agi-hacks" ? "2026-12-31" : null,
    next_deadline_note: call.id === "future-agi-hacks" ? "Register by Dec 31, 2026, 11:59 pm IST." : null,
  };
}

/**
 * Build a short, tailored plan for the calls the student chose.
 */
export function negotiatePlan(data, card, shortlist, planningDate) {
  const cleanCard = sanitizeCard(card);
  const ids = unique(Array.isArray(shortlist) ? shortlist.filter((id) => typeof id === "string") : []);
  if (ids.length === 0) {
    throw new RelayProtocolError("empty_shortlist", "Choose at least one call before asking for a plan.");
  }
  if (ids.length > MAX_SHORTLIST) {
    throw new RelayProtocolError("shortlist_too_long", `Choose at most ${MAX_SHORTLIST} calls for one application pack.`);
  }
  const scored = new Map(
    data.calls.map((call) => [call.id, scoreCall(call, cleanCard, planningDate, data)]),
  );
  const items = [];
  for (const id of ids) {
    const call = callById(data, id);
    const result = scored.get(id);
    if (!call || !result) {
      throw new RelayProtocolError("unknown_call", `The directory has no call with id ${id}.`);
    }
    if (!result.eligible) {
      throw new RelayProtocolError("not_eligible", `${call.name} is not eligible: ${result.excluded_reason}`);
    }
    const checks = [...(call.apply_checklist || [])];
    if (call.eligibility && call.eligibility.note) {
      checks.unshift(`Confirm eligibility on the official page: ${call.eligibility.note}`);
    }
    checks.push("Re-check the deadline and timezone on the official page before you submit.");
    items.push({
      call_id: id,
      name: call.name,
      deadline_label: call.deadline_label,
      url: call.url,
      fit_score: result.fit_score,
      status: result.status,
      pitch_outline: result.pitch_outline,
      conflicts: result.conflicts,
      checks: unique(checks).slice(0, 7),
    });
  }
  const scores = [...scored.values()].filter((result) => result.eligible).map((result) => result.fit_score);
  return {
    planning_date: planningDate,
    shortlist: items,
    note: scores.length
      ? "This is a planning aid. It is not an eligibility decision or a submission. Confirm every fact on the official page."
      : "No eligible calls were found for this card.",
  };
}

/**
 * Create a directory agent bound to one published calls file.
 * The returned agent accepts protocol messages one at a time.
 */
export function createDirectoryAgent({ dataUrl, fetchImpl = globalThis.fetch, manifest = null, onEvent = () => {} } = {}) {
  if (!dataUrl) {
    throw new RelayProtocolError("missing_data_url", "The directory agent needs a dataUrl.");
  }
  if (typeof fetchImpl !== "function") {
    throw new RelayProtocolError("missing_fetch", "The directory agent needs fetch.");
  }
  let data = null;
  let loading = null;

  async function load() {
    if (data) {
      return data;
    }
    if (!loading) {
      loading = (async () => {
        const started = performance.now();
        let response;
        try {
          response = await fetchImpl(dataUrl, { credentials: "same-origin", mode: "cors" });
        } catch (error) {
          onEvent({ kind: "http", method: "GET", url: dataUrl, label: "Directory calls data", phase: "error", error: error.message || String(error) });
          throw new RelayProtocolError("data_fetch", "Could not fetch the directory calls data. Check CORS and connectivity.");
        }
        if (!response.ok) {
          onEvent({ kind: "http", method: "GET", url: dataUrl, label: "Directory calls data", phase: "error", status: response.status });
          throw new RelayProtocolError("data_http", `Directory data returned HTTP ${response.status}.`);
        }
        const text = await response.text();
        let value;
        try {
          value = JSON.parse(text);
        } catch {
          throw new RelayProtocolError("bad_data", "Directory data is not valid JSON.");
        }
        onEvent({
          kind: "http", method: "GET", url: dataUrl, label: "Directory calls data", phase: "done",
          status: response.status, bytes: new TextEncoder().encode(text).length,
          ms: Math.max(0, Math.round(performance.now() - started)),
        });
        if (!value || value.schema !== "opencall-directory/1" || !Array.isArray(value.calls)) {
          throw new RelayProtocolError("bad_data", "Directory data is not an opencall-directory/1 document.");
        }
        data = value;
        return data;
      })();
    }
    try {
      return await loading;
    } catch (error) {
      loading = null;
      throw error;
    }
  }

  function reply(request, type, payload) {
    return {
      protocol: PROTOCOL,
      from: AGENT_NAME,
      to: "student_portfolio_agent",
      in_reply_to: request.request_id || null,
      type,
      ...payload,
    };
  }

  async function receive(message) {
    if (!message || typeof message !== "object" || message.protocol !== PROTOCOL) {
      throw new RelayProtocolError("bad_protocol", `Messages must use protocol ${PROTOCOL}.`);
    }
    if (message.to !== AGENT_NAME) {
      throw new RelayProtocolError("wrong_recipient", `This agent only accepts messages addressed to ${AGENT_NAME}.`);
    }
    const loaded = await load();
    const requestId = typeof message.request_id === "string" ? message.request_id.slice(0, 80) : null;
    const request = { ...message, request_id: requestId };

    if (message.type === "hello") {
      return reply(request, "ready", {
        agent: AGENT_NAME,
        display_name: "Relay Directory Agent",
        capabilities: ["hello", "search", "negotiate"],
        calls_loaded: loaded.calls.length,
        checked_on: loaded.checked_on,
        card_fields_read: [...CARD_FIELDS],
        disclosure: "My module and data were loaded over HTTP from the directory site. I read only the 10 allowed student-card fields and never echo the card back.",
      });
    }
    if (message.type === "search") {
      const card = sanitizeCard(message.card);
      const planningDate = message.planning_date || loaded.checked_on;
      const result = searchDirectory(loaded, card, {
        planning_date: planningDate,
        limit: message.limit,
      });
      return reply(request, "matches", {
        ...result,
        card_fields_read: [...CARD_FIELDS],
        method: "Deterministic rules. No LLM key was used.",
      });
    }
    if (message.type === "negotiate") {
      const card = sanitizeCard(message.card);
      const planningDate = message.planning_date || loaded.checked_on;
      const plan = negotiatePlan(loaded, card, message.shortlist, planningDate);
      return reply(request, "plan", plan);
    }
    throw new RelayProtocolError("unknown_type", `Unknown message type: ${String(message.type)}.`);
  }

  return {
    agent: AGENT_NAME,
    protocol: PROTOCOL,
    manifest: manifest ? { brand: manifest.brand || null, network: manifest.networks?.[0]?.name || null } : null,
    load,
    receive,
    info() {
      return {
        agent: AGENT_NAME,
        protocol: PROTOCOL,
        data_url: dataUrl,
        loaded: Boolean(data),
        calls_loaded: data ? data.calls.length : 0,
      };
    },
  };
}

export { addDays, MAX_SHORTLIST, TOO_CLOSE_DAYS };
