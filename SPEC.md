# OpenCall Relay protocol — `opencall-relay/1`

**Status:** v1, reference implementation. Written December 31, 2026.
**Author:** Pushpit Maggo. **License:** MIT.
**Reference implementation:** this repository (Site A and Site B). No independent implementation exists yet.

## 1. The claim this spec makes

**Any static website can be a callable agent.** It publishes its agent code and public data over HTTP. Another site loads them in the visitor's browser, holds a real agent-to-agent negotiation with them, and stops at a plain consent gate before any data leaves or any output is built. No server process, no API key, no account.

The rest of this file defines the smallest contract that makes that claim true, and states what it does not cover.

## 2. What is new here

The agent manifest, resolved network file, browser runtime and peer-loading model come from the Open Agentic Web MVP spec (`cognizant-ai-labs/agentic-web`). This document does not replace or extend that discovery layer. It sits on top of peer loading.

What this spec adds:

1. **A relay file contract.** A manifest may carry a `relay_agent` block that declares a same-origin agent module and a same-origin data file. A caller can check the declaration and load both over HTTP.
2. **A three-message negotiation.** `hello → ready`, `search → matches`, `negotiate → plan`. The reply carries a fit score, plain reasons, conflict codes and a short pitch outline, not just raw data.
3. **A fixed leave-the-page card.** The caller can send only 10 named fields. Both sides filter to that allowlist; extra fields are dropped and never echoed.
4. **Two consent gates in the caller.** Gate 1 comes before any HTTP contact. Gate 2 comes before any output is built. Decline at gate 1 means zero requests.
5. **A readable trace.** Every HTTP read and every message is shown with the direction (`A → B`, `B → A`) or the label `this browser`.
6. **A deterministic reference agent.** The directory agent uses rules, not a model, so the whole negotiation runs with no key, in tests and in the browser.

Not claimed: this is not a standards-body specification, has no independent adopters, and is not a security boundary. Section 10 states the limits.

## 3. Roles and scope

| Role | Agent name | Owns |
| --- | --- | --- |
| Caller | `student_portfolio_agent` | The visitor's card, the consent gates, the HTTP reads, the log, the local output |
| Publisher | `directory_agent` | The public manifest, network file, agent module and data file |

v1 fixes these two role names and the open-call message set. The envelope and file contract are written so other pairs of roles can reuse them, but no other pair is implemented or tested. A publisher is any static host that serves the files in section 4. A caller is any page that runs the sequence in section 5.

## 4. Publisher contract

All paths are relative to the publisher's base URL. All four resources must return HTTP 200 with CORS enabled (`Access-Control-Allow-Origin`). The host must be HTTPS, except on loopback (`localhost`, `127.0.0.1`, `[::1]`) for local tests.

### 4.1 Required files

| File | Purpose |
| --- | --- |
| `agent-manifest.json` | Standard manifest, plus the `relay_agent` block below |
| Resolved network file named by `networks[0].hocon` (for example `directory_agent.network.json`) | Standard resolved network; must define the front agent `networks[0].front_man` |
| Agent module named by `relay_agent.module` (for example `relay/directory-agent.js`) | ES module that exports `createDirectoryAgent` |
| Data file named by `relay_agent.data` (for example `data/calls.json`) | JSON document the agent fetches on first use |

### 4.2 `relay_agent` block

```json
"relay_agent": {
  "protocol": "opencall-relay/1",
  "role": "directory_agent",
  "module": "./relay/directory-agent.js",
  "data": "./data/calls.json",
  "transport": "peer-module-over-http"
}
```

`protocol`, `role`, `module` and `data` are required. `module` and `data` must resolve to the publisher's own origin. A caller must reject a manifest with a missing block, a different protocol or a cross-origin path.

### 4.3 Module contract

The module must have no imports and no DOM access, and must export one function:

```js
export function createDirectoryAgent({ dataUrl, fetchImpl = fetch, manifest, onEvent } = {})
```

It returns an object with `agent` (`"directory_agent"`), `protocol`, `manifest`, `load()`, `receive(message)` (async) and `info()`. The module fetches `dataUrl` itself on first use and passes each HTTP read to `onEvent`.

### 4.4 Data document

