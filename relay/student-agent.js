/**
 * Site A's student-side pact relay.
 *
 * It holds the student's local hard limits, builds the 10-field work card that
 * is allowed to leave Site A, loads the peer page's public files over HTTP,
 * and sends Team Pact messages to the peer agent.
 *
 * No key, name, email, school, contact handle or credential is part of a card.
 */

export const PROTOCOL = "teampact/1";
export const STUDENT_AGENT = "student_pact_agent";
export const PEER_AGENT = "peer_pact_agent";
export const DEFAULT_PEER_URL = "https://pmg65247.github.io/opencall-directory/";

export const LOCAL_CONSTRAINTS = Object.freeze([
  { id: "adult", label: "I am 18 or older", test: (card) => card.is_adult === true },
  { id: "student", label: "I am a current student", test: (card) => card.is_student === true },
  { id: "online", label: "I will meet online or hybrid", test: (card) => card.work_modes.some((mode) => ["online", "hybrid"].includes(mode)) },
  { id: "hours", label: "I can give at least 8 focus hours a week", test: (card) => card.weekly_hours >= 8 },
  { id: "contact", label: "My contact details stay on this page", test: () => true },
]);

export const PRIVATE_FIELDS_NEVER_SHARED = Object.freeze([
  "name",
  "school",
  "email",
  "GitHub handle",
  "Discord or other contact handle",
  "API keys",
  "private notes",
]);

/** Only these 10 fields can appear in the card sent to the peer page. */
export function buildStudentCard(profile) {
  const themes = Array.isArray(profile.themes) ? profile.themes : [];
  const brings = Array.isArray(profile.brings) ? profile.brings : [];
  const needs = Array.isArray(profile.needs) ? profile.needs : [];
  const roles = ["builder", "designer", "researcher", "presenter", "data", "generalist"];
  return {
    is_adult: true,
    is_student: true,
    region: "US-NC",
    work_modes: ["online", "hybrid"],
    themes: [...new Set(themes)].slice(0, 6),
    brings: [...new Set(brings)].slice(0, 8),
    needs: [...new Set(needs)].slice(0, 8),
    role: roles.includes(profile.role) ? profile.role : "builder",
    weekly_hours: Math.min(40, Math.max(1, Math.trunc(Number(profile.weeklyHours) || 15))),
    team_size: Math.min(6, Math.max(2, Math.trunc(Number(profile.teamSize) || 2))),
  };
}

/** A readable hard-limit check for the card, kept on the student side. */
export function checkLocalConstraints(card) {
  return LOCAL_CONSTRAINTS.map((constraint) => ({
    id: constraint.id,
    label: constraint.label,
    passed: constraint.test(card),
  }));
}

export function defaultPeerUrl() {
  const query = new URLSearchParams(globalThis.location?.search || "");
  const fromQuery = query.get("peer") || query.get("directory");
  if (fromQuery) {
    return fromQuery;
  }
  if (globalThis.location?.hostname === "127.0.0.1") {
    return "http://localhost:8081/";
  }
  if (globalThis.location?.hostname === "localhost") {
    return "http://127.0.0.1:8081/";
  }
  const configured = globalThis.OPENCALL_CONFIG?.peerUrl || globalThis.OPENCALL_CONFIG?.directoryUrl;
  if (configured) {
    return configured;
  }
  return DEFAULT_PEER_URL;
}

export function normalizePeerUrl(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw new Error("Enter a full peer page URL, such as https://pmg65247.github.io/opencall-directory/.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("The peer page URL must start with http:// or https://.");
  }
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Use HTTPS for a peer page that is not on this computer.");
  }
  url.hash = "";
  url.search = "";
  if (!url.pathname.endsWith("/")) {
    url.pathname += "/";
  }
  return url;
}

function isSameOrigin(url, base) {
  return new URL(url, base).origin === base.origin;
}

