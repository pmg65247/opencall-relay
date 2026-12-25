/* OpenCall Relay — Site A Relay Console (no key, deterministic rules). */
import {
  buildStudentCard,
  checkLocalConstraints,
  defaultDirectoryUrl,
  normalizeBaseUrl,
  fetchPublic,
  readPublishedDirectory,
  connectDirectory,
  makeMessage,
  assertDirectoryReply,
  PROTOCOL,
  PRIVATE_FIELDS_NEVER_SHARED,
} from "./relay/student-agent.js";
import { mountConsentCard, mountManifestViewer } from "./widget/opencall-relay-consent.js";

const THEME_NAMES = {
  "ai-agents": "AI agents",
  voice: "Voice AI",
  "dev-tools": "Developer tools",
  science: "Science",
  web: "Open web",
  gaming: "Games and esports",
  data: "Live data",
  "social-good": "Social good",
};

const STACK_NAMES = {
  javascript: "JavaScript",
  python: "Python",
  "github-pages": "GitHub Pages",
  "aws-amplify": "AWS Amplify",
  "aws-agent-toolkit": "AWS Agent Toolkit",
  twilio: "Twilio",
  jetbrains: "JetBrains",
  "pico-sdk": "PICO SDK",
  "future-agi": "Future AGI",
  "callin-io": "Callin.io",
  "mindcase-api": "Mindcase API",
  "x-posting": "Posts on X",
};

const $ = (selector, root = document) => root.querySelector(selector);

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (key === "class") {
      node.className = value;
    } else if (key === "text") {
      node.textContent = value;
    } else if (key === "dataset") {
      Object.assign(node.dataset, value);
    } else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) {
      node.setAttribute(key, "");
      if (["checked", "disabled", "hidden", "selected"].includes(key)) {
        node[key] = true;
      }
    } else if (value === false || value == null) {
      continue;
    } else if (["checked", "disabled", "hidden", "selected", "value"].includes(key)) {
      node[key] = value;
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) {
      continue;
    }
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function todayLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function initialPlanDate() {
  const query = new URLSearchParams(location.search).get("plan");
  if (query && /^\d{4}-\d{2}-\d{2}$/.test(query)) {
    return query;
  }
  const today = todayLocal();
  // All seed calls are closed after Feb 1, 2027. Keep the demo useful after that date.
  return today > "2027-02-01" ? "2026-12-25" : today;
}

const state = {
  busy: false,
  search: null,
  plan: null,
  selected: new Set(),
  selectedOrder: [],
  published: null,
  agent: null,
  planningDate: null,
  packMarkdown: "",
  log: [],
  initialConsentHtml: "",
};

const els = {};

function cacheElements() {
  for (const id of [
    "profile-form", "team-size", "weekly-hours", "plan-date", "directory-url", "card-preview",
    "constraints-list", "start-lookup", "reset-lookup", "date-today", "date-stress", "stepper",
    "status-area", "status-text", "consent-area", "results-area", "results-title", "results-summary",
    "new-lookup", "match-list", "more-box", "more-summary", "more-list", "excluded-box",
    "excluded-summary", "excluded-list", "shortlist-bar", "shortlist-count", "review-shortlist",
    "pack-area", "pack-consent", "pack-output", "pack-note", "pack-pre", "copy-pack",
    "download-pack", "raw-directory-manifest", "raw-student-manifest", "raw-network",
    "raw-directory-network", "raw-student-network", "live-log", "log-count", "clear-log", "directory-link",
  ]) {
    els[id.replaceAll("-", "_")] = document.getElementById(id);
  }
}

function readProfile() {
  const themes = [...document.querySelectorAll('input[name="theme"]:checked')].map((input) => input.value);
  const stack = [...document.querySelectorAll('input[name="stack"]:checked')].map((input) => input.value);
  const teamSize = Number(els.team_size.value) || 1;
  const weeklyHours = Math.min(40, Math.max(1, Math.trunc(Number(els.weekly_hours.value) || 15)));
  return { themes, stack, teamSize, weeklyHours };
}

function renderCardPreview() {
  const card = buildStudentCard(readProfile());
  els.card_preview.textContent = JSON.stringify(card, null, 2);
  els.constraints_list.replaceChildren(
    ...checkLocalConstraints(card).map((check) => h("li", {}, check.label)),
  );
}

function formatBytes(bytes) {
  return Number.isFinite(bytes) ? `${bytes.toLocaleString("en-US")} bytes` : "";
}