`data/calls.json` uses schema `opencall-directory/1`: `checked_on` (YYYY-MM-DD), `theme_labels` (id → display name) and `calls` (non-empty array). Every call needs `id`, `name`, `organizer`, `summary`, `url`, `rules_url`, `deadline` (ISO 8601 with offset), `deadline_label`, `prize`, `prize_is_cash`, `cash_prize_usd`, `prize_detail`, `format`, `format_note`, `travel_support`, `travel_note`, `tools_required`, `tools_note`, `themes`, `eligibility` (`min_age`, `students_only`, `region_scope`, `team_max`, optional `note`), `effort_hours`, `effort`, `submission`, `pitch_outline` (exactly 3 steps), `apply_checklist`, `confidence` (`high` or `medium`), `verified_on`, `notes`.

## 5. Caller contract

The caller runs these steps in this order. Each numbered step is a requirement for a conforming caller.

1. **Build the card locally** from the visitor's choices. Keep hard limits on the caller side.
2. **Show consent gate 1 before any network request.** The card names the destination origin, lists every field that will be shared and what stays local, and has explicit Approve and Decline buttons. Focus starts on the heading, not on Approve.
3. **On Decline, stop.** Make zero HTTP requests. Log the choice. Show no results.
4. **On Approve, fetch the publisher in this order:**
   - `GET {base}/agent-manifest.json`
   - `GET {base}/{networks[0].hocon}`
   - `import({base}/{relay_agent.module})` and call `createDirectoryAgent({ dataUrl: {base}/{relay_agent.data}, manifest, onEvent })`
   - `GET {base}/{relay_agent.data}` (done by the module on first message)

   Use `mode: "cors"`, `credentials: "same-origin"` and `cache: "no-store"`. `same-origin` sends no cookies to a different origin. Every read is logged with `start` and `done` or `error`.
5. **Validate before use.** Parse the manifest and network as JSON. Require `networks[0]` to have `name`, `front_man` and `hocon`. Require `relay_agent.protocol` to be `opencall-relay/1` and `module`, `data` and the network path to be on the publisher's origin. Require the network to define `front_man`.
6. **Send the three messages** in section 6. Check every reply's `protocol`, `from` and `type`.
7. **Show the result and the trace.** Show matches, reasons, conflicts and excluded calls. Show the raw public manifests and the live log.
8. **Show consent gate 2 before building any output.** Name what will be built and where it will stay. On Decline, build nothing and send nothing.
9. **Build the output locally.** The caller must not send the pack, the card after the search, or any chat text to the publisher. The only requests allowed in v1 are the GETs in step 4.
10. **On any failure, show a plain error and no fake matches.** This covers offline hosts, HTTP errors, bad JSON, missing fields, wrong origin, missing module export and protocol errors.

The consent card is an interface control, not a security control. See section 10.

## 6. Messages

Every request carries:

```json
{
  "protocol": "opencall-relay/1",
  "from": "student_portfolio_agent",
  "to": "directory_agent",
  "request_id": "search-m9x2k1-a7f3q1",
  "type": "search"
}
```

Every reply carries `protocol`, `from: "directory_agent"`, `to: "student_portfolio_agent"`, `in_reply_to` (the request id or `null`), `type`, and the payload fields below.

| Request `type` | Payload | Reply `type` | Reply payload |
| --- | --- | --- | --- |
| `hello` | none | `ready` | `agent`, `display_name`, `capabilities` (`["hello", "search", "negotiate"]`), `calls_loaded`, `checked_on`, `card_fields_read`, `disclosure` |
| `search` | `card`, optional `planning_date`, optional `limit` (1–10, default 5) | `matches` | `planning_date`, `total_calls`, `matches`, `also_eligible`, `excluded`, `card_fields_read`, `method` |
| `negotiate` | `card`, `shortlist` (1–3 call ids), optional `planning_date` | `plan` | `planning_date`, `shortlist` (each with `call_id`, `name`, `deadline_label`, `url`, `fit_score`, `status`, `pitch_outline`, `conflicts`, `checks`), `note` |

Rules:

- `planning_date` uses `YYYY-MM-DD` and defaults to the data file's `checked_on`.
- `limit` is clamped to 1–10; `matches` holds the top `limit`, `also_eligible` holds the rest, `excluded` holds calls that failed eligibility or whose deadline passed.
- `negotiate` rejects an empty shortlist, more than 3 ids, an unknown id, or an ineligible call.
- v1 has no error reply type. In v1 the publisher module runs in the caller's browser, so protocol errors reject the call and the caller shows a plain error.

