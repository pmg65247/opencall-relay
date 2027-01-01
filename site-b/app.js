/* OpenCall Peer — sample peer page. Reads the same data file as the peer agent. */
const state = { data: null };

const $ = (selector) => document.querySelector(selector);

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, "");
    else if (value === false || value == null) continue;
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function names(labels, ids) {
  return (ids || []).map((id) => labels?.[id] || id);
}

function renderPeer(data) {
  const { peer, labels } = data;
  const card = peer.card;
  const cardRows = [
    ["is_adult", card.is_adult ? "Yes" : "No"],
    ["is_student", card.is_student ? "Yes" : "No"],
    ["region", card.region],
    ["work_modes", card.work_modes.join(", ")],
    ["themes", names(labels?.themes, card.themes).join(", ")],
    ["brings", names(labels?.skills, card.brings).join(", ")],
    ["needs", names(labels?.skills, card.needs).join(", ")],
    ["role", labels?.roles?.[card.role] || card.role],
    ["weekly_hours", `${card.weekly_hours} focus hours a week`],
    ["team_size", `${card.team_size} people`],
  ];

  $("#peer-card").replaceChildren(
    h("article", { class: "peer-card" },
      h("div", { class: "peer-card-head" },
        h("div", {},
          h("p", { class: "call-organizer" }, "Sample peer work card"),
          h("h3", { class: "call-name" }, peer.display_name),
        ),
        h("span", { class: "pill pill-sample" }, "Sample · not a real student"),
      ),
      h("p", { class: "sample-banner" }, peer.note),
      h("dl", { class: "peer-facts" }, cardRows.map(([key, value]) =>
        h("div", {}, h("dt", {}, h("code", {}, key)), h("dd", {}, value)))),
      h("p", { class: "result-note" }, `Data file: data/peer.json · schema ${data.schema} · checked ${data.checked_on} · label ${peer.label}`),
    ),
    h("aside", { class: "peer-card peer-side" },
      h("h3", {}, "Standing rules this agent applies"),
      h("ul", { class: "plain-list" },
        h("li", {}, `Adults only: ${peer.is_adult ? "yes" : "no"}`),
        h("li", {}, `Current students only: ${peer.students_only ? "yes" : "no"}`),
        h("li", {}, `Accepts work modes: ${peer.accepts_modes.join(", ")}`),
        h("li", {}, `Minimum focus hours a week: ${peer.min_hours}`),
        h("li", {}, `Team size limit: ${peer.team_max}`),
        h("li", {}, `Roles wanted: ${names(labels?.roles, peer.roles_wanted).join(", ")}`),
      ),
      h("p", { class: "result-note" }, "The agent applies these rules to every offer. It returns a counter-offer and open items; it never shares a name or contact detail."),
    ),
  );

  $("#peer-rules").replaceChildren(
    h("div", { class: "rules-panel-inner" },
      h("h3", {}, "What this page does and does not do"),
      h("div", { class: "counter-grid" },
        h("section", { class: "counter-block" },
          h("h4", {}, "It does"),
          h("ul", { class: "plain-list" },
            h("li", {}, "Read a 10-field work card from a student page."),
            h("li", {}, "Check age, student status, work mode and deadline as hard limits."),
            h("li", {}, "Score theme, complement, hours, role and team-size fit out of 100."),
            h("li", {}, "Return a counter-offer with roles, hours and draft milestones."),
          ),
        ),
        h("section", { class: "counter-block" },
          h("h4", {}, "It does not"),
          h("ul", { class: "plain-list" },
            h("li", {}, "Contact the sample peer owner or share contact details."),
            h("li", {}, "Confirm for a real person or book a meeting."),
            h("li", {}, "Submit to the organizer, pay a fee or send email."),
            h("li", {}, "Keep or return private fields from the card."),
          ),
        ),
      ),
    ),
  );
}

function renderCall(data) {
  const { call } = data;
  $("#call-card").replaceChildren(
    h("article", { class: "call-card" },
      h("div", { class: "call-top" },
        h("div", {},
          h("p", { class: "call-organizer" }, call.organizer),
          h("h3", { class: "call-name" }, call.name),
        ),
        h("div", { class: "call-badges" },
          h("span", { class: "pill pill-open" }, "Target call"),
          h("span", { class: "pill pill-format" }, "Online"),
        ),
      ),
      h("dl", { class: "key-facts" },
        h("div", {}, h("dt", {}, "Deadline"), h("dd", {}, call.deadline_label)),
        h("div", {}, h("dt", {}, "Checked"), h("dd", {}, `${call.verified_on} · ${call.confidence} confidence`)),
        h("div", {}, h("dt", {}, "Entry"), h("dd", {}, "Student team pact demo")),
      ),
      h("h4", {}, "What the call asks you to submit"),
      h("ul", { class: "submit-list" }, call.submission.map((item) => h("li", {}, item))),
      h("p", { class: "result-note" }, call.note),
      h("div", { class: "call-foot" },
        h("a", { href: call.url, target: "_blank", rel: "noopener" }, "Official page ↗"),
        h("a", { href: call.rules_url, target: "_blank", rel: "noopener" }, "Official rules ↗"),
      ),
    ),
  );
}

async function init() {
  const studentUrl = window.OPENCALL_CONFIG?.studentUrl || "https://pmg65247.github.io/opencall-relay/";
  $("#student-link").href = studentUrl;
  try {
    const response = await fetch("./data/peer.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data || data.schema !== "teampact-peer/1" || !data.peer || !data.call) {
      throw new Error("The data file has no peer card or target call.");
    }
    state.data = data;
    $("#peer-status").textContent = "Sample peer page. This is not a real student. Data checked " + data.checked_on + ".";
    renderPeer(data);
    renderCall(data);
  } catch (error) {
    $("#peer-status").textContent = "The sample peer data did not load.";
    $("#peer-card").replaceChildren(h("div", { class: "loading-card is-error" },
      h("strong", {}, "The peer data could not load."),
      h("p", {}, `The page tried to read data/peer.json and got: ${error.message}. Refresh the page or open the raw data file directly.`),
    ));
    $("#call-card").replaceChildren(h("div", { class: "loading-card is-error" },
      h("strong", {}, "The target call could not load."),
      h("p", {}, "Refresh the page to try again."),
    ));
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
