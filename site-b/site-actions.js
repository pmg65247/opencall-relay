// Site actions for the optional model-backed assistant on Site B.
// The Relay Console on Site A uses relay/peer-agent.js directly; these actions
// let a visitor ask the same public data questions in a chat on this site.
const NOTES_KEY = "opencall.peer.locked-notes.v1";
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

function readNotes() {
  try {
    const parsed = JSON.parse(storageGet(NOTES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadData() {
  if (dataCache) {
    return dataCache;
  }
  const response = await fetch("./data/peer.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Peer data returned HTTP ${response.status}.`);
  }
  const data = await response.json();
  if (!data || data.schema !== "teampact-peer/1" || !data.peer || !data.call) {
    throw new Error("Peer data has no peer card or target call.");
  }
  dataCache = data;
  return data;
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.lockNoteAction());
  }

  static readStateAction() {
    return {
      name: "read_peer_state",
      description: "Read the sample peer work card, the standing rules the peer agent applies, the real target call facts, the labels used for themes and skills, notes already locked in this browser, and today's date. Call it before answering any question about the peer page or before locking a note. Changes nothing.",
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
      source: "data/peer.json",
      schema: data.schema,
      checked_on: data.checked_on,
      sample_label: data.peer.label,
      sample_note: data.peer.note,
      peer_card: data.peer.card,
      peer_rules: {
        is_adult: data.peer.is_adult,
        students_only: data.peer.students_only,
        region: data.peer.region,
        accepts_modes: data.peer.accepts_modes,
        min_hours: data.peer.min_hours,
        team_max: data.peer.team_max,
        roles_wanted: data.peer.roles_wanted,
      },
      target_call: {
        id: data.call.id,
        name: data.call.name,
        organizer: data.call.organizer,
        deadline: data.call.deadline,
        deadline_label: data.call.deadline_label,
        url: data.call.url,
        rules_url: data.call.rules_url,
        submission: data.call.submission,
        note: data.call.note,
      },
      labels: data.labels,
      locked_notes: readNotes(),
      today: localDate(),
      note: "This is a sample peer page, not a real student. Dates and rules can change. Always confirm on the official page. This site does not contact anyone or submit anything.",
    };
  }

  static lockNoteAction() {
    return {
      name: "lock_peer_note",
      description: "Lock a short note into local storage in this browser. Call it only when the visitor asks to save, lock, or remember a note about this peer page or the target call, and has given the note text. The browser asks the visitor to confirm. Nothing is emailed, posted, or submitted, and a locked note cannot be edited or removed from this page. Returns the receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["note"],
        properties: {
          note: {
            type: "string",
            minLength: 1,
            maxLength: 240,
            description: "A short note from the visitor.",
          },
        },
      },
      execute: SiteActions.lockNote,
    };
  }

  static async lockNote(args) {
    await loadData();
    const note = String(args?.note || "").trim();
    if (!note || note.length > 240) {
      return { ok: false, reason: "Add a short note of 1 to 240 characters." };
    }
    const existing = readNotes();
    if (existing.some((item) => item.note === note)) {
      return { ok: false, reason: "That note is already locked in this browser." };
    }
    const item = {
      note_id: `NOTE-${Date.now().toString(36).toUpperCase()}`,
      note,
      locked_at: new Date().toISOString(),
      where: "Stored only in this browser's local storage for this demo.",
      sent: false,
    };
    const stored = storageSet(NOTES_KEY, JSON.stringify([...existing, item]));
    return {
      ok: true,
      locked: true,
      note_item: item,
      persisted: stored,
      note: "Nothing was emailed, posted, or submitted. This note is locked in this browser only.",
    };
  }
}

export const registerActions = SiteActions.registerActions;
export { SiteActions };
