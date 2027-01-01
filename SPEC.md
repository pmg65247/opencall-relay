# Team Pact protocol — `teampact/1`

OpenCall Relay is a working implementation of `teampact/1`: two static student pages, on separate origins, compare a small work card and negotiate a team pact draft before any name or contact detail is shared.

This document is the public specification. It describes what the code does today and where the honest limits are.

## 1. Goal

Finding a teammate for a student competition often starts with a public post and a private message. That shares contact details before either side knows if the match makes sense.

`teampact/1` moves the first conversation to two pages that each publish their own agent:

1. Site A holds one student's work card and local limits.
2. Site B publishes a peer card and a deterministic peer agent.
3. The two agents compare fit, agree a counter-offer, and draft a pact.
4. Contact details stay on each page. No organizer, platform or peer owner is contacted.

The first target call is the real **Cognizant Open Agentic Web Challenge** (deadline Jan 11, 2027, 8:00 am PT).

## 2. Roles and origins

| Role | Constant | Who runs it |
| --- | --- | --- |
| Student page | `student_pact_agent` | Site A, in the visitor's browser |
| Peer page | `peer_pact_agent` | Module fetched from Site B, executed in the caller's browser after consent |

Site A is the caller. Site B is the publisher. A production cross-origin setup needs two origins; GitHub Pages project URLs share the same host (`pmg65247.github.io`), so the honest production description is **cross-path**, while local checks use `127.0.0.1:8080` and `localhost:8081` for a true cross-origin split. A custom domain or different host for Site B would give a full cross-origin production split without any code change.

## 3. Public files

### Site A (student page)

| File | Purpose |
| --- | --- |
| `agent-manifest.json` | Official Open Agentic Web manifest. Declares network `student_agent`, party role `student_pact_agent`, relay module path, optional actions. |
| `student_agent.network.json` | Resolved network built by the official builder from `student_agent.hocon`. |
| `site-actions.js` | Optional BYOK assistant tools: `read_student_state`, `lock_team_pact`. Local storage only. |
| `relay/student-agent.js` | Card builder, local constraints, HTTP fetcher, peer manifest reader, Team Pact message helpers. |

### Site B (peer page)

| File | Purpose |
| --- | --- |
| `agent-manifest.json` | Official manifest. Declares network `peer_agent`, party role `peer_pact_agent`, module and data paths. |
| `peer_agent.network.json` | Resolved network built from `peer_agent.hocon`. |
| `site-actions.js` | Optional BYOK assistant tools: `read_peer_state`, `lock_peer_note`. Local storage only. |
| `relay/peer-agent.js` | Deterministic peer agent. No imports, no DOM, no key. |
| `data/peer.json` | Sample peer card, standing rules, labels and one real target call. |

The manifest block used by the relay is:

```json
"relay_agent": {
  "protocol": "teampact/1",
  "role": "peer_pact_agent",
  "module": "./relay/peer-agent.js",
  "data": "./data/peer.json",
  "transport": "peer-module-over-http"
}
```

Site A requires `protocol === "teampact/1"` and that all declared relay paths stay on the peer page's own origin. A manifest from another origin cannot point the module or data at a third origin.

## 4. Message envelope

Every message is a JSON object:

```json
{
  "protocol": "teampact/1",
  "from": "student_pact_agent",
  "to": "peer_pact_agent",
  "request_id": "offer-…",
  "type": "offer"
}
```

The peer agent rejects a message with a wrong protocol, sender, recipient or unknown type. Replies carry `in_reply_to` set to the request's `request_id`.

| Caller sends | Peer replies | Purpose |
| --- | --- | --- |
| `hello` | `ready` | Introduce the peer, target call, allowed card fields and sample label. |
| `offer` + `planning_date` + `card` | `counter` | Sanitize the card, apply hard limits, score fit, list conflicts, return a counter-offer. |
| `commit` + `planning_date` + `card` | `pact` | Re-check and return the local draft pact document. |

