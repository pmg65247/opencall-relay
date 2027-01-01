/* OpenCall Relay — Site A Team Pact console (no key, deterministic rules). */
import {
  buildStudentCard,
  checkLocalConstraints,
  defaultPeerUrl,
  normalizePeerUrl,
  readPublishedPeer,
  connectPeer,
  makeMessage,
  assertPeerReply,
  PROTOCOL,
  PRIVATE_FIELDS_NEVER_SHARED,
} from "./relay/student-agent.js";
import { mountConsentCard } from "./widget/opencall-relay-consent.js";

const THEME_NAMES = {
  "ai-agents": "AI agents",
  web: "Open web",
  voice: "Voice AI",
  "dev-tools": "Developer tools",
  science: "Science",
  "social-good": "Social good",
  "open-source": "Open source",
};
const SKILL_NAMES = {
  javascript: "JavaScript",
  python: "Python",
  "github-pages": "GitHub Pages",
  agents: "AI agents",
  design: "Design",
  research: "Research",
  video: "Video",
  writing: "Writing",
  data: "Data",
  voice: "Voice",
  web: "Web",
  presentation: "Presentation",
};
const ROLE_NAMES = {
  builder: "Builder",
  designer: "Designer",
  researcher: "Researcher",
  presenter: "Presenter",
  data: "Data",
  generalist: "Generalist",
};

const $ = (selector, root = document) => root.querySelector(selector);

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, "");
    else if (value === false || value == null) continue;
    else if (["checked", "disabled", "hidden", "selected", "value"].includes(key)) node[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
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
  if (query && /^\d{4}-\d{2}-\d{2}$/.test(query)) return query;
  const today = todayLocal();
  return today > "2027-02-01" ? "2026-12-25" : today;
}

const state = {
  busy: false,
  published: null,
  agent: null,
  planningDate: null,
  counter: null,
  pact: null,
  pactMarkdown: "",
  log: [],
  initialConsentHtml: "",
};

const els = {};

function cacheElements() {
  for (const id of [
    "profile-form", "role", "team-size", "weekly-hours", "plan-date", "peer-url", "card-preview",
    "constraints-list", "start-pact", "reset-pact", "date-today", "date-stress", "stepper",
    "status-area", "status-text", "consent-area", "results-area", "results-title", "results-summary",
    "new-ask", "counter-card", "review-bar", "review-pact", "pact-area", "pact-consent", "pact-output",
    "pact-note", "pact-pre", "copy-pact", "download-pact", "raw-peer-manifest", "raw-student-manifest",
    "raw-network", "raw-peer-network", "raw-student-network", "live-log", "log-count", "clear-log", "peer-link",
  ]) {
    els[id.replaceAll("-", "_")] = document.getElementById(id);
  }
}

function readProfile() {
  const themes = [...document.querySelectorAll('input[name="theme"]:checked')].map((input) => input.value);
  const brings = [...document.querySelectorAll('input[name="bring"]:checked')].map((input) => input.value);
  const needs = [...document.querySelectorAll('input[name="need"]:checked')].map((input) => input.value);
  const teamSize = Number(els.team_size.value) || 2;
  const weeklyHours = Math.min(40, Math.max(1, Math.trunc(Number(els.weekly_hours.value) || 15)));
  return { themes, brings, needs, role: els.role.value, teamSize, weeklyHours };
}

function currentCard() {
  return buildStudentCard(readProfile());
}

function renderCardPreview() {
  if (!els.card_preview) return;
  els.card_preview.textContent = JSON.stringify(currentCard(), null, 2);
  if (!els.constraints_list) return;
  const checks = checkLocalConstraints(currentCard());
  els.constraints_list.replaceChildren(...checks.map((check) =>
    h("li", { class: check.passed ? "is-pass" : "is-warn" },
      h("span", { class: "constraint-dot", "aria-hidden": "true" }),
      h("span", {}, check.label),
      h("span", { class: "constraint-flag" }, check.passed ? "kept" : "check"),
    ),
  ));
}

function setStep(activeStep) {
  document.querySelectorAll("#stepper li").forEach((item) => {
    const step = Number(item.dataset.step);
    item.classList.toggle("active", step === activeStep);
    item.classList.toggle("done", step < activeStep);
  });
}

