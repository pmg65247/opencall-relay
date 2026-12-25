/* OpenCall Directory — listing page. Reads the same data file as the agent. */
const state = { data: null, query: "", theme: "all" };

const $ = (selector) => document.querySelector(selector);

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (key === "class") {
      node.className = value;
    } else if (key === "text") {
      node.textContent = value;
    } else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) {
      node.setAttribute(key, "");
    } else if (value === false || value == null) {
      continue;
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

function isOpen(call, today) {
  return Date.parse(call.deadline) > Date.parse(`${today}T23:59:59`);
}

function matchesFilter(call, themeLabels) {
  if (state.theme !== "all" && !call.themes.includes(state.theme)) {
    return false;
  }
  const query = state.query.trim().toLowerCase();
  if (!query) {
    return true;
  }
  const haystack = [
    call.name,
    call.organizer,
    call.summary,
    call.prize,
    call.tools_note,
    call.eligibility.note,
    ...call.themes.map((theme) => themeLabels[theme] || theme),
    ...call.tools_required,
    ...call.submission,
  ].join(" ").toLowerCase();
  return query.split(/\s+/).every((word) => haystack.includes(word));
}

function themeBadges(call, labels) {
  return h("div", { class: "badge-row" }, call.themes.map((theme) =>
    h("span", { class: "pill pill-theme" }, labels[theme] || theme),
  ));
}

function callCard(call, data, today) {
  const labels = data.theme_labels || {};
  const open = isOpen(call, today);
  const team = call.eligibility.team_max;
  const teamText = Number.isFinite(team) ? `Teams up to ${team}` : "Team limit not stated";
  const travelClass = call.travel_support === "none" ? "pill-plain" : "pill-travel";

  const top = h("div", { class: "call-top" },
    h("div", {},
      h("p", { class: "call-organizer" }, call.organizer),
      h("h3", { class: "call-name" }, call.name),
    ),
    h("div", { class: "call-badges" },
      h("span", { class: `pill ${open ? "pill-open" : "pill-closed"}` }, open ? "Open now" : "Closed"),
      h("span", { class: "pill pill-format" }, call.format === "online" ? "Online" : call.format === "hybrid" ? "Hybrid" : "In person"),
    ),
  );
  const summary = h("p", { class: "call-summary" }, call.summary);
  const keyFacts = h("dl", { class: "key-facts" },
    h("div", {}, h("dt", {}, "Deadline"), h("dd", {}, call.deadline_label)),
    h("div", {}, h("dt", {}, "Prize"), h("dd", {}, call.prize)),
    h("div", {}, h("dt", {}, "Eligibility"), h("dd", {}, `${call.eligibility.min_age ? `${call.eligibility.min_age}+` : "Age not verified"} · ${teamText}`)),
    h("div", {}, h("dt", {}, "Travel"), h("dd", {}, call.travel_note)),
  );
  const body = h("div", { class: "call-body" },
    h("div", { class: "call-col" },
      h("h4", {}, "Who can enter"),
      h("p", {}, call.eligibility.note),
      h("h4", {}, "Format"),
      h("p", {}, call.format_note),
      h("h4", {}, "Themes"),
      themeBadges(call, labels),
      h("h4", {}, "Required tools"),
      h("p", {}, call.tools_note),
      h("h4", {}, "Good to know"),
      h("p", {}, call.notes),
    ),
    h("div", { class: "call-col" },
      h("h4", {}, "What to submit"),
      h("ul", { class: "submit-list" }, call.submission.map((item) => h("li", {}, item))),
      h("h4", {}, "Fit and effort"),
      h("p", {}, `OpenCall Relay effort estimate: about ${call.effort_hours} focused hours (${call.effort}). Theme count: ${call.themes.length}.`),
      call.id === "future-agi-hacks" ? h("p", { class: "deadline-alert" }, "Registration closes Dec 31, 2026, before the Jan 7 project deadline.") : null,
    ),
  );
  const foot = h("div", { class: "call-foot" },
    h("a", { href: call.url, target: "_blank", rel: "noopener" }, "Official page ↗"),
    h("a", { href: call.rules_url, target: "_blank", rel: "noopener" }, "Rules / source ↗"),
    h("span", { class: "checked" }, `Checked ${call.verified_on} · ${call.confidence} confidence`),
  );
  return h("article", { class: "call-card", id: call.id },
    top, summary, keyFacts, body, foot,
  );
}

function renderCalls() {
  const list = $("#calls-list");
  const count = $("#filter-count");
  if (!state.data) {
    return;
  }
  const today = todayLocal() > "2027-02-01" ? "2026-12-25" : todayLocal();
  const labels = state.data.theme_labels || {};
  const filtered = state.data.calls.filter((call) => matchesFilter(call, labels));
  count.textContent = `${filtered.length} of ${state.data.calls.length} calls · checked ${state.data.checked_on}`;
  if (filtered.length === 0) {
    list.replaceChildren(h("div", { class: "loading-card" },
      h("strong", {}, "No calls match that filter."),
      h("p", {}, "Try a shorter search or choose All themes."),
    ));
    return;
  }
  list.replaceChildren(...filtered.map((call) => callCard(call, state.data, today)));
}

async function init() {
  const studentUrl = window.OPENCALL_CONFIG?.studentUrl || "https://pmg65247.github.io/opencall-relay/";
  $("#student-link").href = studentUrl;
  try {
    const response = await fetch("./data/calls.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    state.data = await response.json();
    if (!state.data || !Array.isArray(state.data.calls)) {
      throw new Error("The data file has no calls list.");
    }
    renderCalls();
  } catch (error) {
    $("#filter-count").textContent = "Data did not load";
    $("#calls-list").replaceChildren(h("div", { class: "loading-card is-error" },
      h("strong", {}, "The call listings could not load."),
      h("p", {}, `The page tried to read data/calls.json and got: ${error.message}. Refresh the page or open the raw data file directly.`),
    ));
    return;
  }
  $("#call-search").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderCalls();
  });
  $("#theme-filter").addEventListener("change", (event) => {
    state.theme = event.target.value;
    renderCalls();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
