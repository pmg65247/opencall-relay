# OpenCall Relay — Team Pact

**Two student pages. One team pact.**

A student site (Site A) asks one labeled sample peer site (Site B) for a teammate. The two deterministic agents compare a 10-field work card, settle team size, roles and hours, and draft a pact before any name or contact detail is shared. Built for the **Cognizant Open Agentic Web Challenge** (deadline Jan 11, 2027, 8:00 am PT).

- **Site A — student page:** https://pmg65247.github.io/opencall-relay/
- **Site B — sample peer page:** https://pmg65247.github.io/opencall-directory/ (the repo name is from the earlier build; the page is now OpenCall Peer)
- **Source:** https://github.com/pmg65247/opencall-relay
- **Protocol:** [`teampact/1`](SPEC.md)
- **License:** MIT

The Relay Console needs no API key and no account.

## Why this exists

For a student team call, the useful question is not "which contest is open?" It is "who should I build with, and can we agree on a team before we swap contacts?" Most tools start with a public post or a form that shares contact details too early. OpenCall Relay moves the first conversation to two pages that each publish their own rules and agent. The student sees what will be shared, approves it, sees the counter-offer, approves again, and gets a local draft.

The target call is real: the **Open Agentic Web Challenge**. The peer page is a clearly labeled **sample**, not a real student. Pushpit Maggo is the only real user in this demo. No other person, quote, team or result is invented. See [Honest limits](#honest-limits).

## What happens in the demo

1. **Build the work card.** Ten fields: `is_adult`, `is_student`, `region`, `work_modes`, `themes`, `brings`, `needs`, `role`, `weekly_hours`, `team_size`. Names, school, email, GitHub/Discord handles, private notes and API keys cannot enter the card.
2. **Consent card 1.** It names the peer origin and lists all 10 shared fields and every private field that stays local. Decline sends nothing.
3. **Read the peer page over HTTP.** Site A fetches the peer's `agent-manifest.json`, `peer_agent.network.json`, the peer agent module, and `data/peer.json` with CORS. The peer agent code comes from Site B; it is not copied into Site A.
4. **Offer, then counter.** Site A sends `hello → ready`, then `offer → counter`. With the default card, team size 4 meets the peer limit of 3. The peer returns **90/100**, marks `team_size` as one open item, and proposes a team of 3. A team of 3 scores 100/100.
5. **Consent card 2.** It explains the draft, the one `commit` message, and what stays local. Decline builds no draft.
6. **Local pact.** On approval, Site A sends `commit → pact` and builds Markdown in the browser. Copy or download it. Nothing is emailed, posted, or submitted to any organizer.

![Student home](screenshots/01-student-home.png)

![Consent card before any request](screenshots/02-consent-card.png)

![Counter-offer with one team-size conflict](screenshots/03-counter-offer.png)

![Local pact draft built after the second consent](screenshots/05-team-pact.png)

More: [second consent](screenshots/04-pact-consent.png), [raw files and live log](screenshots/06-manifests-and-log.png), [sample peer page](screenshots/07-peer-page.png), [sample peer card](screenshots/08-peer-card.png). Captured from the local preview browser.

## Protocol in one table

| Message | Reply | Key fields |
| --- | --- | --- |
| `hello` | `ready` | Peer label, sample note, target call, `card_fields_read`, disclosure |
| `offer` | `counter` | `planning_date`, `card` → `fit_score`, `reasons`, `conflicts`, `counter` |
| `commit` | `pact` | `planning_date`, `card` → `pact` with call links, roles, hours, milestones, clauses |

Scoring: base 30, shared themes 0–15, two-way complement 0–30, hours 0–12, role 0–8, team size 0–5, minus 5 per conflict. Hard limits: adult, student-only (if the peer sets it), shared work mode, deadline not passed. Conflict codes: `skill_gap`, `hours_gap`, `role_overlap`, `team_size`, `too_close`. See [`SPEC.md`](SPEC.md) for every rule and payload.

## Run locally

Needs Node 22 or later.

```bash
npm ci
npm run serve
```

- Site A: http://127.0.0.1:8080/
- Site B: http://localhost:8081/

Those host names make two real origins. Use `?plan=2027-01-01` on Site A to pin the planning date (the demo default is today, or Dec 25, 2026 after Feb 1, 2027). To test the open-items path, choose `Jan 7 test` or change the date to Jan 7, 2027.

Single-port preview for the chat panel:

```bash
npm run preview
# Site A at http://localhost:3002/
# Site B at http://localhost:3002/peer/
```

In that preview only, both pages share the preview host. The real split is `npm run serve`.

## Checks

```bash
npm run check:local     # data check + 30 Node tests
npm run build:networks  # rebuild official network JSON after editing a .hocon or manifest
npm run conformance     # official checker; needs reference/agentic-web and a browser
```

The local data check validates the sample peer card, the one target call, its exact deadline, and the sample-data label. The Node tests cover card allowlisting, private-field canaries, hard limits, scoring, conflict codes, counter-offers, the pact document, manifest and origin checks, HTTP errors, the two-origin server and CORS, HTML structure, and a secret scan. Browser flow verified in preview: consent 1 → peer files → counter → consent 2 → local pact, with zero requests before consent 1 and zero console errors from the app. The optional BYOK assistant could not boot in the signed preview host because the official runtime fetches its manifest with `credentials: "omit"`; that is a preview-host auth limit, not a Relay Console path.

Official checker status: **all Stage 1 published-file checks pass on both sites**; the page check could not start its browser in this build VM because Chromium system libraries are missing. See [`docs/conformance-status.md`](docs/conformance-status.md) for the exact output and how to rerun it.

## Project map

| Path | What it is |
| --- | --- |
| `index.html`, `app.js`, `styles.css` | Site A page and Relay Console |
| `relay/student-agent.js` | Card builder, local constraints, HTTP fetcher, peer reader, message helpers |
| `site-b/index.html`, `site-b/app.js` | Site B sample peer page |
| `site-b/relay/peer-agent.js` | Deterministic peer agent (`teampact/1`) |
| `site-b/data/peer.json` | Sample peer card, rules, labels, one real target call |
| `agent-manifest.json`, `student_agent.hocon`, `*.network.json` | Official spec files for Site A |
| `site-b/agent-manifest.json`, `site-b/peer_agent.hocon`, `*.network.json` | Official spec files for Site B |
| `site-actions.js`, `site-b/site-actions.js`, `site.js`, `site-b/site.js` | Optional BYOK assistants and local-only actions |
| `widget/` | Reusable consent card and raw-file reader, with demo and README |
| `tests/` | 30 Node tests |
| `docs/contest-facts.md` | Real call facts and source links |
| `docs/conformance-status.md` | Latest official conformance status and scope |
| `SUBMISSION.md` | Devpost write-up draft |
| `demo/script.md` | 86-second video script |

## Honest limits

- **The peer is sample data.** Site B says "not a real student" in the hero, card, data file, peer reply and pact. Its agent applies standing rules and cannot confirm for a human. A real teammate must publish their own page and confirm on it before contact details are shared.
- **Messages run in the caller's browser.** Site B is static, so the peer module is fetched over HTTP and called in the same tab. There is no server-side agent and no POST. The log shows this as HTTP reads and in-tab messages.
- **Production shares a host on GitHub Pages.** The two Pages project URLs share `pmg65247.github.io`, so production is cross-path, not a true cross-origin split. Local checks and the two-origin server use different host names; a custom domain or other host for Site B would complete the production split with no code change.
- **No human contacted.** The pact is a draft. No meeting, booking, payment, email, post or submission exists. The sample peer owner is never contacted.
- **The optional assistant needs a key.** The Relay Console does not. The assistant uses the official runtime and the visitor's own Otari/OpenRouter key. Its actions only read page facts and lock a local draft/note after confirmation.

## More

- [`SPEC.md`](SPEC.md) — protocol, scoring, privacy, limits
- [`SUBMISSION.md`](SUBMISSION.md) — Devpost draft
- [`demo/script.md`](demo/script.md) — video script
- [`docs/contest-facts.md`](docs/contest-facts.md) — checked call facts
- [`widget/README.md`](widget/README.md) — reusable consent widget

MIT licensed. Copyright 2026 Pushpit Maggo.