function setBusy(busy) {
  state.busy = busy;
  els.start_pact.disabled = busy;
  els.reset_pact.disabled = busy;
  els.new_ask.disabled = busy;
  els.review_pact.disabled = busy || !state.counter || state.counter.status === "no_pact";
}

function setStatus(kind, text) {
  els.status_area.dataset.kind = kind;
  els.status_text.textContent = text;
}

function logEntry(kind, title, detail = "") {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  state.log.push({ kind, title, detail, time });
  const item = h("li", { class: `log-entry log-${kind}` },
    h("span", { class: "log-time" }, time),
    h("span", { class: "log-kind" }, kind === "http" ? "HTTP" : kind === "a" ? "A → B" : kind === "b" ? "B → A" : kind === "error" ? "ERR" : "YOU"),
    h("div", { class: "log-body" }, h("strong", {}, title), detail ? h("small", {}, detail) : null),
  );
  els.live_log.append(item);
  els.log_count.textContent = `${state.log.length} event${state.log.length === 1 ? "" : "s"}`;
  els.live_log.scrollTop = els.live_log.scrollHeight;
}

function clearLog() {
  state.log = [];
  els.live_log.replaceChildren();
  els.log_count.textContent = "0 events";
}

function handleHttpEvent(event) {
  if (event.phase === "done") {
    const bits = [];
    if (event.status) bits.push(`HTTP ${event.status}`);
    if (event.bytes != null) bits.push(`${event.bytes} bytes`);
    if (event.ms != null) bits.push(`${event.ms} ms`);
    logEntry("http", `${event.label || "GET"} · ${event.url}`, bits.join(" · "));
  } else if (event.phase === "error") {
    logEntry("error", `${event.label || "GET"} failed · ${event.url}`, event.error || `HTTP ${event.status || "error"}`);
  }
}

function showError(title, message) {
  setStatus("error", title);
  els.consent_area.replaceChildren(h("div", { class: "error-card", role: "alert" },
    h("h3", {}, title),
    h("p", {}, message),
    h("button", { type: "button", class: "mini-button", onClick: () => resetConsole() }, "Start again"),
  ));
}

function renderRawSlot(container, { kicker, title, url, raw, note }) {
  container.replaceChildren(h("details", { class: "raw-slot-inner" },
    h("summary", {},
      h("span", { class: "raw-kicker" }, kicker),
      h("strong", {}, title),
      h("span", { class: "raw-url" }, url),
    ),
    note ? h("p", { class: "raw-note" }, note) : null,
    h("pre", { tabindex: "0" }, raw),
  ));
}

function fillRaw(published) {
  const studentManifestUrl = new URL("./agent-manifest.json", location.href).href;
  fetch(studentManifestUrl, { cache: "no-store" })
    .then((response) => response.text())
    .then((raw) => {
      renderRawSlot(els.raw_student_manifest, {
        kicker: "Site A · this page",
        title: "agent-manifest.json",
        url: studentManifestUrl,
        raw,
        note: "The student page declares the same Team Pact protocol and its optional model-backed network.",
      });
    })
    .catch((error) => {
      els.raw_student_manifest.replaceChildren(h("p", { class: "raw-note" }, `Could not read this page's manifest: ${error.message}`));
    });

  if (published) {
    renderRawSlot(els.raw_peer_manifest, {
      kicker: "Site B · peer page",
      title: "agent-manifest.json",
      url: published.manifestUrl,
      raw: published.manifestRaw,
      note: "Fetched over HTTP from the peer origin after consent. Its relay_agent entry declares teampact/1.",
    });
    els.raw_peer_network.textContent = published.networkRaw;
  }

  fetch(new URL("./student_agent.network.json", location.href).href, { cache: "no-store" })
    .then((response) => response.text())
    .then((raw) => {
      els.raw_student_network.textContent = raw;
    })
    .catch((error) => {
      els.raw_student_network.textContent = `Could not read this page's network file: ${error.message}`;
    });
}

function nameFor(map, id) {
  return map[id] || id;
}

