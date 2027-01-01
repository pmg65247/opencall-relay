// Site actions for the optional model-backed assistant on Site A.
// The Relay Console above does not use these; it uses relay/student-agent.js.
// Only the action names in agent-manifest.json "actions.agentTools" become tools.
import { buildStudentCard, checkLocalConstraints, PRIVATE_FIELDS_NEVER_SHARED } from "./relay/student-agent.js";

const PACTS_KEY = "opencall.relay.locked-pacts.v1";
const TARGET = Object.freeze({
  id: "cognizant-open-agentic-web",
  name: "Open Agentic Web Challenge",
  organizer: "Cognizant AI Lab",
  deadline: "2027-01-11T08:00:00-08:00",
  deadline_label: "Jan 11, 2027, 8:00 am PT",
  url: "https://cognizant-agenticweb.devpost.com/",
  rules_url: "https://cognizant-agenticweb.devpost.com/rules",
  checked_on: "2026-12-25",
});
const STUDENT_CARD = Object.freeze(buildStudentCard({
  themes: ["ai-agents", "web"],
  brings: ["javascript", "python", "github-pages", "agents"],
  needs: ["design", "research", "video"],
  role: "builder",
  weeklyHours: 15,
  teamSize: 4,
}));

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function storageGet(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function readLockedPacts() {
  try {
    const parsed = JSON.parse(storageGet(PACTS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.lockPactAction());
  }

  static readStateAction() {
    return {
      name: "read_student_state",
      description: "Read the demo student work card, the hard limits kept on the student side, the private fields that never leave this page, the real target call facts, and pact drafts already locked in this browser, plus today's date. Call it before answering about the student card, the target call, or before locking a draft. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  static readState() {
    return {
      student: {
        name: "Pushpit Maggo",
        github: "pmg65247",
        school: "UNC, first-year student",
        region: "North Carolina, USA",
      },
      student_card: { ...STUDENT_CARD },
      never_shared: [...PRIVATE_FIELDS_NEVER_SHARED],
      local_constraints: checkLocalConstraints(STUDENT_CARD),
      target_call: { ...TARGET },
      locked_pacts: readLockedPacts(),
      today: localDate(),
      relay_console_note: "The Relay Console above performs the live cross-site ask with the peer page. This chat can explain the card and lock a local draft, but it does not fetch another site and it does not send or post anything.",
    };
  }

  static lockPactAction() {
    return {
      name: "lock_team_pact",
      description: "Lock a local team pact draft for the Open Agentic Web Challenge, with the chosen team size and a short note, in this browser. Call it only when the visitor asks to lock, save, or freeze a draft and gives a short note. First call website_read_student_state for the current target call and card. The browser asks the visitor to confirm. Nothing is emailed, posted, or submitted, and a locked draft cannot be edited or removed from this page. Returns the receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["teamSize", "summary"],
        properties: {
          teamSize: {
            type: "integer",
            minimum: 2,
            maximum: 4,
            description: "The team size in the local draft: 2, 3 or 4.",
          },
          summary: {
            type: "string",
            minLength: 1,
            maxLength: 280,
            description: "A short note from the visitor about why they want this pact.",
          },
        },
      },
      execute: SiteActions.lockPact,
    };
  }

  static lockPact(args) {
    const teamSize = Number(args?.teamSize);
    const summary = String(args?.summary || "").trim();
    if (!Number.isInteger(teamSize) || teamSize < 2 || teamSize > 4) {
      return { ok: false, reason: "Choose a team size of 2, 3 or 4." };
    }
    if (!summary || summary.length > 280) {
      return { ok: false, reason: "Add a short note of 1 to 280 characters." };
    }
    const existing = readLockedPacts();
    if (existing.some((pact) => pact.call_id === TARGET.id)) {
      return { ok: false, reason: `A local pact draft for ${TARGET.name} is already locked in this browser.` };
    }
    const pact = {
      pact_id: `PACT-${Date.now().toString(36).toUpperCase()}`,
      call_id: TARGET.id,
      call_name: TARGET.name,
      deadline_label: TARGET.deadline_label,
      team_size: teamSize,
      summary,
      locked_at: new Date().toISOString(),
      where: "Stored only in this browser's local storage for this demo.",
      sent: false,
    };
    const stored = storageSet(PACTS_KEY, JSON.stringify([...existing, pact]));
    return {
      ok: true,
      locked: true,
      pact,
      persisted: stored,
      note: "Nothing was emailed, posted, or submitted. This draft is locked in this browser only.",
    };
  }
}

export const registerActions = SiteActions.registerActions;
export { SiteActions };
