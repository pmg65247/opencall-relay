/**
 * Team Pact peer agent, published by Site B and loaded by Site A after consent.
 *
 * It has no imports and no DOM access, so it runs the same way in a browser,
 * in Node tests, or from a local server. It reads only the 10 allowlisted
 * fields of a student work card. Extra fields are ignored and never echoed.
 */

export const PROTOCOL = "teampact/1";
export const AGENT_NAME = "peer_pact_agent";
export const STUDENT_AGENT = "student_pact_agent";

export const CARD_FIELDS = Object.freeze([
  "is_adult",
  "is_student",
  "region",
  "work_modes",
  "themes",
  "brings",
  "needs",
  "role",
  "weekly_hours",
  "team_size",
]);

export const THEME_IDS = Object.freeze(["ai-agents", "web", "voice", "dev-tools", "science", "social-good", "open-source"]);
export const SKILL_IDS = Object.freeze(["javascript", "python", "github-pages", "agents", "design", "research", "video", "writing", "data", "voice", "web", "presentation"]);
export const ROLE_IDS = Object.freeze(["builder", "designer", "researcher", "presenter", "data", "generalist"]);
export const WORK_MODES = Object.freeze(["online", "hybrid", "in-person"]);

const MAX_LIST = 8;
const CONFLICT_PENALTY = 5;
const TOO_CLOSE_DAYS = 5;

export class RelayProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RelayProtocolError";
    this.code = code;
  }
}

function uniqueKnown(values, allowed, max = MAX_LIST) {
  if (!Array.isArray(values)) {
    return [];
  }
  return [...new Set(values.map((value) => String(value).toLowerCase().trim()).filter((value) => allowed.includes(value)))].slice(0, max);
}

/**
 * Keep only the 10 work-card fields, with safe types and bounds.
 * Unknown fields are dropped here; they are never stored or returned.
 */
export function sanitizeCard(card) {
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    throw new RelayProtocolError("bad_card", "The work card must be an object.");
  }
  const weekly = Number(card.weekly_hours);
  const teamSize = Number(card.team_size);
  return {
    is_adult: card.is_adult === true,
    is_student: card.is_student === true,
    region: typeof card.region === "string" ? card.region.slice(0, 16) : "unknown",
    work_modes: uniqueKnown(card.work_modes, WORK_MODES, 3),
    themes: uniqueKnown(card.themes, THEME_IDS, 6),
    brings: uniqueKnown(card.brings, SKILL_IDS, MAX_LIST),
    needs: uniqueKnown(card.needs, SKILL_IDS, MAX_LIST),
    role: ROLE_IDS.includes(card.role) ? card.role : "generalist",
    weekly_hours: Number.isFinite(weekly) ? Math.min(40, Math.max(1, Math.trunc(weekly))) : 5,
    team_size: Number.isFinite(teamSize) ? Math.min(6, Math.max(2, Math.trunc(teamSize))) : 2,
  };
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
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function label(labels, id) {
  return labels?.[id] || id;
}

/**
 * Hard checks. Returns null when the peer can consider a pact, or a plain refusal.
 */
export function hardEligibility(card, peer, call, planningDate) {
  if (card.is_adult !== true) {
    return { code: "adult", message: "A team pact needs both people to be 18 or older." };
  }
  if (peer.students_only === true && card.is_student !== true) {
    return { code: "student_only", message: "This peer page looks for a current student teammate." };
  }
  const accepted = Array.isArray(peer.accepts_modes) ? peer.accepts_modes : peer.card.work_modes;
  if (!card.work_modes.some((mode) => accepted.includes(mode))) {
    return { code: "mode_mismatch", message: `This peer accepts ${accepted.join(" or ")} work only.` };
  }
  const deadlineMs = Date.parse(call.deadline);
  if (!Number.isFinite(deadlineMs)) {
    throw new RelayProtocolError("bad_deadline", "The target call has an invalid deadline.");
  }
  if (deadlineMs <= planningEnd(planningDate)) {
    return { code: "deadline_passed", message: "The target call deadline has passed for the planning date." };
  }
  return null;
}

function coverage(brings, needs) {
  const matched = needs.filter((need) => brings.includes(need));
  if (matched.length >= 2) return { points: 15, matched };
  if (matched.length === 1) return { points: 10, matched };
  return { points: 0, matched };
}