function renderCounter(counter, ready) {
  state.counter = counter;
  const card = els.counter_card;
  card.replaceChildren();
  els.results_area.hidden = false;
  els.review_pact.disabled = true;
  els.review_bar.hidden = true;

  if (counter.status === "no_pact") {
    els.results_title.textContent = "No pact offered";
    els.results_summary.textContent = `${ready.display_name} could not offer a pact for this card.`;
    card.append(h("div", { class: "result-refusal" },
      h("span", { class: "pill pill-warn" }, "Hard limit"),
      h("p", {}, counter.excluded_reason || "This card does not pass the peer page's hard limits."),
      h("p", { class: "result-note" }, "No pact draft was built. Change your card and ask again."),
    ));
    setStatus("warn", `No pact offered: ${counter.excluded_reason}`);
    return;
  }

  els.results_title.textContent = counter.conflicts.length ? "Counter-offer with open items" : "Counter-offer ready";
  els.results_summary.textContent = `${ready.display_name} scored this card ${counter.fit_score}/100 for ${ready.call.name}. ${counter.days_left} day(s) left from the planning date.`;

  const score = h("div", { class: "score-row" },
    h("div", { class: "score-disc" }, h("strong", {}, String(counter.fit_score)), h("span", {}, "/100 fit")),
    h("div", { class: "score-meta" },
      h("span", { class: `pill ${counter.conflicts.length ? "pill-warn" : "pill-ok"}` }, counter.conflicts.length ? "Needs check" : "Pact ready"),
      h("p", { class: "result-note" }, counter.counter.note),
    ),
  );
  card.append(score);

  card.append(h("div", { class: "counter-grid" },
    h("section", { class: "counter-block" },
      h("h4", {}, "Why this fits"),
      h("ul", { class: "reason-list" }, counter.reasons.map((reason) => h("li", {}, reason))),
    ),
    h("section", { class: "counter-block" },
      h("h4", {}, `Open items (${counter.conflicts.length})`),
      counter.conflicts.length
        ? h("ul", { class: "conflict-list" }, counter.conflicts.map((conflict) =>
            h("li", {}, h("code", {}, conflict.code), " ", conflict.message)))
        : h("p", { class: "result-note" }, "No conflicts on this card. The peer would accept this team size and skill mix."),
    ),
  ));

  const rolesText = counter.counter.roles.map((item) =>
    `${item.who === "you" ? "You" : item.who === "peer" ? "Peer" : item.who}: ${nameFor(ROLE_NAMES, item.role === "TBD" ? "TBD" : item.role)}`).join(" · ");
  card.append(h("div", { class: "counter-grid" },
    h("section", { class: "counter-block" },
      h("h4", {}, `Counter-offer team: ${counter.counter.proposed_team_size}`),
      h("p", { class: "result-line" }, rolesText),
      h("p", { class: "result-line" }, `Hours: you ${counter.counter.hours.you} + peer ${counter.counter.hours.peer} = ${counter.counter.hours.total} a week.`),
      counter.conflicts.some((item) => item.code === "team_size")
        ? h("p", { class: "result-note" }, "Your card asked for a larger team. The peer can commit only up to its published limit, so the counter-offer lowers the size. Accept it, or change your card and ask again.")
        : null,
    ),
    h("section", { class: "counter-block" },
      h("h4", {}, "Draft milestones"),
      h("ol", { class: "milestone-list" }, counter.counter.milestones.map((milestone) =>
        h("li", {}, h("strong", {}, milestone.due_date), " — ", milestone.title, h("small", {}, milestone.detail)))),
    ),
  ));

  els.review_bar.hidden = false;
  els.review_pact.disabled = false;
  setStatus(counter.conflicts.length ? "warn" : "ok",
    counter.conflicts.length
      ? `Counter-offer received: ${counter.fit_score}/100 with ${counter.conflicts.length} open item(s). Review the draft next.`
      : `Counter-offer received: ${counter.fit_score}/100 with no conflicts. Review the draft next.`);
}