/** A fetch helper that records each HTTP GET for the live log. */
export async function fetchPublic(url, { fetchImpl = globalThis.fetch, onEvent = () => {}, label = "" } = {}) {
  const started = performance.now();
  const event = { kind: "http", method: "GET", url, label };
  onEvent({ ...event, phase: "start" });
  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      mode: "cors",
      // No cookies go to another origin. Same-origin cookies may go along so a
      // preview gateway or a same-origin static host can keep its own session.
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json, text/javascript, */*" },
    });
  } catch (error) {
    onEvent({ ...event, phase: "error", error: error.message || String(error) });
    throw new Error(`Could not fetch ${url}. The peer page may be offline, or it may not allow cross-origin reads (CORS).`);
  }
  if (!response.ok) {
    onEvent({ ...event, phase: "error", status: response.status });
    throw new Error(`${url} returned HTTP ${response.status}. Check the peer page URL.`);
  }
  const text = await response.text();
  onEvent({
    ...event,
    phase: "done",
    status: response.status,
    bytes: new TextEncoder().encode(text).length,
    ms: Math.max(0, Math.round(performance.now() - started)),
  });
  return { response, text, url };
}

/**
 * Fetch the peer page's agent-manifest.json and its declared network file.
 * Nothing else is executed here; the caller must have consent first.
 */
export async function readPublishedPeer(baseUrl, options = {}) {
  const base = normalizePeerUrl(baseUrl);
  const manifestUrl = new URL("agent-manifest.json", base).href;
  const manifestFetch = await fetchPublic(manifestUrl, { ...options, label: "Peer manifest" });
  let manifest;
  try {
    manifest = JSON.parse(manifestFetch.text);
  } catch {
    throw new Error("The peer page's agent-manifest.json is not valid JSON.");
  }
  if (!manifest || typeof manifest !== "object" || !Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    throw new Error("The peer manifest has no networks list.");
  }
  const network = manifest.networks[0];
  if (!network.name || !network.front_man || !network.hocon) {
    throw new Error("The peer manifest's first network needs name, front_man, and hocon.");
  }
  const relay = manifest.relay_agent;
  if (!relay || relay.protocol !== PROTOCOL || !relay.module || !relay.data) {
    throw new Error(`The peer page does not publish a relay_agent entry for ${PROTOCOL}.`);
  }
  const moduleUrl = new URL(relay.module, base).href;
  const dataUrl = new URL(relay.data, base).href;
  const networkUrl = new URL(network.hocon, base).href;
  if (!isSameOrigin(moduleUrl, base) || !isSameOrigin(dataUrl, base) || !isSameOrigin(networkUrl, base)) {
    throw new Error("The peer page's relay files must stay on the peer page's own origin.");
  }

  const networkFetch = await fetchPublic(networkUrl, { ...options, label: "Peer network" });
  let networkRaw;
  try {
    networkRaw = JSON.parse(networkFetch.text);
  } catch {
    throw new Error("The peer page's network file is not valid JSON.");
  }
  const agents = Array.isArray(networkRaw) ? networkRaw : networkRaw.tools;
  if (!Array.isArray(agents) || !agents.some((agent) => agent.name === network.front_man)) {
    throw new Error(`The peer network does not define its front agent ${network.front_man}.`);
  }

  return {
    baseUrl: base.href,
    manifestUrl,
    networkUrl,
    moduleUrl,
    dataUrl,
    manifest,
    manifestRaw: manifestFetch.text,
    network,
    networkRaw: networkFetch.text,
    relay,
    origin: base.origin,
  };
}

/** Load the peer agent module declared by the peer manifest. */
export async function connectPeer(published, { onEvent = () => {} } = {}) {
  const started = performance.now();
  onEvent({ kind: "http", method: "GET", url: published.moduleUrl, phase: "start", label: "Peer agent module" });
  let module;
  try {
    module = await import(/* @vite-ignore */ published.moduleUrl);
  } catch (error) {
    onEvent({ kind: "http", method: "GET", url: published.moduleUrl, phase: "error", error: error.message || String(error) });
    throw new Error("Could not load the peer agent module. Check the peer page's relay_agent.module path.");
  }
  onEvent({
    kind: "http",
    method: "GET",
    url: published.moduleUrl,
    phase: "done",
    status: 200,
    bytes: null,
    ms: Math.max(0, Math.round(performance.now() - started)),
    label: "Peer agent module",
  });
  if (typeof module.createPeerAgent !== "function") {
    throw new Error("The peer agent module does not export createPeerAgent.");
  }
  return module.createPeerAgent({
    dataUrl: published.dataUrl,
    manifest: published.manifest,
    onEvent,
  });
}

export function messageId(prefix = "relay") {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function makeMessage(type, payload = {}) {
  return {
    protocol: PROTOCOL,
    from: STUDENT_AGENT,
    to: PEER_AGENT,
    request_id: payload.request_id || messageId(type),
    type,
    ...payload,
  };
}

export function assertPeerReply(reply, expectedType) {
  if (!reply || typeof reply !== "object") {
    throw new Error("The peer agent returned an empty reply.");
  }
  if (reply.protocol !== PROTOCOL || reply.from !== PEER_AGENT) {
    throw new Error("The peer agent reply used an unexpected protocol or sender.");
  }
  if (expectedType && reply.type !== expectedType) {
    throw new Error(`The peer agent sent ${String(reply.type)} instead of ${expectedType}.`);
  }
  return reply;
}