/**
 * Score one work card against the peer page, and build the counter-offer.
 * The weights add to 100. A conflict takes 5 points off and marks needs_check.
 */
export function scorePeer(rawCard, peer, call, planningDate, labels = {}) {
  const card = sanitizeCard(rawCard);
  const peerCard = sanitizeCard(peer.card);
  const nowMs = planningEnd(planningDate);
  const deadlineMs = Date.parse(call.deadline);
  const daysLeft = Math.ceil((deadlineMs - nowMs) / 86400000);
  const refusal = hardEligibility(card, peer, call, planningDate);
  if (refusal) {
    return {
      status: "no_pact",
      eligible: false,
      fit_score: 0,
      days_left: daysLeft,
      reasons: [],
      conflicts: [],
      excluded_code: refusal.code,
      excluded_reason: refusal.message,
      counter: null,
    };
  }

  const reasons = [];
  const conflicts = [];
  const themeLabels = labels.themes || labels;
  const skillLabels = labels.skills || labels;
  const roleLabels = labels.roles || labels;

  // Theme fit (0 to 15).
  const sharedThemes = card.themes.filter((theme) => peerCard.themes.includes(theme));
  let themePoints = 0;
  if (sharedThemes.length >= 2) {
    themePoints = 15;
    reasons.push(`Shared themes: ${sharedThemes.map((theme) => label(themeLabels, theme)).join(" and ")}.`);
  } else if (sharedThemes.length === 1) {
    themePoints = 12;
    reasons.push(`One shared theme: ${label(themeLabels, sharedThemes[0])}.`);
  } else {
    reasons.push("No shared theme.");
  }

  // Two-way complement fit (0 to 30).
  const youCover = coverage(card.brings, peerCard.needs);
  const peerCovers = coverage(peerCard.brings, card.needs);
  const complementPoints = youCover.points + peerCovers.points;
  if (youCover.matched.length) {
    reasons.push(`You cover what the peer needs: ${youCover.matched.map((id) => label(skillLabels, id)).join(", ")}.`);
  } else {
    conflicts.push({ code: "skill_gap", message: "Your card does not cover any skill the peer asks for." });
  }
  if (peerCovers.matched.length) {
    reasons.push(`The peer covers what you need: ${peerCovers.matched.map((id) => label(skillLabels, id)).join(", ")}.`);
  } else {
    conflicts.push({ code: "skill_gap", message: "The peer does not bring any skill your card asks for." });
  }

  // Hours fit (0 to 12).
  const minHours = Number.isFinite(peer.min_hours) ? peer.min_hours : 1;
  let hoursPoints = 12;
  if (card.weekly_hours < minHours) {
    hoursPoints = 4;
    conflicts.push({ code: "hours_gap", message: `The peer asks for at least ${minHours} focus hours a week; your card says ${card.weekly_hours}.` });
  } else {
    reasons.push(`Weekly hours: you ${card.weekly_hours}, peer ${peerCard.weekly_hours}.`);
  }

  // Role fit (0 to 8).
  const rolesWanted = Array.isArray(peer.roles_wanted) ? peer.roles_wanted : [];
  let rolePoints = 2;
  if (rolesWanted.includes(card.role)) {
    rolePoints = 8;
    reasons.push(`Your role, ${label(roleLabels, card.role)}, is the role this peer is looking for.`);
  } else if (card.role !== peerCard.role) {
    rolePoints = 5;
  } else {
    conflicts.push({ code: "role_overlap", message: `Both cards name the ${label(roleLabels, card.role)} role. Split the roles before you start.` });
  }

  // Team size fit (0 to 5).
  const teamMax = Number.isFinite(peer.team_max) ? peer.team_max : peerCard.team_size;
  let teamPoints = 5;
  let proposedTeamSize = Math.min(card.team_size, teamMax);
  if (card.team_size > teamMax) {
    teamPoints = 0;
    conflicts.push({
      code: "team_size",
      message: `Your card says a team of ${card.team_size}. The peer can commit to ${teamMax}. The counter-offer proposes ${proposedTeamSize}.`,
    });
  } else {
    reasons.push(`Team size ${card.team_size} is within the peer's limit of ${teamMax}.`);
  }

  // Short runway is a conflict, not a refusal.
  if (daysLeft < TOO_CLOSE_DAYS) {
    conflicts.push({ code: "too_close", message: `Only ${daysLeft} day(s) are left before the call closes.` });
  }

  const rawScore = 30 + themePoints + complementPoints + hoursPoints + rolePoints + teamPoints - CONFLICT_PENALTY * conflicts.length;
  const fitScore = Math.max(0, Math.min(100, rawScore));
  const status = conflicts.length ? "needs_check" : "pact_ready";

  const roles = [{ who: "you", role: card.role }];
  roles.push({ who: "peer", role: peerCard.role });
  if (proposedTeamSize > 2) {
    roles.push({ who: "teammate 3", role: "TBD" });
  }
  if (proposedTeamSize > 3) {
    roles.push({ who: "teammate 4", role: "TBD" });
  }

  const fractions = [0.35, 0.65, 0.93];
  const milestoneText = [
    ["Lock the demo scope", "Agree the one-page story, the repo and who owns each part."],
    ["Working two-site demo", "Manifest, agent module, consent cards and the live log work end to end."],
    ["Record and submit early", "Public video under 2:00, text and screenshots; submit before the deadline."],
  ];
  const milestones = milestoneText.map(([title, detail], index) => ({
    due_date: addDays(planningDate, Math.max(1, Math.round(daysLeft * fractions[index]))),
    title,
    detail,
  }));

  return {
    status,
    eligible: true,
    fit_score: fitScore,
    days_left: daysLeft,
    reasons,
    conflicts,
    excluded_code: null,
    excluded_reason: null,
    counter: {
      proposed_team_size: proposedTeamSize,
      roles,
      hours: {
        you: card.weekly_hours,
        peer: peerCard.weekly_hours,
        total: card.weekly_hours + peerCard.weekly_hours,
      },
      milestones,
      note: "Counter-offer only. Both people still confirm before any contact details are shared.",
    },
  };
}