function buildPactMarkdown(pact) {
  const lines = [];
  lines.push(`# Team Pact — ${pact.call.name}`);
  lines.push("");
  lines.push("Draft only. Built in this browser after two consent cards. Nothing was emailed, posted, or submitted.");
  lines.push("");
  lines.push("## Call");
  lines.push(`- Name: ${pact.call.name}`);
  lines.push(`- Organizer: ${pact.call.organizer}`);
  lines.push(`- Deadline: ${pact.call.deadline_label}`);
  lines.push(`- Official page: ${pact.call.url}`);
  lines.push(`- Rules: ${pact.call.rules_url}`);
  lines.push("");
  lines.push("## Peer page");
  lines.push(`- Label: ${pact.peer_display_name} (${pact.peer_label})`);
  lines.push("- Note: sample peer data for this demo. This is not a real student. Replace it with a real teammate page before a real ask.");
  lines.push("");
  lines.push("## Fit and team");
  lines.push(`- Status: ${pact.status}`);
  lines.push(`- Fit score: ${pact.fit_score}/100`);
  lines.push(`- Team size: ${pact.proposed_team_size}`);
  for (const role of pact.roles) {
    lines.push(`- Role — ${role.who}: ${role.role === "TBD" ? "TBD" : nameFor(ROLE_NAMES, role.role)}`);
  }
  lines.push(`- Hours: you ${pact.hours.you} + peer ${pact.hours.peer} = ${pact.hours.total} focus hours a week`);
  lines.push("");
  lines.push("## Open items");
  if (pact.conflicts.length) {
    for (const conflict of pact.conflicts) lines.push(`- [${conflict.code}] ${conflict.message}`);
  } else {
    lines.push("- None.");
  }
  lines.push("");
  lines.push("## Draft milestones");
  for (const milestone of pact.milestones) {
    lines.push(`- ${milestone.due_date} — ${milestone.title}: ${milestone.detail}`);
  }
  lines.push("");
  lines.push("## Clauses");
  for (const clause of pact.clauses) lines.push(`- ${clause}`);
  lines.push("");
  lines.push("## Still private");
  lines.push(`- Never in the card: ${PRIVATE_FIELDS_NEVER_SHARED.join(", ")}.`);
  lines.push("- Contact details stay on each person's page until both people agree to share them.");
  lines.push("");
  lines.push(pact.note);
  return lines.join("\n");
}

function renderPact(reply) {
  const pact = reply.pact;
  state.pact = pact;
  state.pactMarkdown = buildPactMarkdown(pact);
  els.pact_area.hidden = false;
  els.pact_consent.replaceChildren();
  els.pact_output.hidden = false;
  els.pact_pre.textContent = state.pactMarkdown;
  els.pact_note.textContent = pact.where + " " + pact.note;
  setStep(4);
  setStatus("ok", "Team pact draft built in this browser. Nothing was sent to the peer owner or the organizer.");
}