## 7. The card (exactly 10 fields)

| Field | Type | Values and bounds |
| --- | --- | --- |
| `age_band` | string | e.g. `"18-19"`; first number is used for minimum-age checks; cut to 12 chars |
| `is_adult` | boolean | must be `true` for an 18+ call |
| `is_student` | boolean | must be `true` for a students-only call |
| `region` | string | e.g. `"US-NC"`; cut to 16 chars |
| `work_modes` | string array | `online`, `hybrid`, `in-person`; unknown values dropped |
| `travel` | string | `none` or `with_support`; anything else becomes `none` |
| `themes` | string array | known theme ids; deduplicated; at most 8 |
| `team_size` | integer | 1–8; default 1 |
| `weekly_hours` | integer | 1–60; default 5 |
| `stack` | string array | lowercased, trimmed, non-empty; deduplicated; at most 12 |

Unknown fields are dropped at both ends. A card carrying `name`, `email`, `school`, `github` or `api_key` must produce the same reply as a clean card, and those values must never appear in a reply, log or output. Callers must never put a model key on the card.

## 8. Reference matching rules

These rules are part of v1 so two implementations can give the same score.

1. **Hard eligibility first.** Reject with `age` when the call's `min_age` is 18 or more and `is_adult` is not `true`, or when the age band's first number is below `min_age`. Reject with `student_only` when `students_only` is `true` and `is_student` is not `true`. Reject with `region` unless `region_scope` says global (`any country`, `global` or `anyone`), or it is a US scope (starts with `us` or includes `united states`) and the card's region starts with `US`. Other scopes are rejected. Reject with `deadline_passed` when the deadline is at or before the end of the planning date in UTC.
2. **Score:**

```
fit = clamp(0, 100,
   50
 + theme fit       0–18   (2+ preferred themes: 18, 1 theme: 15, open "any" theme: 8)
 + format fit      0–8    (online/hybrid: 8, in person with travel support: 6)
 + team fit        0–6    (within team_max or no limit: 6, over the limit: 0)
 + tool fit        0–8    (no required tool or stack overlap: 8, missing required tool: 2)
 + time fit        0–10   (enough focus hours before the deadline: 6, plus 4 for 14+ days of runway)
 - 5 per conflict
)
```

3. **Conflicts** are `travel`, `team_size`, `tool_requirement`, `not_enough_time` and `too_close` (fewer than 7 days left). A conflict lowers the score; it does not hide an eligible call. A call with no conflict has status `eligible`; one with a conflict has status `needs_check`.
4. **Sort** eligible calls by score (high to low), then by deadline (early to late).
5. **Label estimates.** `effort_hours` is an app estimate and must be labeled as an estimate in data and UI. `verified_on` and `confidence` are required on every listing. The caller must tell the visitor to confirm every fact on the official page.

## 9. Logging

The caller logs each event with `kind: "http"`, `method: "GET"`, `url`, `label`, `phase` (`start`, `done` or `error`) and, on completion, `status`, `bytes` and `ms`. Message events use direction labels. Local work uses `this browser`. The log must not show the API key or any field outside the card.

## 10. Security and honest limits

- **The publisher's module runs with the caller page's privileges.** Any code a caller imports can read that page's DOM and storage. The origin check in section 5 stops a manifest from pointing at a third origin, but it does not sandbox the module. Load only publishers you trust, or place the module in a sandboxed iframe or worker first. v1 does not do that.
- **Consent is UI, not enforcement.** A hostile page can change its own code. The browser's origin rules and the code the visitor runs are the actual boundary.
- **The publisher does not receive a POST.** The publisher logs no card and no message. Its module and data are read-only public files.
- **The data is a dated snapshot.** Listings can change. The reference data was checked on December 25, 2026 and is not affiliated with any organizer.
- **v1 has no authentication, payment, rate limit, error reply type or streaming.** It is GET-only.

## 11. Conformance and versioning

A caller or publisher conforms to `opencall-relay/1` if it meets sections 4–9. The reference test suite is the Node test suite in `tests/` and the browser walkthrough in `scripts/screenshots.mjs`; run `npm run check:local` for the fast check. These tests cover the reference implementation only. There is no separate conformance harness for third-party implementations yet.

Protocol changes use a new version string. Message types, card fields and score weights must not change within `opencall-relay/1`.
