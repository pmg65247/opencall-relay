/**
 * Site A's student-side relay.
 *
 * It holds the student's local constraints, builds the minimal card that is
 * allowed to leave Site A, loads the directory's public files over HTTP, and
 * sends protocol messages to the directory agent.
 *
 * No key, name, email, school, or API credential is part of a card.
 */

export const PROTOCOL = "opencall-relay/1";
export const STUDENT_AGENT = "student_portfolio_agent";
export const DIRECTORY_AGENT = "directory_agent";
export const DEFAULT_DIRECTORY_URL = "https://pmg65247.github.io/opencall-directory/";

export const LOCAL_CONSTRAINTS = Object.freeze([
  { id: "adult", label: "I am 18 or older", test: (card) => card.is_adult === true },
  { id: "student", label: "I am a current student", test: (card) => card.is_student === true },
  { id: "region", label: "I am in the US, North Carolina", test: (card) => card.region === "US-NC" },
  { id: "online_or_funded", label: "I will not pay for travel myself", test: (card) => card.travel === "with_support" },
  { id: "runway", label: "I need at least 7 days before a deadline", test: (card) => card.weekly_hours >= 1 },
]);

export const PRIVATE_FIELDS_NEVER_SHARED = Object.freeze([
  "name",
  "GitHub handle",
  "school",
  "email",
  "API keys",
  "messages to other sites",
]);

/** Only these fields can appear in the card sent to the directory. */
export function buildStudentCard(profile) {
  const themes = Array.isArray(profile.themes) ? profile.themes : [];
  const stack = Array.isArray(profile.stack) ? profile.stack : [];
  return {
    age_band: "18-19",
    is_adult: true,
    is_student: true,
    region: "US-NC",
    work_modes: ["online", "hybrid"],
    travel: "with_support",
    themes: [...new Set(themes)],
    team_size: Math.max(1, Math.trunc(Number(profile.teamSize) || 1)),
    weekly_hours: Math.max(1, Math.trunc(Number(profile.weeklyHours) || 10)),
    stack: [...new Set(stack)],
  };
}

/** A readable hard-constraint check for the card, kept on the student side. */
export function checkLocalConstraints(card) {
  return LOCAL_CONSTRAINTS.map((constraint) => ({
    id: constraint.id,
    label: constraint.label,
    passed: constraint.test(card),
  }));
}

export function defaultDirectoryUrl() {
  const query = new URLSearchParams(globalThis.location?.search || "").get("directory");
  if (query) {
    return query;
  }
  if (globalThis.location?.hostname === "127.0.0.1") {
    return "http://localhost:8081/";
  }
  if (globalThis.location?.hostname === "localhost") {
    return "http://127.0.0.1:8081/";
  }
  const configured = globalThis.OPENCALL_CONFIG?.directoryUrl;
  if (configured) {
    return configured;
  }
  return DEFAULT_DIRECTORY_URL;
}

export function normalizeBaseUrl(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw new Error("Enter a full directory URL, such as https://pmg65247.github.io/opencall-directory/.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("The directory URL must start with http:// or https://.");
  }
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Use HTTPS for a directory that is not on this computer.");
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
    throw new Error(`Could not fetch ${url}. The directory may be offline, or it may not allow cross-origin reads (CORS).`);
  }
  if (!response.ok) {
    onEvent({ ...event, phase: "error", status: response.status });
    throw new Error(`${url} returned HTTP ${response.status}. Check the directory URL.`);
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
 * Fetch the directory's agent-manifest.json and its declared network file.
 * Nothing else is executed here; the caller must have consent first.
 */
export async function readPublishedDirectory(baseUrl, options = {}) {
  const base = normalizeBaseUrl(baseUrl);
  const manifestUrl = new URL("agent-manifest.json", base).href;
  const manifestFetch = await fetchPublic(manifestUrl, { ...options, label: "Directory manifest" });
  let manifest;
  try {
    manifest = JSON.parse(manifestFetch.text);
  } catch {
    throw new Error("The directory's agent-manifest.json is not valid JSON.");
  }
  if (!manifest || typeof manifest !== "object" || !Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    throw new Error("The directory manifest has no networks list.");
  }
  const network = manifest.networks[0];
  if (!network.name || !network.front_man || !network.hocon) {
    throw new Error("The directory manifest's first network needs name, front_man, and hocon.");
  }
  const relay = manifest.relay_agent;
  if (!relay || relay.protocol !== PROTOCOL || !relay.module || !relay.data) {
    throw new Error(`The directory does not publish a relay_agent entry for ${PROTOCOL}.`);
  }
  const moduleUrl = new URL(relay.module, base).href;
  const dataUrl = new URL(relay.data, base).href;
  const networkUrl = new URL(network.hocon, base).href;
  if (!isSameOrigin(moduleUrl, base) || !isSameOrigin(dataUrl, base) || !isSameOrigin(networkUrl, base)) {
    throw new Error("The directory's relay files must stay on the directory's own origin.");
  }

  // The declared network must load and name the same front agent. This is
  // the spec's file: the raw copy is shown on the page.
  const networkFetch = await fetchPublic(networkUrl, { ...options, label: "Directory network" });
  let networkRaw;
  try {
    networkRaw = JSON.parse(networkFetch.text);
  } catch {
    throw new Error("The directory's network file is not valid JSON.");
  }
  const agents = Array.isArray(networkRaw) ? networkRaw : networkRaw.tools;
  if (!Array.isArray(agents) || !agents.some((agent) => agent.name === network.front_man)) {
    throw new Error(`The directory network does not define its front agent ${network.front_man}.`);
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

/** Load the directory agent module declared by the directory manifest. */
export async function connectDirectory(published, { onEvent = () => {} } = {}) {
  const started = performance.now();
  onEvent({ kind: "http", method: "GET", url: published.moduleUrl, phase: "start", label: "Directory agent module" });
  let module;
  try {
    module = await import(/* @vite-ignore */ published.moduleUrl);
  } catch (error) {
    onEvent({ kind: "http", method: "GET", url: published.moduleUrl, phase: "error", error: error.message || String(error) });
    throw new Error("Could not load the directory agent module. Check the directory's relay_agent.module path.");
  }
  onEvent({
    kind: "http",
    method: "GET",
    url: published.moduleUrl,
    phase: "done",
    status: 200,
    bytes: null,
    ms: Math.max(0, Math.round(performance.now() - started)),
    label: "Directory agent module",
  });
  if (typeof module.createDirectoryAgent !== "function") {
    throw new Error("The directory agent module does not export createDirectoryAgent.");
  }
  return module.createDirectoryAgent({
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
    to: DIRECTORY_AGENT,
    request_id: payload.request_id || messageId(type),
    type,
    ...payload,
  };
}

export function assertDirectoryReply(reply, expectedType) {
  if (!reply || typeof reply !== "object") {
    throw new Error("The directory agent returned an empty reply.");
  }
  if (reply.protocol !== PROTOCOL || reply.from !== DIRECTORY_AGENT) {
    throw new Error("The directory agent reply used an unexpected protocol or sender.");
  }
  if (expectedType && reply.type !== expectedType) {
    throw new Error(`The directory agent sent ${String(reply.type)} instead of ${expectedType}.`);
  }
  return reply;
}