async function askPeer() {
  if (state.busy) return;
  let peer;
  try {
    peer = normalizePeerUrl(els.peer_url.value);
  } catch (error) {
    showError("That peer URL will not work", error.message);
    return;
  }
  const card = currentCard();
  const planningDate = els.plan_date.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(planningDate)) {
    showError("Pick a planning date", "The planning date counts the days left before the call closes.");
    return;
  }
  setBusy(true);
  setStep(1);
  els.results_area.hidden = true;
  els.pact_area.hidden = true;
  els.pact_consent.replaceChildren();
  els.pact_output.hidden = true;
  els.raw_peer_manifest.replaceChildren();
  els.raw_peer_network.textContent = "Waiting for an ask...";
  els.results_title.textContent = "Counter-offer from the sample peer";
  state.counter = null;
  state.pact = null;
  state.pactMarkdown = "";
  setStatus("busy", "Waiting for your first consent decision…");

  const shared = [
    "is_adult: " + (card.is_adult ? "yes" : "no") + ", is_student: " + (card.is_student ? "yes" : "no"),
    "region: " + card.region,
    "work_modes: " + card.work_modes.join(", "),
    "themes: " + card.themes.map((id) => nameFor(THEME_NAMES, id)).join(", "),
    "brings: " + card.brings.map((id) => nameFor(SKILL_NAMES, id)).join(", "),
    "needs: " + card.needs.map((id) => nameFor(SKILL_NAMES, id)).join(", "),
    "role: " + nameFor(ROLE_NAMES, card.role) + ", weekly_hours: " + card.weekly_hours + ", team_size: " + card.team_size,
  ];
  const decision = await mountConsentCard(els.consent_area, {
    headingId: "relay-consent-title",
    kicker: "Your permission · step 1 of 2",
    step: "1 of 2",
    title: "Let my agent ask this peer page for a team pact?",
    destination: peer.href,
    purpose: "My page will read the peer's public files and send its agent my 10-field work card. The peer agent will check fit and return a counter-offer. No name or contact detail is in the card.",
    sharedFields: shared,
    keptLocal: PRIVATE_FIELDS_NEVER_SHARED,
    approveLabel: "Allow this ask",
    declineLabel: "Not now",
    note: "Nothing is sent to the organizer. No email or contact detail leaves this page.",
  });

  if (decision !== "allow") {
    setBusy(false);
    setStep(1);
    setStatus("warn", "Declined. Nothing was fetched or sent.");
    logEntry("ok", "You declined the ask", `No request was made to ${peer.origin}.`);
    els.consent_area.replaceChildren(h("div", { class: "empty-state" },
      h("span", { class: "empty-kicker" }, "Declined"),
      h("h3", {}, "Nothing left this page"),
      h("p", {}, "No files were fetched and no card was sent. Start again when you want to ask."),
    ));
    return;
  }

  logEntry("ok", "You allowed the first ask", `Peer origin: ${peer.origin}. Shared: 10 fields only.`);
  els.consent_area.replaceChildren();
  setStatus("busy", "Reading the peer's public files over HTTP…");

  try {
    state.planningDate = planningDate;
    const published = await readPublishedPeer(peer, { onEvent: handleHttpEvent });
    state.published = published;
    setStep(2);
    els.raw_peer_network.textContent = published.networkRaw;
    fillRaw(published);
    setStatus("busy", "Loading the peer agent module…");
    const agent = await connectPeer(published, { onEvent: handleHttpEvent });
    state.agent = agent;
    logEntry("ok", "Peer files loaded", `${published.manifest.brand} · protocol ${published.relay.protocol} · origin ${published.origin}`);

    const hello = makeMessage("hello");
    logEntry("a", "A → B hello", `request_id ${hello.request_id}`);
    const ready = assertPeerReply(await agent.receive(hello), "ready");
    logEntry("b", "B → A ready", `${ready.display_name} · ${ready.call.name} · checked ${ready.checked_on}`);
    fillRaw(published);

    setStep(3);
    setStatus("busy", "Sending the work card and waiting for a counter-offer…");
    const offer = makeMessage("offer", { planning_date: planningDate, card });
    logEntry("a", "A → B offer", `10 fields · team_size ${card.team_size} · ${card.weekly_hours} h/week`);
    const counter = assertPeerReply(await agent.receive(offer), "counter");
    logEntry("b", "B → A counter", counter.status === "no_pact"
      ? `No pact: ${counter.excluded_code}`
      : `Score ${counter.fit_score}/100 · team ${counter.counter.proposed_team_size} · ${counter.conflicts.length} open item(s)`);
    renderCounter(counter, ready);
  } catch (error) {
    console.error("Pact ask failed", error);
    logEntry("error", "The pact ask stopped", error.message || String(error));
    showError("The peer page did not complete the ask", error.message || String(error));
  } finally {
    setBusy(false);
  }
}

async function reviewPact() {
  if (state.busy || !state.counter || state.counter.status === "no_pact" || !state.agent) return;
  const counter = state.counter;
  const card = currentCard();
  setBusy(true);
  els.pact_area.hidden = false;
  els.pact_output.hidden = true;
  setStatus("busy", "Waiting for your second consent decision…");

  const items = [
    `Team of ${counter.counter.proposed_team_size}`,
    `Roles: ${counter.counter.roles.map((item) => `${item.who} = ${item.role === "TBD" ? "TBD" : nameFor(ROLE_NAMES, item.role)}`).join(", ")}`,
    `Hours: ${counter.counter.hours.total} a week (you ${counter.counter.hours.you} + peer ${counter.counter.hours.peer})`,
    counter.conflicts.length
      ? `Open items: ${counter.conflicts.map((item) => item.code).join(", ")}`
      : "Open items: none",
  ];
  const decision = await mountConsentCard(els.pact_consent, {
    headingId: "pact-consent-title",
    kicker: "Your permission · step 2 of 2",
    step: "2 of 2",
    title: "Approve this local team pact draft?",
    destination: state.published.origin,
    purpose: "This sends one commit message to the peer agent and writes a draft in this browser. No contact details are shared, and nothing is sent to the organizer.",
    items,
    itemsTitle: "The draft will say",
    keptLocal: PRIVATE_FIELDS_NEVER_SHARED,
    approveLabel: "Approve and build the pact",
    declineLabel: "Not yet",
    note: "The peer agent applies standing rules. Its owner has not confirmed this specific pact, and no human is contacted.",
  });

  if (decision !== "allow") {
    setBusy(false);
    els.pact_consent.replaceChildren();
    setStatus("warn", "Draft not built. You can review the counter-offer again.");
    logEntry("ok", "You declined the second consent card", "No commit message was sent and no draft was built.");
    return;
  }

  try {
    logEntry("ok", "You allowed the local draft", `Peer origin: ${state.published.origin}. No contact details shared.`);
    const commit = makeMessage("commit", { planning_date: state.planningDate, card });
    logEntry("a", "A → B commit", `request_id ${commit.request_id}`);
    const reply = assertPeerReply(await state.agent.receive(commit), "pact");
    logEntry("b", "B → A pact", `${reply.pact.pact_id} · team ${reply.pact.proposed_team_size} · score ${reply.pact.fit_score}/100`);
    renderPact(reply);
    logEntry("ok", "Draft built in this browser", "Nothing was sent to the peer owner or the organizer.");
  } catch (error) {
    console.error("Pact commit failed", error);
    logEntry("error", "The local draft was not built", error.message || String(error));
    els.pact_consent.replaceChildren();
    showError("The local draft was not built", error.message || String(error));
  } finally {
    setBusy(false);
  }
}

