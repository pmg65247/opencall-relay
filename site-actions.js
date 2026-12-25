// Site actions for the optional model-backed assistant on Site A.
// The Relay Console above does not use these; it uses relay/student-agent.js.
// Only the action names in agent-manifest.json "actions.agentTools" become tools.
import { CALL_IDS } from "./relay/directory-ids.js";

const PACKS_KEY = "opencall.relay.locked-packs.v1";
const STUDENT_CARD = Object.freeze({
  age_band: "18-19",
  is_adult: true,
  is_student: true,
  region: "US-NC",
  work_modes: ["online", "hybrid"],
  travel: "with_support",
  themes: ["ai-agents", "voice", "dev-tools", "science"],
  team_size: 4,
  weekly_hours: 15,
  stack: ["javascript", "python", "github-pages"],
});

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

function readLockedPacks() {
  try {
    const parsed = JSON.parse(storageGet(PACKS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.lockPackAction());
  }

  static readStateAction() {
    return {
      name: "read_student_state",
      description: "Read the demo student card, the hard limits kept on the student side, the real call IDs used by this demo, packs already locked in this browser, and today's date. Call it before answering about the student, before choosing a call ID, or before locking a pack. Changes nothing.",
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
      never_shared: ["email", "API keys", "exact address", "private notes"],
      hard_limits: [
        "Must be 18 or older",
        "Must accept current students",
        "Must be online, or fund travel",
        "Needs at least 7 days before the deadline",
        "Must fit a small team of up to 4 or allow solo entry",
      ],
      call_ids: [...CALL_IDS],
      locked_packs: readLockedPacks(),
      today: localDate(),
      relay_console_note: "The Relay Console above performs the live directory lookup. This chat can explain the card and lock a local pack, but it does not fetch Site B itself and it does not send or post anything.",
    };
  }

  static lockPackAction() {
    return {
      name: "lock_application_pack",
      description: "Lock one to three real call IDs and a short note into a local application pack stored in this browser. Call it only when the visitor asks to lock, save, or freeze a pack and has named the calls. First call website_read_student_state and use its call_ids. The browser asks the visitor to confirm. Nothing is emailed, posted, or submitted, and a locked pack cannot be edited or removed from this page. Returns the receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["calls", "summary"],
        properties: {
          calls: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: {
              type: "string",
              enum: [...CALL_IDS],
            },
            description: "One to three call IDs from website_read_student_state.",
          },
          summary: {
            type: "string",
            minLength: 1,
            maxLength: 280,
            description: "A short note from the visitor about why these calls were chosen.",
          },
        },
      },
      execute: SiteActions.lockPack,
    };
  }

  static lockPack(args) {
    const calls = [...new Set(Array.isArray(args?.calls) ? args.calls : [])];
    const summary = String(args?.summary || "").trim();
    if (calls.length < 1 || calls.length > 3) {
      return { ok: false, reason: "Choose between one and three calls for a pack." };
    }
    const unknown = calls.filter((id) => !CALL_IDS.includes(id));
    if (unknown.length > 0) {
      return { ok: false, reason: `These call IDs are not in the directory: ${unknown.join(", ")}.` };
    }
    if (!summary || summary.length > 280) {
      return { ok: false, reason: "Add a short note of 1 to 280 characters." };
    }
    const existing = readLockedPacks();
    const already = calls.find((id) => existing.some((pack) => Array.isArray(pack.calls) && pack.calls.includes(id)));
    if (already) {
      return { ok: false, reason: `${already} is already in a locked pack in this browser. Choose a different call or keep the existing pack.` };
    }
    const pack = {
      pack_id: `PACK-${Date.now().toString(36).toUpperCase()}`,
      calls,
      summary,
      locked_at: new Date().toISOString(),
      where: "Stored only in this browser's local storage for this demo.",
      sent: false,
    };
    const stored = storageSet(PACKS_KEY, JSON.stringify([...existing, pack]));
    return {
      ok: true,
      locked: true,
      pack,
      persisted: stored,
      note: "Nothing was emailed, posted, or submitted. This pack is locked in this browser only.",
    };
  }
}

export const registerActions = SiteActions.registerActions;
export { SiteActions };