Messages run inside the caller's browser after the peer module is imported over HTTP. There is no server-side POST and no API key. The UI and `SPEC.md` say this plainly.

## 5. The 10-field work card

Only these fields may leave Site A:

| Field | Type | Values and bounds |
| --- | --- | --- |
| `is_adult` | boolean | `true` or `false` |
| `is_student` | boolean | `true` or `false` |
| `region` | string | Up to 16 characters. Demo: `US-NC`. |
| `work_modes` | array | Subset of `online`, `hybrid`, `in-person` |
| `themes` | array | Subset of `ai-agents`, `web`, `voice`, `dev-tools`, `science`, `social-good`, `open-source` |
| `brings` | array | Subset of the skill list |
| `needs` | array | Subset of the skill list |
| `role` | string | `builder`, `designer`, `researcher`, `presenter`, `data`, `generalist` |
| `weekly_hours` | integer | 1 to 40 |
| `team_size` | integer | 2 to 6 |

Skill list: `javascript`, `python`, `github-pages`, `agents`, `design`, `research`, `video`, `writing`, `data`, `voice`, `web`, `presentation`.

Site A's `buildStudentCard` emits exactly these keys. Site B's `sanitizeCard` keeps exactly these keys, drops unknown keys, clamps values, removes duplicates and ignores invalid entries. Private fields are never in the card:

`name`, `school`, `email`, GitHub handle, Discord or other contact handle, API keys, private notes.

A test sends canary values in those private fields and confirms they never appear in a counter or pact reply.

## 6. Hard limits

The peer applies these before scoring. A failure returns `status: "no_pact"` with `eligible: false`, `fit_score: 0`, `counter: null`, and an `excluded_code`:

| Code | Rule |
| --- | --- |
| `adult` | `is_adult` must be true. Both people must be 18 or older. |
| `student_only` | If the peer sets `students_only`, `is_student` must be true. |
| `mode_mismatch` | The card must share at least one accepted work mode with the peer. |
| `deadline_passed` | The planning date must be before the target call deadline. |

## 7. Scoring

Scores run from 0 to 100. The default card scores **90/100** on the sample peer for a planning date before Jan 5, 2027.

| Part | Points | Rule |
| --- | --- | --- |
| Base | 30 | Always present for an eligible card. |
| Shared themes | 0–15 | 15 for two or more shared themes; 12 for one; 0 for none. |
| Two-way complement | 0–30 | Up to 15 for skills the student brings that the peer needs, plus up to 15 for skills the peer brings that the student needs. Two or more matches in one direction = 15; one match = 10; none = 0 and a `skill_gap` conflict. |
| Weekly hours | 0–12 | 12 when the student meets the peer's `min_hours`; otherwise 4 and an `hours_gap` conflict. |
| Role | 0–8 | 8 when the student's role is in the peer's `roles_wanted`; 5 for a different non-overlapping role; 2 and a `role_overlap` conflict when both cards name the same role and it is not wanted. |
| Team size | 0–5 | 5 when the requested size is within the peer's `team_max`; otherwise 0 and a `team_size` conflict. |
| Conflict penalty | −5 each | Every conflict subtracts 5 points. The result is clamped to 0–100. |

Conflict codes: `skill_gap`, `hours_gap`, `role_overlap`, `team_size`, `too_close`. `too_close` is added when fewer than 5 days remain before the deadline (planning end date to deadline, rounded up). It is a warning, not a refusal.

With the default card (team size 4) and the sample peer limit of 3:

- theme fit = 15
- complement = 30
- hours = 12
- role = 8
- team size = 0
- conflict = `team_size`, −5
- total = **90/100**, `status: "needs_check"`

The counter-offer lowers the proposed size to `min(card.team_size, peer.team_max)`. It fills roles as `you`, `peer`, then `teammate 3` (and `teammate 4` if needed) with role `TBD`. A team of 3 on the same card scores **100/100** and has no conflicts.

