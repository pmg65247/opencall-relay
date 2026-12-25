/**
 * OpenCall Relay consent card + manifest reader widget.
 *
 * Drop-in ES module. No dependencies, no build step.
 *   import { mountConsentCard, mountManifestViewer } from "./opencall-relay-consent.js";
 *   await mountConsentCard(container, {
 *     title: "Let this student agent ask the directory?",
 *     destination: "https://directory.example",
 *     purpose: "Find open calls that fit my card.",
 *     sharedFields: ["age band", "region", "themes"],
 *     keptLocal: ["name", "email", "API keys"],
 *     approveLabel: "Allow this lookup",
 *     declineLabel: "Not now",
 *   });
 */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function list(items) {
  const ul = el("ul", "relay-widget-list");
  for (const item of items || []) {
    ul.append(el("li", "", String(item)));
  }
  return ul;
}

/**
 * Render a plain-language consent card and resolve to "allow" or "decline".
 * The card never sends anything; the caller acts only after it resolves.
 */
export function mountConsentCard(container, options = {}) {
  if (!container) {
    return Promise.reject(new Error("mountConsentCard needs a container element."));
  }
  container.replaceChildren();
  return new Promise((resolve) => {
    const card = el("section", "relay-widget-card");
    card.setAttribute("role", "group");
    card.setAttribute("aria-labelledby", options.headingId || "relay-consent-title");

    const top = el("div", "relay-widget-top");
    top.append(el("span", "relay-widget-kicker", options.kicker || "Your permission"));
    if (options.step) {
      top.append(el("span", "relay-widget-step", options.step));
    }
    card.append(top);
    const title = el("h3", "relay-widget-title", options.title || "Allow this contact?");
    title.id = options.headingId || "relay-consent-title";
    card.append(title);

    if (options.destination) {
      const row = el("div", "relay-widget-destination");
      row.append(el("span", "relay-widget-label", "Goes to"));
      row.append(el("code", "", options.destination));
      card.append(row);
    }
    if (options.purpose) {
      card.append(el("p", "relay-widget-purpose", options.purpose));
    }

    const columns = el("div", "relay-widget-columns");
    if (Array.isArray(options.sharedFields)) {
      const shared = el("div", "relay-widget-column relay-widget-shared");
      shared.append(el("h4", "", "Shared for this lookup"));
      shared.append(list(options.sharedFields));
      columns.append(shared);
    }
    if (Array.isArray(options.keptLocal)) {
      const local = el("div", "relay-widget-column relay-widget-local");
      local.append(el("h4", "", "Stays on this device"));
      local.append(list(options.keptLocal));
      columns.append(local);
    }
    if (columns.childElementCount) {
      card.append(columns);
    }
    if (Array.isArray(options.items) && options.items.length) {
      const box = el("div", "relay-widget-items");
      box.append(el("h4", "", options.itemsTitle || "Included in this step"));
      box.append(list(options.items));
      card.append(box);
    }
    if (options.note) {
      card.append(el("p", "relay-widget-note", options.note));
    }

    const actions = el("div", "relay-widget-actions");
    const decline = el("button", "relay-widget-button relay-widget-decline", options.declineLabel || "Not now");
    decline.type = "button";
    const approve = el("button", "relay-widget-button relay-widget-approve", options.approveLabel || "Allow");
    approve.type = "button";
    decline.addEventListener("click", () => {
      card.classList.add("is-decided");
      actions.querySelectorAll("button").forEach((button) => { button.disabled = true; });
      resolve("decline");
    });
    approve.addEventListener("click", () => {
      card.classList.add("is-decided");
      actions.querySelectorAll("button").forEach((button) => { button.disabled = true; });
      resolve("allow");
    });
    actions.append(decline, approve);
    card.append(actions);
    container.append(card);
    // Start focus on the heading, not a button, so a stray Enter does nothing.
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  });
}

/**
 * Show the raw public file that was loaded, plus a small header.
 * The raw JSON is written with textContent, never innerHTML.
 */
export function mountManifestViewer(container, options = {}) {
  if (!container) {
    return;
  }
  container.replaceChildren();
  const card = el("div", "relay-widget-manifest");
  const head = el("div", "relay-widget-manifest-head");
  const title = el("div", "relay-widget-manifest-title", options.title || "Public file");
  const meta = el("div", "relay-widget-manifest-meta", options.meta || "");
  head.append(title, meta);
  if (options.href) {
    const link = el("a", "relay-widget-manifest-link", "Open raw file");
    link.href = options.href;
    link.target = "_blank";
    link.rel = "noopener";
    head.append(link);
  }
  card.append(head);
  const pre = el("pre", "relay-widget-raw");
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", `${options.title || "Public file"} raw JSON`);
  pre.textContent = options.raw || "Waiting for the public file...";
  card.append(pre);
  container.append(card);
}

export default { mountConsentCard, mountManifestViewer };