function resetConsole() {
  if (state.busy) return;
  state.published = null;
  state.agent = null;
  state.counter = null;
  state.pact = null;
  state.pactMarkdown = "";
  els.consent_area.innerHTML = state.initialConsentHtml;
  els.results_area.hidden = true;
  els.counter_card.replaceChildren();
  els.pact_area.hidden = true;
  els.pact_consent.replaceChildren();
  els.pact_output.hidden = true;
  els.pact_pre.textContent = "";
  els.pact_note.textContent = "";
  els.raw_peer_manifest.replaceChildren();
  els.raw_student_manifest.replaceChildren();
  els.raw_peer_network.textContent = "Waiting for an ask...";
  els.raw_student_network.textContent = "Waiting for an ask...";
  els.results_title.textContent = "Counter-offer from the sample peer";
  els.results_summary.textContent = "";
  setStep(1);
  setBusy(false);
  setStatus("idle", "Ready. Build your card, then ask the peer page.");
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }
}

function init() {
  cacheElements();
  state.initialConsentHtml = els.consent_area.innerHTML;

  const peer = new URL(defaultPeerUrl());
  els.peer_url.value = peer.href;
  try {
    els.peer_link.href = peer.href;
  } catch {
    // Keep the production link when the query value is not a full URL.
  }

  els.plan_date.value = initialPlanDate();
  els.date_today.textContent = todayLocal();
  els.date_today.addEventListener("click", () => {
    els.plan_date.value = todayLocal();
  });
  els.date_stress.addEventListener("click", () => {
    els.plan_date.value = "2027-01-07";
  });

  els.profile_form.addEventListener("input", renderCardPreview);
  els.profile_form.addEventListener("change", renderCardPreview);
  els.profile_form.addEventListener("submit", (event) => {
    event.preventDefault();
    askPeer();
  });
  els.reset_pact.addEventListener("click", resetConsole);
  els.new_ask.addEventListener("click", resetConsole);
  els.review_pact.addEventListener("click", reviewPact);
  els.clear_log.addEventListener("click", clearLog);
  els.copy_pact.addEventListener("click", async () => {
    const copied = await copyText(state.pactMarkdown);
    els.copy_pact.textContent = copied ? "Copied" : "Copy failed";
    setTimeout(() => { els.copy_pact.textContent = "Copy Markdown"; }, 1600);
  });
  els.download_pact.addEventListener("click", () => {
    const blob = new Blob([state.pactMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "team-pact.md";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    els.download_pact.textContent = "Downloaded";
    setTimeout(() => { els.download_pact.textContent = "Download .md"; }, 1600);
  });

  renderCardPreview();
  renderRawSlot(els.raw_student_manifest, {
    kicker: "Site A · this page",
    title: "agent-manifest.json",
    url: new URL("./agent-manifest.json", location.href).href,
    raw: "Waiting for an ask...",
    note: "The student page declares teampact/1 and its optional model-backed network.",
  });
  setBusy(false);
  setStatus("idle", "Ready. Build your card, then ask the peer page.");
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}

// Exported for tests that check the local Markdown builder without a browser.
export { buildPactMarkdown, THEME_NAMES, SKILL_NAMES, ROLE_NAMES, PROTOCOL };
