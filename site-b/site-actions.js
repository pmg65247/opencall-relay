// Site actions for the optional model-backed assistant on Site B.
// The Relay Console on Site A uses relay/directory-agent.js directly; these actions
// let a visitor ask the same public data questions in a chat on this site.
import { CALL_IDS } from "./data/call-ids.js";

const REMINDERS_KEY = "opencall.directory.locked-reminders.v1";
let dataCache = null;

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

function readReminders() {
  try {
    const parsed = JSON.parse(storageGet(REMINDERS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadData() {
  if (dataCache) {
    return dataCache;
  }
  const response = await fetch("./data/calls.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Directory data returned HTTP ${response.status}.`);
  }
  const data = await response.json();
  if (!data || !Array.isArray(data.calls)) {
    throw new Error("Directory data has no calls list.");
  }
  dataCache = data;
  return data;
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.lockReminderAction());
  }

  static readStateAction() {
    return {
      name: "read_directory_state",
      description: "Read all ten open-call listings from the same data/calls.json file the page uses: deadline, prize, eligibility, format, travel, themes, required tools, submission asks, official links, and the checked date. Also returns reminders already locked in this browser and today's date. Call it before answering any question about a call, and before locking a reminder. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  static async readState() {
    const data = await loadData();
    return {
      source: "data/calls.json",
      checked_on: data.checked_on,
      effort_note: data.effort_note,
      today: localDate(),
      calls: data.calls.map((call) => ({
        id: call.id,
        name: call.name,
        organizer: call.organizer,
        summary: call.summary,
        deadline: call.deadline,
        deadline_label: call.deadline_label,
        prize: call.prize,
        prize_detail: call.prize_detail,
        eligibility: call.eligibility,
        format: call.format,
        format_note: call.format_note,
        travel_support: call.travel_support,
        travel_note: call.travel_note,
        themes: call.themes,
        theme_labels: call.themes.map((theme) => data.theme_labels?.[theme] || theme),
        tools_required: call.tools_required,
        tools_note: call.tools_note,
        submission: call.submission,
        effort_hours: call.effort_hours,
        official_url: call.url,
        rules_url: call.rules_url,
        confidence: call.confidence,
        notes: call.notes,
      })),
      locked_reminders: readReminders(),
      note: "Dates and rules can change. Always confirm on the official page. This site does not submit applications or contact organizers.",
    };
  }

  static lockReminderAction() {
    return {
      name: "lock_shortlist_reminder",
      description: "Lock one real call ID and a short note into a local shortlist reminder in this browser. Call it only when the visitor asks to save, lock, or remember a call and has named it. First call website_read_directory_state and use its real call id. The browser asks the visitor to confirm. Nothing is emailed, posted, or submitted, and a locked reminder cannot be edited or removed from this page. Returns the receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["callId", "note"],
        properties: {
          callId: {
            type: "string",
            enum: [...CALL_IDS],
            description: "A real call id from website_read_directory_state.",
          },
          note: {
            type: "string",
            minLength: 1,
            maxLength: 240,
            description: "A short reminder note from the visitor.",
          },
        },
      },
      execute: SiteActions.lockReminder,
    };
  }

  static async lockReminder(args) {
    const data = await loadData();
    const callId = String(args?.callId || "");
    const note = String(args?.note || "").trim();
    const call = data.calls.find((item) => item.id === callId);
    if (!call) {
      return { ok: false, reason: `No call has the id ${callId}. Read website_read_directory_state again for real ids.` };
    }
    if (!note || note.length > 240) {
      return { ok: false, reason: "Add a short reminder of 1 to 240 characters." };
    }
    const existing = readReminders();
    if (existing.some((item) => item.call_id === callId)) {
      return { ok: false, reason: `${call.name} already has a locked reminder in this browser.` };
    }
    const reminder = {
      reminder_id: `REM-${Date.now().toString(36).toUpperCase()}`,
      call_id: callId,
      call_name: call.name,
      deadline_label: call.deadline_label,
      official_url: call.url,
      note,
      locked_at: new Date().toISOString(),
      where: "Stored only in this browser's local storage for this demo.",
      sent: false,
    };
    const stored = storageSet(REMINDERS_KEY, JSON.stringify([...existing, reminder]));
    return {
      ok: true,
      locked: true,
      reminder,
      persisted: stored,
      note: "Nothing was emailed, posted, or submitted. This reminder is locked in this browser only.",
    };
  }
}

export const registerActions = SiteActions.registerActions;
export { SiteActions };