/** Build the local pact document from a scored counter-offer. */
export function buildPact(rawCard, peer, call, planningDate, labels = {}) {
  const card = sanitizeCard(rawCard);
  const score = scorePeer(card, peer, call, planningDate, labels);
  if (!score.eligible) {
    throw new RelayProtocolError("no_pact", score.excluded_reason || "This peer page cannot offer a pact for this card.");
  }
  return {
    pact_id: `PACT-${planningDate.replaceAll("-", "")}`,
    call: {
      id: call.id,
      name: call.name,
      organizer: call.organizer,
      deadline: call.deadline,
      deadline_label: call.deadline_label,
      url: call.url,
      rules_url: call.rules_url,
    },
    peer_label: peer.label,
    peer_display_name: peer.display_name,
    planning_date: planningDate,
    status: score.status,
    fit_score: score.fit_score,
    proposed_team_size: score.counter.proposed_team_size,
    roles: score.counter.roles,
    hours: score.counter.hours,
    milestones: score.counter.milestones,
    conflicts: score.conflicts,
    clauses: [
      "This is a draft. No meeting, booking, payment or submission is created.",
      "Contact details stay on each person's own page until both people agree to share them.",
      "Either person can decline before the first milestone.",
      "Confirm every call fact on the official page before you submit.",
    ],
    where: "Local to this browser tab. Nothing is sent to the peer, a platform or the organizer.",
    note: "The peer page set standing rules. Its owner has not confirmed this specific pact. A real teammate must still confirm on their own page before contact details are shared.",
  };
}

function validateData(data) {
  if (!data || typeof data !== "object") {
    throw new RelayProtocolError("bad_data", "The peer data file is not an object.");
  }
  if (data.schema !== "teampact-peer/1") {
    throw new RelayProtocolError("bad_data", "The peer data file uses an unknown schema.");
  }
  if (!data.peer || typeof data.peer !== "object" || !data.peer.card) {
    throw new RelayProtocolError("bad_data", "The peer data file has no peer card.");
  }
  if (!data.call || typeof data.call !== "object" || !data.call.deadline) {
    throw new RelayProtocolError("bad_data", "The peer data file has no target call.");
  }
  sanitizeCard(data.peer.card);
}

/**
 * Create the deterministic peer agent. It fetches the peer data once on first
 * use and passes each HTTP read to onEvent.
 */