function setStatus(kind, text) {
  els.status_area.classList.remove("is-working", "is-ok", "is-warn", "is-error");
  if (kind) {
    els.status_area.classList.add(`is-${kind}`);
  }
  els.status_text.textContent = text;
}

function setStep(step) {
  for (const item of els.stepper.querySelectorAll("li")) {
    const value = Number(item.dataset.step);
    item.classList.toggle("active", value === step);
    item.classList.toggle("done", value < step);
  }
}

function setBusy(busy) {
  state.busy = busy;
  els.start_lookup.disabled = busy;
  els.start_lookup.textContent = busy ? "Looking up..." : "Start lookup";
  els.review_shortlist.disabled = busy || state.selectedOrder.length === 0;
}

/* ---------- Log ---------- */

function stamp() {
  return new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function addLog(entry) {
  const item = { time: stamp(), ...entry };
  state.log.push(item);
  renderLog();
  return item;
}

function renderLog() {
  els.log_count.textContent = `${state.log.length} event${state.log.length === 1 ? "" : "s"}`;
  const fragment = document.createDocumentFragment();
  for (const entry of state.log) {
    const dirClass = entry.dirClass || (entry.kind === "error" ? "error" : entry.kind === "http" ? "http" : entry.kind === "choice" ? "ok" : "sys");
    const top = h("div", { class: "log-top" },
      h("span", { class: "log-badge" }, entry.badge || (entry.kind === "http" ? "HTTP" : "LOG")),
      h("span", { class: "log-label" }, entry.title || ""),
      h("span", { class: "log-time" }, entry.time),
    );
    const detail = h("p", { class: "log-detail" }, entry.detail || "");
    if (entry.state === "ok") {
      detail.append(h("span", { class: "log-state ok" }, " done"));
    } else if (entry.state === "pending") {
      detail.append(h("span", { class: "log-state" }, " ..."));
    } else if (entry.state === "error") {
      detail.append(h("span", { class: "log-state error" }, " failed"));
    }
    let payload = null;
    if (entry.payload !== undefined) {
      const json = typeof entry.payload === "string" ? entry.payload : JSON.stringify(entry.payload, null, 2);
      payload = h("details", {},
        h("summary", {}, "View payload"),
        h("pre", {}, json.length > 9000 ? `${json.slice(0, 9000)}\n…truncated in view; full data stays in this tab.` : json),
      );
    }
    fragment.append(h("li", { class: `log-entry dir-${dirClass}` }, top, detail, payload));
  }
  els.live_log.replaceChildren(fragment);
  els.live_log.scrollTop = els.live_log.scrollHeight;
}

function httpKey(event) {
  return `${event.method || "GET"} ${event.url} ${event.label || ""}`;
}

function handleHttpEvent(event) {
  const url = event.url;
  const label = event.label || "Public file";
  if (event.phase === "start") {
    addLog({
      kind: "http",
      badge: event.method || "GET",
      title: label,
      detail: `${event.method || "GET"} ${url}`,
      state: "pending",
      pendingKey: httpKey(event),
    });
    return;
  }
  const entry = [...state.log].reverse().find((item) => item.pendingKey && item.pendingKey === httpKey(event) && item.state === "pending");
  if (event.phase === "done") {
    const parts = [`${event.method || "GET"} ${url}`, `HTTP ${event.status}`];
    if (Number.isFinite(event.bytes)) {
      parts.push(formatBytes(event.bytes));
    }
    if (Number.isFinite(event.ms)) {
      parts.push(`${event.ms} ms`);
    }
    if (entry) {
      entry.state = "ok";
      entry.detail = parts.join(" · ");
      delete entry.pendingKey;
      renderLog();
    } else {
      addLog({ kind: "http", badge: event.method || "GET", title: label, detail: parts.join(" · "), state: "ok" });
    }
    return;
  }
  if (event.phase === "error") {
    const detail = `${event.method || "GET"} ${url} · ${event.status ? `HTTP ${event.status}` : event.error || "request failed"}`;
    if (entry) {
      entry.state = "error";
      entry.detail = detail;
      delete entry.pendingKey;
      renderLog();
    } else {
      addLog({ kind: "http", badge: event.method || "GET", title: label, detail, state: "error" });
    }
  }
}

function addAgentMessage(direction, type, payload, summary, requestId) {
  const outbound = direction === "out";
  const shown = requestId ? ` (${requestId})` : "";
  addLog({
    kind: "a2a",
    badge: outbound ? "A → B" : "B → A",
    dirClass: outbound ? "a" : "b",
    title: `${type}${shown}`,
    detail: summary,
    payload,
  });
}

function addChoice(title, detail) {
  addLog({ kind: "choice", badge: "YOU", dirClass: "ok", title, detail });
}

/* ---------- Raw manifest readers ---------- */

function rawWaiting(directoryUrl) {
  mountManifestViewer(els.raw_directory_manifest, {
    title: "Site B · agent-manifest.json",
    meta: "waiting for your consent",
    raw: `// No request has been made to Site B.\n// After you approve the consent card, this panel shows\n// the raw agent-manifest.json fetched from:\n// ${directoryUrl || "the directory URL"}\n`,
  });
  mountManifestViewer(els.raw_student_manifest, {
    title: "Site A · agent-manifest.json",
    meta: "loads with your lookup",
    raw: "// This panel shows Site A's own public agent-manifest.json.\n// It is fetched at the same time as Site B's public files.\n",
  });
}

function renderRawDirectory(published) {
  mountManifestViewer(els.raw_directory_manifest, {
    title: "Site B · agent-manifest.json",
    meta: `${formatBytes(new TextEncoder().encode(published.manifestRaw).length)} · HTTP 200 · ${published.origin}`,
    href: published.manifestUrl,
    raw: published.manifestRaw,
  });
  els.raw_directory_network.textContent = published.networkRaw;
  els.raw_student_network.textContent = "// Waiting for Site A's own network file...";
  fetchPublic(new URL("student_agent.network.json", location.href).href, {
    onEvent: handleHttpEvent,
    label: "Student network",
  }).then((result) => {
    els.raw_student_network.textContent = result.text;
  }).catch(() => {
    els.raw_student_network.textContent = "// Site A's network file did not load. Run the network build first.";
  });
}

function renderRawStudentManifest(fetchResult) {
  mountManifestViewer(els.raw_student_manifest, {
    title: "Site A · agent-manifest.json",
    meta: `${formatBytes(new TextEncoder().encode(fetchResult.text).length)} · HTTP 200 · ${location.origin}`,
    href: new URL("agent-manifest.json", location.href).href,
    raw: fetchResult.text,
  });
}

/* ---------- Consent + errors ---------- */

function sharedFieldLines(card) {
  const themes = card.themes.map((theme) => THEME_NAMES[theme] || theme).join(", ") || "none chosen";
  const stack = card.stack.map((tool) => STACK_NAMES[tool] || tool).join(", ") || "none chosen";
  return [
    `Age band: ${card.age_band} (adult: ${card.is_adult ? "yes" : "no"})`,
    `Student: ${card.is_student ? "yes" : "no"} · Region: ${card.region}`,
    `Work modes: ${card.work_modes.join(", ")} · Travel: ${card.travel === "with_support" ? "funded only" : "none"}`,
    `Themes: ${themes}`,
    `Team size: ${card.team_size} · Focus hours: ${card.weekly_hours} per week`,
    `Stack: ${stack}`,
  ];
}

function showErrorCard(title, message, { retry = true } = {}) {
  const card = h("div", { class: "error-card", role: "alert" },
    h("span", { class: "error-code" }, "Lookup failed"),
    h("h3", {}, title),
    h("p", {}, message),
    h("ul", {},
      h("li", {}, "Check the directory URL. For local checks it needs the full origin, including the port."),
      h("li", {}, "An HTTPS page can only call an HTTPS directory. HTTP is allowed only for localhost or 127.0.0.1."),
      h("li", {}, "A failed fetch can mean the directory is offline, the path is wrong, or its server does not send Access-Control-Allow-Origin."),
      h("li", {}, "This is a safe failure: no match was invented and nothing was saved."),
    ),
  );
  const actions = h("div", { class: "form-actions" });
  if (retry) {
    actions.append(h("button", {
      type: "button", class: "button button-primary", onclick: () => { runLookup(); },
    }, "Try again"));
  }
  actions.append(h("button", { type: "button", class: "button button-quiet", onclick: resetConsole }, "Reset"));
  card.append(actions);
  return card;
}

function showCancelled(title, message) {
  const card = h("div", { class: "cancelled-card" },
    h("h3", {}, title),
    h("p", {}, message),
    h("button", { type: "button", class: "mini-button", onclick: resetConsole }, "Start again"),
  );
  els.consent_area.replaceChildren(card);
}

/* ---------- Lookup ---------- */

function resetResultPanels() {
  state.search = null;
  state.plan = null;
  state.selected = new Set();
  state.selectedOrder = [];
  state.packMarkdown = "";
  els.results_area.hidden = true;
  els.pack_area.hidden = true;
  els.pack_consent.replaceChildren();
  els.pack_output.hidden = true;
  els.pack_pre.textContent = "";
  els.match_list.replaceChildren();
  els.more_list.replaceChildren();
  els.excluded_list.replaceChildren();
  els.review_shortlist.disabled = true;
}

function resetConsole() {
  if (state.busy) {
    return;
  }
  state.published = null;
  state.agent = null;
  state.planningDate = null;
  state.selected = new Set();
  state.selectedOrder = [];
  state.search = null;
  state.plan = null;
  state.packMarkdown = "";
  els.consent_area.innerHTML = state.initialConsentHtml;
  els.results_area.hidden = true;
  els.pack_area.hidden = true;
  els.pack_consent.replaceChildren();
  els.pack_output.hidden = true;
  els.raw_network.open = false;
  els.raw_directory_network.textContent = "Waiting for a lookup...";
  els.raw_student_network.textContent = "Waiting for a lookup...";
  rawWaiting(els.directory_url.value);
  setStep(1);
  setStatus("", "Ready. Build your card, then start a lookup.");
  addLog({ kind: "choice", badge: "SYS", dirClass: "ok", title: "Console reset", detail: "The previous results were cleared from this page. Nothing was sent anywhere." });
}

async function runLookup() {
  if (state.busy) {
    return;
  }
  let base;
  try {
    base = normalizeBaseUrl(els.directory_url.value);
  } catch (error) {
    els.consent_area.replaceChildren(showErrorCard("That directory URL will not work", error.message, { retry: false }));
    setStatus("error", "The directory URL is not valid. Nothing was fetched.");
    return;
  }

  const profile = readProfile();
  const card = buildStudentCard(profile);
  const localChecks = checkLocalConstraints(card);
  if (localChecks.some((check) => !check.passed)) {
    setStatus("error", "Your local hard limits are not all met. Adjust the card before a lookup.");
    return;
  }

  els.directory_url.value = base.href;
  els.consent_area.replaceChildren();
  els.results_area.hidden = true;
  els.pack_area.hidden = true;
  els.pack_consent.replaceChildren();
  els.pack_output.hidden = true;
  setStep(1);
  setStatus("", "Waiting for your permission. No request has been made to Site B.");

  const destinationLabel = base.origin + (base.pathname === "/" ? "" : base.pathname);
  const decision = await mountConsentCard(els.consent_area, {
    kicker: "Your permission",
    step: "Step 1 of 2",
    headingId: "relay-consent-title",
    title: "Let your student agent contact this directory?",
    destination: destinationLabel,
    purpose: "Read the directory's public manifest, network file, agent module, and calls data over HTTP. Then ask its agent which calls fit the card below.",
    sharedFields: sharedFieldLines(card),
    keptLocal: [...PRIVATE_FIELDS_NEVER_SHARED, ...localChecks.map((check) => `Hard limit: ${check.label} (checked here)`)],
    note: "Nothing is fetched until you choose Allow. Every read and every agent message will appear in the live log.",
    approveLabel: "Allow this lookup",
    declineLabel: "Not now",
  });
  if (decision !== "allow") {
    addChoice("Consent declined", `No request was made to ${base.origin}.`);
    setStatus("warn", "Lookup cancelled. Nothing left this page.");
    showCancelled("Lookup cancelled", "You declined contact, so Site A fetched nothing from the directory. You can start again whenever you want.");
    return;
  }
  addChoice("Consent approved", `One lookup allowed to ${base.origin}. Shared fields: the card only.`);
  state.busy = true;
  setBusy(true);
  resetResultPanels();
  state.planningDate = els.plan_date.value || initialPlanDate();
  els.plan_date.value = state.planningDate;
  setStep(2);
  setStatus("working", "Consent recorded. Reading the directory's public files...");
  rawWaiting(base.href);

  try {
    // Site A's own public manifest is shown for inspection and logged as an HTTP read.
    // It does not contact a third party. Errors here do not stop the directory lookup.
    fetchPublic(new URL("agent-manifest.json", location.href).href, {
      onEvent: handleHttpEvent,
      label: "Student manifest",
    }).then(renderRawStudentManifest).catch((error) => {
      mountManifestViewer(els.raw_student_manifest, {
        title: "Site A · agent-manifest.json",
        meta: "did not load",
        raw: `// Site A's own manifest did not load.\n// ${error.message}`,
      });
    });

    const published = await readPublishedDirectory(base.href, { onEvent: handleHttpEvent });
    state.published = published;
    renderRawDirectory(published);
    addLog({
      kind: "a2a",
      badge: "READ",
      dirClass: "sys",
      title: "Manifest accepted",
      detail: `Network "${published.network.name}" with front agent "${published.network.front_man}". Relay protocol ${PROTOCOL}.`,
    });
    setStatus("working", "Public files loaded. Loading the directory agent from its origin...");

    const agent = await connectDirectory(published, { onEvent: handleHttpEvent });
    state.agent = agent;

    const hello = makeMessage("hello");
    addAgentMessage("out", "hello", hello, "Hello from student_portfolio_agent. Are you ready to read a minimal student card?", hello.request_id);
    const ready = assertDirectoryReply(await agent.receive(hello), "ready");
    addAgentMessage("in", "ready", ready, `${ready.display_name}: ${ready.calls_loaded} calls loaded. Reads ${ready.card_fields_read.length} allowed card fields.`, ready.in_reply_to);
    setStatus("working", `Directory agent is ready with ${ready.calls_loaded} calls. Sending the minimal card...`);

    const search = makeMessage("search", { card, planning_date: state.planningDate });
    addAgentMessage(
      "out",
      "search",
      search,
      `card: ${card.themes.length} theme(s), team ${card.team_size}, ${card.weekly_hours} h/week, ${card.stack.length} stack item(s); planning date ${state.planningDate}.`,
      search.request_id,
    );
    const reply = assertDirectoryReply(await agent.receive(search), "matches");
    addAgentMessage(
      "in",
      "matches",
      reply,
      `${reply.matches.length} eligible call(s) ranked; ${reply.excluded.length} left out; ${reply.total_calls} checked on ${reply.planning_date}.`,
      reply.in_reply_to,
    );

    state.search = reply;
    renderResults(reply);
    setStep(3);
    setStatus("ok", `Directory agent answered: ${reply.matches.length} eligible call(s) for ${reply.planning_date}. Review the matches and choose up to 3.`);
    els.results_area.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  } catch (error) {
    console.error("Relay lookup failed", error);
    const message = error?.message || String(error);
    addLog({ kind: "error", title: "Lookup failed", detail: message });
    els.consent_area.replaceChildren(showErrorCard("The directory did not answer", message));
    setStep(2);
    setStatus("error", "The directory lookup failed. Nothing was invented or saved. Read the message and try again.");
    els.consent_area.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  } finally {
    setBusy(false);
    updateShortlistUI();
  }
}

/* ---------- Results rendering ---------- */

function selectCall(id, checked, source) {
  if (checked) {
    if (state.selectedOrder.length >= 3) {
      source.checked = false;
      setStatus("warn", "Choose up to 3 calls for one pitch pack. Uncheck one first.");
      return;
    }
    state.selected.add(id);
    state.selectedOrder.push(id);
  } else {
    state.selected.delete(id);
    state.selectedOrder = state.selectedOrder.filter((item) => item !== id);
  }
  updateSelectionUI();
}

function updateSelectionUI() {
  for (const input of document.querySelectorAll("input[data-call-id]")) {
    input.checked = state.selected.has(input.dataset.callId);
    const card = input.closest(".match-card, .more-card");
    if (card) {
      card.classList.toggle("is-selected", input.checked);
    }
  }
  updateShortlistUI();
}

function updateShortlistUI() {
  const count = state.selectedOrder.length;
  if (els.shortlist_count) {
    els.shortlist_count.textContent = count === 0 ? "No calls selected" : `${count} call${count === 1 ? "" : "s"} selected`;
  }
  if (els.review_shortlist) {
    els.review_shortlist.disabled = state.busy || count === 0;
  }
}

function reasonList(reasons, className = "tick-list") {
  return h("ul", { class: className }, reasons.map((reason) => h("li", {}, reason)));
}

function conflictList(conflicts) {
  if (!conflicts || conflicts.length === 0) {
    return null;
  }
  return h("div", { class: "match-section" },
    h("h5", {}, "Conflicts to know"),
    h("ul", { class: "warn-list" }, conflicts.map((conflict) => h("li", {}, conflict.message))),
  );
}

function pitchBox(pitch) {
  if (!pitch || pitch.length === 0) {
    return null;
  }
  return h("div", { class: "pitch-box" },
    h("h5", {}, "Tailored pitch outline"),
    h("ol", { class: "pitch-list" }, pitch.map((line) => h("li", {}, line))),
  );
}

function scoreDisc(match) {
  return h("div", {
    class: `score${match.status === "needs_check" ? " is-check" : ""}`,
    style: `--score:${Math.max(0, Math.min(100, match.fit_score))}`,
    title: `Fit score ${match.fit_score} of 100`,
  }, h("strong", {}, match.fit_score), h("small", {}, "/100"));
}

function checkInput(match, checked) {
  const input = h("input", {
    type: "checkbox",
    value: match.call_id,
    checked,
    "aria-label": `Include ${match.name} in the pitch pack`,
    dataset: { callId: match.call_id },
  });
  input.addEventListener("change", () => selectCall(match.call_id, input.checked, input));
  return input;
}

function matchCard(match, rank) {
  const checked = state.selected.has(match.call_id);
  const lesson = h("article", { class: `match-card${checked ? " is-selected" : ""}`, dataset: { callId: match.call_id } });
  const top = h("div", { class: "match-top" },
    h("label", { class: "match-check", title: "Include in the pitch pack" }, checkInput(match, checked)),
    h("div", { class: "match-title-wrap" },
      h("span", { class: "match-rank" }, `Match ${rank}`),
      h("h4", { class: "match-title" }, match.name),
      h("p", { class: "match-meta" },
        h("span", {}, h("strong", {}, "Deadline "), match.deadline_label),
        h("span", {}, h("strong", {}, "Prize "), match.prize),
      ),
    ),
    scoreDisc(match),
  );
  const badges = h("div", { class: "badge-row" },
    h("span", { class: `badge ${match.status === "eligible" ? "badge-ok" : "badge-warn"}` }, match.status === "eligible" ? "No conflicts found" : "Check conflicts"),
    h("span", { class: "badge badge-neutral" }, `${match.days_left} day${match.days_left === 1 ? "" : "s"} left`),
    ...match.theme_labels.map((label) => h("span", { class: "badge badge-neutral" }, label)),
  );
  const reasons = h("div", { class: "match-section" },
    h("h5", {}, "Why it fits"),
    reasonList(match.reasons),
  );
  const conflicts = conflictList(match.conflicts);
  const pitch = pitchBox(match.pitch_outline);
  const foot = h("div", { class: "match-foot" },
    h("a", { href: match.url, target: "_blank", rel: "noopener" }, "Official page ↗"),
    h("a", { href: match.rules_url, target: "_blank", rel: "noopener" }, "Rules ↗"),
    h("span", { class: "checked" }, `Checked ${match.verified_on} · ${match.confidence} confidence`),
  );
  const toolNote = h("p", { class: "match-tools" }, `Tools: ${match.tools_note} Effort estimate: about ${match.effort_hours} focused hours.`);
  lesson.append(...[top, badges, reasons, conflicts, pitch, foot, toolNote].filter(Boolean));
  return lesson;
}

function moreCard(match, rank) {
  const checked = state.selected.has(match.call_id);
  const label = h("label", { class: "check" }, checkInput(match, checked), h("span", {}, match.name));
  const head = h("div", { class: "more-card-head" },
    label,
    h("span", { class: `badge ${match.status === "eligible" ? "badge-ok" : "badge-warn"}` }, match.status === "eligible" ? "No conflicts" : "Check conflicts"),
    h("span", { class: "more-score" }, `${match.fit_score}/100`),
    h("span", { class: "more-deadline" }, `#${rank} · ${match.deadline_label}`),
  );
  const detail = h("div", { class: "more-detail" },
    h("div", { class: "match-section" }, h("h5", {}, "Why it fits"), reasonList(match.reasons)),
    conflictList(match.conflicts),
    pitchBox(match.pitch_outline),
    h("p", { class: "match-tools" }, `${match.prize}. Tools: ${match.tools_note}`),
    h("div", { class: "match-foot" },
      h("a", { href: match.url, target: "_blank", rel: "noopener" }, "Official page ↗"),
      h("a", { href: match.rules_url, target: "_blank", rel: "noopener" }, "Rules ↗"),
    ),
  );
  return h("article", { class: `more-card${checked ? " is-selected" : ""}`, dataset: { callId: match.call_id } },
    head,
    h("details", {},
      h("summary", {}, "Why this score, conflicts, and pitch outline"),
      detail,
    ),
  );
}

function renderResults(reply) {
  els.results_area.hidden = false;
  els.pack_area.hidden = true;
  els.pack_consent.replaceChildren();
  els.pack_output.hidden = true;
  els.results_title.textContent = reply.matches.length ? "Calls that fit your card" : "No eligible calls for this card";
  els.results_summary.textContent = `${reply.total_calls} calls checked for ${reply.planning_date}: ${reply.matches.length} eligible, ${reply.excluded.length} left out. Scores are a guide, not an eligibility decision.`;

  const top = reply.matches.slice(0, 3);
  const rest = reply.matches.slice(3);
  state.selected = new Set(top.map((match) => match.call_id));
  state.selectedOrder = top.map((match) => match.call_id);

  els.match_list.replaceChildren(...top.map((match, index) => matchCard(match, index + 1)));
  if (top.length === 0) {
    els.match_list.append(h("p", { class: "empty-note" }, "No call passed the hard limits for this card. Try a later planning date or check the left-out reasons below."));
  }

  els.more_box.hidden = rest.length === 0;
  els.more_summary.textContent = `More eligible calls (${rest.length})`;
  els.more_list.replaceChildren(...rest.map((match, index) => moreCard(match, index + 4)));

  els.excluded_box.hidden = false;
  els.excluded_summary.textContent = `Left out and why (${reply.excluded.length})`;
  if (reply.excluded.length === 0) {
    els.excluded_list.replaceChildren(h("p", { class: "empty-note" }, "None. Every call in the directory accepted this card."));
  } else {
    els.excluded_list.replaceChildren(...reply.excluded.map((entry) =>
      h("div", { class: "excluded-item" },
        h("strong", {}, entry.name),
        h("span", {}, `${entry.excluded_reason} (${entry.deadline_label})`),
      ),
    ));
  }
  updateSelectionUI();
}

/* ---------- Pitch pack ---------- */

function callName(id) {
  const match = state.search?.matches.find((item) => item.call_id === id);
  return match ? match.name : id;
}

function buildPackMarkdown(plan) {
  const card = buildStudentCard(readProfile());
  const lines = [
    "# OpenCall Relay - application pack",
    "",
    `Planning date: ${plan.planning_date}`,
    "Built in the browser after the visitor approved. Nothing was emailed, posted, or submitted.",
    "",
    "## Student card shared with the directory agent",
    "",
    "```json",
    JSON.stringify(card, null, 2),
    "```",
    "",
  ];
  plan.shortlist.forEach((item, index) => {
    lines.push(`## ${index + 1}. ${item.name}`);
    lines.push("");
    lines.push(`- Fit score: ${item.fit_score}/100 (${item.status === "eligible" ? "no conflicts found" : "check conflicts"})`);
    lines.push(`- Deadline: ${item.deadline_label}`);
    lines.push(`- Official page: ${item.url}`);
    if (item.conflicts.length) {
      lines.push("- Conflicts:");
      for (const conflict of item.conflicts) {
        lines.push(`  - ${conflict.message}`);
      }
    }
    lines.push("", "### Pitch outline", "");
    item.pitch_outline.forEach((step, stepIndex) => lines.push(`${stepIndex + 1}. ${step}`));
    lines.push("", "### Checks before applying", "");
    for (const check of item.checks) {
      lines.push(`- [ ] ${check}`);
    }
    lines.push("");
  });
  lines.push("## What happens next", "");
  lines.push("Nothing in this pack has been sent to an organizer. Open each official page, confirm the rules and deadline, and submit there yourself. If this app later adds a send or post action, it needs a new consent card first.");
  lines.push("");
  return lines.join("\n");
}

function renderPack(plan) {
  state.packMarkdown = buildPackMarkdown(plan);
  els.pack_output.hidden = false;
  els.pack_pre.textContent = state.packMarkdown;
  els.pack_note.textContent = `Built for ${plan.shortlist.length} call${plan.shortlist.length === 1 ? "" : "s"}. This pack stays in this browser tab. Nothing was sent or posted to any organizer.`;
}

async function reviewShortlist() {
  if (state.busy) {
    return;
  }
  const ids = state.selectedOrder.filter((id) => state.selected.has(id));
  if (ids.length === 0) {
    setStatus("warn", "Select at least one call before asking for a pitch pack.");
    return;
  }
  const profile = readProfile();
  const card = buildStudentCard(profile);
  els.pack_area.hidden = false;
  els.pack_consent.replaceChildren();
  els.pack_output.hidden = true;
  setStatus("", "Waiting for your approval to build the pack. No message has been sent to the directory agent yet.");
  els.pack_area.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });

  const decision = await mountConsentCard(els.pack_consent, {
    kicker: "Your permission",
    step: "Step 2 of 2",
    headingId: "relay-pack-consent-title",
    title: "Build this application pack?",
    destination: "This device only — no external send",
    purpose: "The directory agent will prepare a short pitch outline and checklist for the calls below. Nothing will be emailed, posted, or submitted to any organizer.",
    itemsTitle: "Included in this pack",
    items: ids.map(callName),
    note: "After approval you can copy or download the pack. Sending anything later needs its own action and your approval.",
    approveLabel: "Approve and build my pack",
    declineLabel: "Cancel",
  });
  if (decision !== "allow") {
    addChoice("Pack cancelled", "No negotiate message was sent. Nothing was built or posted.");
    setStatus("warn", "No pack built. Nothing was sent or posted.");
    return;
  }

  addChoice("Pack approved", `Local pack approved for: ${ids.map(callName).join("; ")}. No external send.`);
  state.busy = true;
  setBusy(true);
  setStatus("working", "Asking the directory agent for the final pitch outlines and checks...");
  try {
    const negotiate = makeMessage("negotiate", { card, planning_date: state.planningDate, shortlist: ids });
    addAgentMessage("out", "negotiate", negotiate, `shortlist: ${ids.join(", ")}; planning date ${state.planningDate}.`, negotiate.request_id);
    const plan = assertDirectoryReply(await state.agent.receive(negotiate), "plan");
    addAgentMessage("in", "plan", plan, `${plan.shortlist.length} tailored plan item(s) returned. No data was sent outside this tab.`, plan.in_reply_to);
    state.plan = plan;
    renderPack(plan);
    setStep(4);
    setStatus("ok", `Pitch pack ready for ${plan.shortlist.length} call${plan.shortlist.length === 1 ? "" : "s"}. Copy or download it. Nothing was sent or posted.`);
  } catch (error) {
    console.error("Pitch pack failed", error);
    const message = error?.message || String(error);
    addLog({ kind: "error", title: "Pitch pack failed", detail: message });
    els.pack_consent.append(showErrorCard("The pitch pack could not be built", message, { retry: false }));
    setStatus("error", "The pitch pack failed. Nothing was built or sent.");
  } finally {
    setBusy(false);
  }
}