## 8. Counter-offer and pact

A `counter` reply carries:

```json
{
  "type": "counter",
  "planning_date": "2027-01-01",
  "peer_label": "sample_peer",
  "status": "needs_check",
  "eligible": true,
  "fit_score": 90,
  "days_left": 10,
  "reasons": ["…"],
  "conflicts": [{"code": "team_size", "message": "…"}],
  "excluded_code": null,
  "excluded_reason": null,
  "counter": {
    "proposed_team_size": 3,
    "roles": [{"who": "you", "role": "builder"}],
    "hours": {"you": 15, "peer": 10, "total": 25},
    "milestones": [{"due_date": "2027-01-05", "title": "…", "detail": "…"}],
    "note": "Counter-offer only. Both people still confirm before any contact details are shared."
  }
}
```

Draft milestones are dated from the planning date toward the deadline: 35%, 65% and 93% of the remaining runway, with at least one day between the planning date and the first date. Titles are fixed: lock the demo scope, working two-site demo, record and submit early.

A `pact` reply wraps the same facts plus a `pact_id` (`PACT-YYYYMMDD`), official call links, clauses, and the local-storage note. Site A builds the Markdown locally from the reply. The file is never uploaded.

## 9. Consent gates

Two consent cards gate every ask. The card is rendered by the reusable `widget/opencall-relay-consent.js`.

1. **Before any request.** The first card names the peer origin, explains the ask, lists all 10 shared fields, and lists the private fields that stay local. Declining makes **zero** HTTP requests. Accepting is required before `readPublishedPeer` runs.
2. **Before the pact draft.** The second card names the peer origin, explains that one `commit` message is sent and the draft is written locally, lists the draft contents, and repeats what stays private. Declining sends no commit and builds no draft.

The consent card is a visit-level gate, not a security boundary. The real boundary is the code each site ships and the browser origin rules.

## 10. Privacy and trust limits

- No cookies or credentials go to another origin. `fetchPublic` uses `mode: "cors"`, `credentials: "same-origin"`, `cache: "no-store"`.
- The peer agent does not echo the card. It returns only score, reasons, conflicts, counter-offer and the fixed pact fields.
- No chat message, private note, API key or contact handle is in the card.
- The BYOK assistant on each page is separate from the Relay Console. It can only read local page facts and lock a local draft/note after confirmation. It does not contact the other site.
- **Honest limit:** Site B is a labeled sample peer page, not a real student. Its agent applies standing rules published by the page owner. It cannot confirm for a human, book a meeting, or share contact details. A real teammate page must be swapped in and that person must confirm on their own page before contact details are shared.
- Pushpit Maggo is the only real user in this demo. No other person, quote, team or result is invented.
- No email, post, submission, payment or booking action exists.

## 11. Target call facts

| Fact | Value |
| --- | --- |
| Call | Cognizant Open Agentic Web Challenge |
| Organizer | Cognizant AI Lab |
| Deadline | Jan 11, 2027, 8:00 am PT (`2027-01-11T08:00:00-08:00`) |
| Official page | https://cognizant-agenticweb.devpost.com/ |
| Rules | https://cognizant-agenticweb.devpost.com/rules |
| Checked | December 25, 2026 |
| Confidence | High |

Submission asks, as checked on the official page: a public URL of a conforming agentic site (manifest, browser runtime, interface, optional BYOK box), a text description and screenshots, a public YouTube demo under 2 minutes with the entrant explaining the work, and optional links to tools or services shared with the community. Confirm every fact on the official page before submitting.

## 12. Conformance and tests

Both sites publish the official Open Agentic Web files: manifest, resolved network, assistant runtime, optional BYOK settings, discovery files and action bridge. The official checker can be run with:

```bash
npm run conformance
```

It needs the official repo at `reference/agentic-web` and a Chromium browser. See `docs/conformance-status.md` for the latest recorded run and its exact scope, and `README.md` for test commands.