export function createPeerAgent({ dataUrl, fetchImpl = fetch, manifest, onEvent = () => {} } = {}) {
  if (!dataUrl) {
    throw new RelayProtocolError("bad_config", "createPeerAgent needs dataUrl.");
  }
  let loaded = null;
  let loading = null;

  async function load() {
    if (loaded) {
      return loaded;
    }
    if (loading) {
      return loading;
    }
    loading = (async () => {
      const started = performance.now();
      onEvent({ kind: "http", method: "GET", url: dataUrl, label: "Peer card data", phase: "start" });
      let response;
      try {
        response = await fetchImpl(dataUrl, { mode: "cors", credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
      } catch (error) {
        onEvent({ kind: "http", method: "GET", url: dataUrl, label: "Peer card data", phase: "error", error: error.message || String(error) });
        throw new Error(`Could not fetch ${dataUrl}. The peer page may be offline, or it may not allow cross-origin reads (CORS).`);
      }
      if (!response.ok) {
        onEvent({ kind: "http", method: "GET", url: dataUrl, label: "Peer card data", phase: "error", status: response.status });
        throw new Error(`${dataUrl} returned HTTP ${response.status}. Check the peer page URL.`);
      }
      const text = await response.text();
      onEvent({
        kind: "http",
        method: "GET",
        url: dataUrl,
        label: "Peer card data",
        phase: "done",
        status: response.status,
        bytes: new TextEncoder().encode(text).length,
        ms: Math.max(0, Math.round(performance.now() - started)),
      });
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new RelayProtocolError("bad_data", "The peer data file is not valid JSON.");
      }
      validateData(data);
      loaded = data;
      return data;
    })();
    try {
      return await loading;
    } catch (error) {
      loading = null;
      throw error;
    }
  }

  return {
    agent: AGENT_NAME,
    protocol: PROTOCOL,
    manifest,
    load,
    async receive(message) {
      if (!message || typeof message !== "object") {
        throw new RelayProtocolError("bad_message", "The peer agent got an empty message.");
      }
      if (message.protocol !== PROTOCOL) {
        throw new RelayProtocolError("bad_protocol", `The peer agent expects protocol ${PROTOCOL}.`);
      }
      if (message.to !== AGENT_NAME) {
        throw new RelayProtocolError("bad_recipient", `This message is addressed to ${String(message.to)}.`);
      }
      if (message.from !== STUDENT_AGENT) {
        throw new RelayProtocolError("bad_sender", `This message came from ${String(message.from)}.`);
      }
      const data = await load();
      const planningDate = message.planning_date || data.checked_on;
      const replyBase = {
        protocol: PROTOCOL,
        from: AGENT_NAME,
        to: STUDENT_AGENT,
        in_reply_to: message.request_id || null,
      };
      if (message.type === "hello") {
        return {
          ...replyBase,
          type: "ready",
          agent: AGENT_NAME,
          display_name: data.peer.display_name,
          peer_label: data.peer.label,
          label_note: data.peer.note,
          capabilities: ["hello", "offer", "commit"],
          checked_on: data.checked_on,
          card_fields_read: [...CARD_FIELDS],
          call: {
            id: data.call.id,
            name: data.call.name,
            organizer: data.call.organizer,
            deadline: data.call.deadline,
            deadline_label: data.call.deadline_label,
            url: data.call.url,
            rules_url: data.call.rules_url,
          },
          disclosure: "This is a sample peer page. Its agent applies the rules its owner published. It does not contact the peer owner.",
        };
      }
      if (message.type === "offer") {
        const score = scorePeer(message.card, data.peer, data.call, planningDate, data.labels);
        return {
          ...replyBase,
          type: "counter",
          planning_date: planningDate,
          peer_label: data.peer.label,
          ...score,
        };
      }
      if (message.type === "commit") {
        const pact = buildPact(message.card, data.peer, data.call, planningDate, data.labels);
        return { ...replyBase, type: "pact", planning_date: planningDate, pact };
      }
      throw new RelayProtocolError("unknown_type", `Unknown message type: ${String(message.type)}.`);
    },
    async info() {
      const data = await load();
      return { agent: AGENT_NAME, protocol: PROTOCOL, peer_label: data.peer.label, call: data.call.name, checked_on: data.checked_on };
    },
  };
}