async function copyPack() {
  if (!state.packMarkdown) {
    return;
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(state.packMarkdown);
    copied = true;
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(els.pack_pre);
    selection.removeAllRanges();
    selection.addRange(range);
    copied = document.execCommand("copy");
  }
  const feedback = h("span", { class: "copy-feedback", role: "status" }, copied ? "Copied." : "Select the text and copy it.");
  els.copy_pack.after(feedback);
  setTimeout(() => feedback.remove(), 2400);
}

function downloadPack() {
  if (!state.packMarkdown) {
    return;
  }
  const blob = new Blob([state.packMarkdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `opencall-relay-pack-${state.planningDate || "plan"}.md`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  addChoice("Pack downloaded", `${link.download} was saved by your browser. Nothing left this device.`);
}

/* ---------- Init ---------- */

function init() {
  cacheElements();
  state.initialConsentHtml = els.consent_area.innerHTML;
  els.plan_date.value = initialPlanDate();
  els.plan_date.max = "2030-12-31";
  els.directory_url.value = defaultDirectoryUrl();
  const configuredLink = window.OPENCALL_CONFIG?.directoryUrl;
  if (configuredLink) {
    els.directory_link.href = configuredLink;
  }
  renderCardPreview();
  rawWaiting(els.directory_url.value);
  setStep(1);
  setStatus("", "Ready. Build your card, then start a lookup.");

  els.profile_form.addEventListener("submit", (event) => {
    event.preventDefault();
    runLookup();
  });
  els.profile_form.addEventListener("input", renderCardPreview);
  els.profile_form.addEventListener("change", renderCardPreview);
  els.reset_lookup.addEventListener("click", (event) => {
    event.preventDefault();
    resetConsole();
  });
  els.new_lookup.addEventListener("click", resetConsole);
  els.date_today.addEventListener("click", () => {
    els.plan_date.value = todayLocal();
  });
  els.date_stress.addEventListener("click", () => {
    els.plan_date.value = "2027-01-05";
    setStatus("", "Planning date set to Jan 5, 2027. This stress test shows tight-deadline conflicts.");
  });
  els.review_shortlist.addEventListener("click", reviewShortlist);
  els.copy_pack.addEventListener("click", copyPack);
  els.download_pack.addEventListener("click", downloadPack);
  els.clear_log.addEventListener("click", () => {
    state.log = [];
    renderLog();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
