# OpenCall Relay

**Any static website can be a callable agent.** It publishes its agent manifest, agent code and data over HTTP. Another site's agent loads them in the visitor's browser, negotiates with it, and stops at a plain consent gate before any data leaves or any output is built. No server process, no API key, no account.

**Proof inside this repo:** two working static sites on separate origins do exactly that. The student site calls the open-call directory site, gets scored matches with reasons and conflicts, and asks the visitor twice for permission. The protocol is in [SPEC.md](SPEC.md); the two sites are its reference implementation.

Built by **Pushpit Maggo** for the **Cognizant Open Agentic Web Challenge** (deadline January 11, 2027, 8:00 am PT). MIT licensed.

> **Handoff status:** everything here was built and tested locally. It has **not** been pushed to GitHub or deployed yet, and the video has not been recorded. Default URLs below are where each site goes after the deploy steps are followed.

| What | Default URL after deploy | Source |
| --- | --- | --- |
| **Site A — student portfolio agent** | `https://pmg65247.github.io/opencall-relay/` | project root |
| **Site B — open-call directory** | `https://pmg65247.github.io/opencall-directory/` | `site-b/` |
| **Reusable consent widget demo** | `https://pmg65247.github.io/opencall-relay/widget/` | `widget/` |
| **Source code** | `https://github.com/pmg65247/opencall-relay` | this repo |

![OpenCall Relay student site, first screen](screenshots/01-student-home.png)

## One concrete example: two sites, three messages, two approvals

Site A is the student site. Site B is OpenCall Directory. They run on two real origins: `http://127.0.0.1:8080/` and `http://localhost:8081/`.

1. The visitor on Site A clicks **Start lookup**. A consent card names Site B, the 10 card fields that will leave, and the facts that stay local. **Nothing has been fetched yet.**
2. The visitor clicks **Approve this lookup**. Site A's agent reads Site B's public files over HTTP:
   `agent-manifest.json` → `directory_agent.network.json` → `relay/directory-agent.js` (a real cross-origin ES module import) → `data/calls.json` (read by the directory agent itself).
3. The two agents exchange `hello → ready`, `search → matches`, `negotiate → plan`. The directory agent reads only the 10 allowed fields. For the default card and a December 25, 2026 planning date, it checks 10 calls and returns 5 eligible ones. The top three are Open Agentic Web (97/100), Hack-Nation Global AI (97/100) and SyntaxHacks (90/100). Each comes with plain reasons, conflicts and a three-step pitch outline.
4. The visitor picks up to three calls. A **second** consent card appears before the pitch pack is built. The pack is local Markdown. **Nothing is emailed, posted, submitted or sent to any organizer.**
5. The page shows the raw public files, every HTTP read, and every message with its direction.

If the visitor declines the first card, **zero** requests are made. If the directory is offline, the page shows a plain error and no fake matches. The whole core flow uses deterministic rules and works **without an LLM key**. Each site also ships the official spec-shaped assistant with an optional bring-your-own-key chat; that chat is separate from the Relay Console and uses local page actions only.

## What is new here (honest)

**Not new:** the agent manifest, resolved network file, browser runtime, peer-loading model and bring-your-own-key chat all come from the Open Agentic Web MVP spec (`cognizant-ai-labs/agentic-web`). Discovery is that spec's job.

**New in this repo:**

- **A small application protocol, `opencall-relay/1`.** [SPEC.md](SPEC.md) defines a same-origin relay file contract (`relay_agent` block, module, data), three message pairs (`hello`, `search`, `negotiate`), a fixed 10-field card that both sides filter, and a deterministic scoring and conflict model. It sits on top of peer loading; it does not replace the official discovery layer.
- **Two real sites that use it end to end.** The caller fetches the callee's agent code from the callee's origin after consent, and the negotiation runs in the visitor's browser. There is no server process and no POST.
- **Consent as a step in the flow, not a dialog at the end.** One gate before any fetch, one before any output. The automated browser check asserts that declining the first gate produces no cross-site request.
- **A readable trace.** Every HTTP read and message is visible on the page, including raw manifests and the honest label that the module runs in this browser.
- **A reference agent with no model dependency.** The directory agent is portable ES module code with no imports and no DOM access, so the same file runs in the browser and in Node tests.

**Not claimed:** this is not a standards-body specification and has no outside adopters or partners yet. The consent card is an interface control, not a security boundary; the browser origin rules and the code the visitor ships are the boundary. Because the caller imports the publisher's module, that code runs with the caller page's privileges; load only publishers you trust. A real LLM reply was not tested here because no key was available. The directory data is a dated snapshot.

## The spec first

[SPEC.md](SPEC.md) is the primary document: publisher contract, caller contract, message formats, card schema, scoring rules, logging, security limits and versioning. A summary of the file contract:

```json
"relay_agent": {
  "protocol": "opencall-relay/1",
  "role": "directory_agent",
  "module": "./relay/directory-agent.js",
  "data": "./data/calls.json"
}
```

The reference implementation has these parts:

- `relay/student-agent.js` — caller side: the 10-field card, safe URL rules, same-origin checks, logging fetch helper, message envelopes, reply checks.
- `site-b/relay/directory-agent.js` — publisher side: allowlist filter, hard eligibility, score, conflicts, pitch plan, `hello`/`search`/`negotiate` handlers.
- `site-b/agent-manifest.json` — declares the `relay_agent` block above.
- `widget/` — the consent card and raw-file reader, packaged for other sites to reuse.

## Screenshots

| Consent before any request | Matches and reasons |
| --- | --- |
| ![Consent card before the first lookup](screenshots/02-consent-card.png) | ![Ranked matches with score, reasons and pitch outline](screenshots/03-matches.png) |
| **Raw files and live log** | **Second consent before the pack** |
| ![Raw manifests and live cross-site log](screenshots/06-manifests-and-log.png) | ![Pitch pack consent card](screenshots/04-pitch-consent.png) |
| **Tight deadline conflicts** | **Directory offline (error handling)** |
| ![Jan 5 planning date shows conflicts](screenshots/08-tight-deadline-conflicts.png) | ![Clear error when the directory is offline](screenshots/09-error-handling.png) |
| **Site B — OpenCall Directory** | **Optional spec-shaped assistant** |
| ![Directory home page](screenshots/10-directory-home.png) | ![Assistant with bring-your-own-key box](screenshots/07-assistant-chat.png) |

More: [pitch pack](screenshots/05-pitch-pack.png), [directory calls](screenshots/11-directory-calls.png), [agent endpoint section](screenshots/12-directory-agent-endpoint.png), [mobile student](screenshots/14-mobile-student.png), [mobile consent](screenshots/15-mobile-consent.png), [mobile directory](screenshots/16-mobile-directory.png), [widget demo](screenshots/17-widget-demo.png).

## Architecture

![OpenCall Relay architecture: two origins and a consent gate](docs/architecture.svg)

1. **HTTP GET, only after consent.** Site A fetches with `mode: "cors"`, `credentials: "same-origin"` and `cache: "no-store"`. `same-origin` sends no cookies to a different origin; it only lets the page's own origin keep its session, such as a preview gateway when Site B is mounted under `/directory/` on one preview port: the manifest, the resolved network file, the agent module and the calls data.
2. **Messages.** `hello`, `search` and `negotiate` use protocol `opencall-relay/1`, from `student_portfolio_agent` to `directory_agent`. Replies are `ready`, `matches` and `plan`.
3. **Where the agent runs.** Static hosting has no Site B server process to receive a POST. The spec's peer-loading model is used: Site A loads Site B's published agent module over HTTP, and the messages run in the caller's browser against that fetched module. The directory agent has no DOM access and no imports, so the same file runs in Node tests. Site B never receives the card, the chat or the pack.
4. **Two consent cards and a stop.** Card 1 gates the lookup. Card 2 gates building the pitch pack. The pack is built locally and stays local.

The live log uses honest labels: `A → B` for messages from the student agent, `B → A` for replies from the loaded directory agent, and `this browser` for local pack work.

### Why the two origins are real

| Where | Site A | Site B | Different origin? |
| --- | --- | --- | --- |
| Local (`npm run serve`) | `http://127.0.0.1:8080/` | `http://localhost:8081/` | **Yes.** Different host names, so the browser enforces CORS. |
| GitHub Pages, default repos | `https://pmg65247.github.io/opencall-relay/` | `https://pmg65247.github.io/opencall-directory/` | **No.** Both project URLs share the origin `https://pmg65247.github.io`. |
| GitHub Pages + another host or custom domain for Site B | `https://pmg65247.github.io/opencall-relay/` | e.g. `https://opencall-directory.pages.dev/` | **Yes.** |

Two GitHub Pages project sites under the same account share one origin. The browser still fetches the files and the flow works at the two default Pages URLs, but that production setup is not a cross-origin test. For a true second origin in production, put the `site-b/` contents on a different host (Cloudflare Pages, Netlify, a Vercel static project, or a GitHub Pages site with a custom domain), then set it in `config.js` or pass `?directory=https://…` to Site A. The demo script uses the local loopback origins because they are a real two-origin split with zero setup.

Site B's CORS headers come from its static host. Both GitHub Pages and the common static hosts send `Access-Control-Allow-Origin: *`. Check it with `curl` after deploy; the local server in this repo sends it for every GET and OPTIONS response.

## Privacy and consent by design

- The card has **exactly 10 fields**: `age_band`, `is_adult`, `is_student`, `region`, `work_modes`, `travel`, `themes`, `team_size`, `weekly_hours`, `stack`.
- `sanitizeCard` drops every other field and clamps values. A card with `name`, `email`, `school`, `github` or `api_key` produces the same reply as a clean card, and those values never appear in any reply. Tests check this at three layers.
- The student persona uses only the public GitHub handle `pmg65247` already in the project. No email, exact address, phone number or API key is collected. School and first-year status are the minimal demo details requested for the persona.
- No key is stored in the repo. The deterministic Relay Console never asks for one. If you paste a key into the optional spec assistant, the official runtime keeps it in that browser's local storage and sends it only to the model router you chose; it never goes into a card, log, manifest or message.
- The reusable consent card is in `widget/`. It never sends anything; the caller must wait for `"allow"` before acting.

## Fit score, conflicts and effort estimates

Scores are a guide, not an eligibility decision.

```
fit = clamp(0, 100,
   50
 + theme fit       0–18   (2+ preferred themes: 18, 1 theme: 15, open "any" theme: 8)
 + format fit      0–8    (online/hybrid: 8, in person with funded travel: 6)
 + team fit        0–6    (within the call's limit, or no limit stated: 6)
 + tool fit        0–8    (no required tool or stack overlap: 8, missing required tool: 2)
 + time fit        0–10   (enough focus hours before the deadline: 6, plus 4 for 14+ days of runway)
 - 5 per conflict
)
```

- **Hard eligibility comes first.** Age, student-only status and region scope can exclude a call. Deadlines already passed are excluded with `deadline_passed`.
- **Conflicts** are `travel`, `team_size`, `tool_requirement`, `not_enough_time`, and `too_close` (fewer than 7 days left). A conflict lowers the score but does not hide an eligible call.
- **Planning date.** Days left are counted from the planning date, which defaults to the snapshot date and is shown in the log and result header. It is not the student's birthday or any private date. `?plan=2027-01-05` shows the tight-deadline conflicts; after Feb 1, 2027 the page falls back to Dec 25, 2026 so the demo stays usable.
- **Effort hours are app estimates**, labeled as estimates in `data/calls.json` and on both pages. They are not organizer figures.

## The ten real open calls

Snapshot: **December 25, 2026**. Full facts, prizes, eligibility, tools, submission asks, official links and confidence notes are in [docs/verified-calls.md](docs/verified-calls.md). The machine-readable source is [site-b/data/calls.json](site-b/data/calls.json).

| Call | Deadline | Confidence |
| --- | --- | --- |
| [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) | Jan 11, 2027, 8:00 am PT | high |
| [AWS Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae) | Jan 15, 2027, 11:59 pm PT | high |
| [Twilio Voice AI Hackathon](https://twilio.devpost.com/) | Jan 25, 2027, 5:00 pm PT | high |
| [Cloud9 x JetBrains: Sky's the Limit](https://cloud9.devpost.com/) | Jan 12, 2027, 11:00 am PT | high |
| [PICO Space Program: Build with AI](https://picospaceprogram.com/) | Feb 1, 2027, 12:00 pm PT | medium |
| [Hack-Nation Global AI Hackathon 8](https://hack-nation.ai/start) | Feb 28, 2027, 9:00 am ET | high |
| [Future AGI Hacks](https://spaces.geekroom.co.in/hackathons/future-agi-hacks) | Jan 7, 2027, 11:59 pm IST | high |
| [Callin.io Hackathon (January 2027)](https://callin.io/hackathon) | Jan 10, 2027, 6:00 pm CET | high |
| [SyntaxHacks 2026](https://www.syntaxhacks.org/) | Jan 17, 2027, 5:00 pm ET (10:00 pm UTC) | high |
| [Mindcase: Break the Feed](https://mindcase.co/break-the-feed) | Jan 17, 2027, 11:59 pm PT | high |

Facts worth calling out:

- **Mindcase** officially runs to **Jan 17, 2027, 11:59 pm PT**, not Dec 30. The listing uses the official date.
- **Future AGI Hacks** projects close Jan 7, 2027, 11:59 pm IST; registration closes earlier, Dec 31, 2026. The app shows the project deadline and a registration reminder.
- **Cognizant** shows the itemized Devpost amounts: $5,000 / $3,000 / $2,000 cash and $1,500 / $750 / $500 in Otari credits. The notes mention that Cognizant's announcement says “$13,000 prize fund” while Devpost lists $10,000 in cash.
- **SyntaxHacks** lists a $10,520 mixed package of credits, licenses, domains and other perks, not a cash pool. The page and data say so.
- **PICO** has some rules-page details and team limits unverified; its confidence is `medium` and the listing says what was not verified.

Always confirm on the official page before spending time or money. This directory is a planning aid and is not affiliated with any listed organizer.

## Official Open Agentic Web conformance

Both sites follow the official spec from [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) (checked at commit `2775370`):

- Public `agent-manifest.json` at the site root, with network name, front agent, resolved network file, router and peer policy.
- Resolved `*.network.json` files built with the official `build_network.mjs` from `student_agent.hocon` and `site-b/directory_agent.hocon`.
- The official `runtime/` copied unchanged into the root and `site-b/`, with the official BYOK model settings, chat layout and optional chat box.
- Official site actions: `read_student_state` + irreversible `lock_application_pack` on Site A; `read_directory_state` + irreversible `lock_shortlist_reminder` on Site B. Each irreversible action opens a confirmation dialog first.
- MIT `LICENSE`, plain-English pages, mobile layouts, and a public `links.json` / `.well-known` metadata.

### Local conformance results

Ran on December 25, 2026 against the local two-origin server with the official checker, using its full browser page check (no real Otari key set). Summary: [docs/conformance-results.md](docs/conformance-results.md). Full output: [Site A](docs/conformance-a.txt), [Site B](docs/conformance-b.txt).

| Site | Result | PASS | WARN | INFO | FAIL |
| --- | --- | --- | --- | --- | --- |
| Site A (student) | PASS | 26 | 1 | 1 | 0 |
| Site B (directory) | PASS | 26 | 1 | 1 | 0 |

- The **WARN** is `S2 site.https`: the local sites use `http://` on loopback, which the checker accepts for local testing. The published sites must be HTTPS; GitHub Pages provides HTTPS.
- The **INFO** is `P2 page.model`: the checker skipped the live model request because no Otari key was set. The checker's scripted model did drive both pages, called the grounded read actions, and confirmed the irreversible action asks first. That means the **plumbing is verified, but a real model reply was not tested here**.

## Tests and local checks

Requirements: Node 22 or newer. Playwright is a dev dependency only; the sites themselves have no build step and no runtime dependencies.

```bash
npm install                 # installs Playwright for screenshots and browser checks
npm run check:data          # validate the 10 calls, dates and required fields
npm test                    # Node test suite
npm run check:local         # data check + all Node tests
npm run serve               # Site A on http://127.0.0.1:8080, Site B on http://localhost:8081
npm run conformance         # official checker on both sites (needs reference/agentic-web)
npm run screenshots         # refresh screenshots and run the browser checks (server must be running)
npm run build:networks      # rebuild resolved networks from HOCON with the official builder
```

`npm run conformance` needs the official repo once:

```bash
git clone https://github.com/cognizant-ai-labs/agentic-web reference/agentic-web
```

`scripts/build-networks.mjs` also uses that clone. On a machine where Chrome is not found, pass `--chrome <path>` through `CONFORMANCE_CHROME` or set `CHROME_PATH` for screenshots.

### What was run

| Check | Result |
| --- | --- |
| `npm run check:local` | **PASS** — data check + 33 Node tests, 0 failures (re-run December 31, 2026) |
| Official conformance, both sites | **PASS** — 26 PASS, 1 WARN (`S2` local HTTP), 1 INFO (`P2` real model skipped, no key), 0 FAIL each (December 25, 2026) |
| `npm run screenshots` (Playwright) | **PASS** — 22/22 checks, 0 console errors; see [screenshots/walkthrough.json](screenshots/walkthrough.json) (re-run December 31, 2026) |
| Widget demo page | Approve and decline both resolve, the raw manifest renders, no console errors |

The Node tests cover:

- `tests/directory-agent.test.mjs` — allowlist and private-field non-echo, hard eligibility, score formula, conflict codes, passed deadlines, shortlist limits, protocol errors, data fetch errors.
- `tests/student-agent.test.mjs` — card builder, local constraints, URL rules, default directory URL order, message envelope and reply validation, fetch logging and CORS options, manifest/network validation, mixed-origin rejection, module loading and error cases.
- `tests/site.test.mjs` — exact deadlines and required listing fields for all ten calls, manifests/network/action files exist and are same-origin, unique HTML ids, no obvious key patterns in public files, and a live two-port server test for CORS, OPTIONS, traversal blocking and reading Site B through `readPublishedDirectory`.

## Run locally (clean start)

```bash
npm install
npm run serve
```

Open **Site A**: `http://127.0.0.1:8080/?plan=2026-12-25`  
Open **Site B**: `http://localhost:8081/`

The two host names make the sites separate origins on loopback. Click **Start lookup**, read the consent card, click **Approve this lookup**, then **Review shortlist & pitch pack** and approve the second card. The raw manifests and live log are below the results. Reload with `?plan=2027-01-05` to show the tight-deadline conflicts. To test error handling, replace the directory URL with `http://localhost:59999/`, start a lookup and approve; the page shows a clear error card and no matches.

To use a deployed Site B locally, open Site A with `?directory=https://your-directory.example/`. The URL must be HTTPS unless it is loopback.

## Deploy to GitHub Pages (two URLs)

These are the exact steps for Pushpit. Run them from the project folder. They create the local commits and push to public repos under `pmg65247`; make sure you are signed in to GitHub and have `git` configured.

### 1. Push the main repo (Site A + `site-b/` source + widget + docs)

Create an empty public repo `pmg65247/opencall-relay` on GitHub.

**If you are starting from the delivered local repo:** the commit already exists on branch `freebuff/862b748702caa31d3639ec29`, and there is no remote. Run these three lines, then skip the full block below:

```bash
git branch -M main
git remote add origin https://github.com/pmg65247/opencall-relay.git
git push -u origin main
```

**If you exported the files into a fresh folder**, run:

```bash
git init -b main
git add .
git commit -m "OpenCall Relay: static-site agents with a consent gate"
git remote add origin https://github.com/pmg65247/opencall-relay.git
git push -u origin main
```

Or, with the GitHub CLI: `gh repo create pmg65247/opencall-relay --public --source=. --remote=origin --push`.

Then open **Repo → Settings → Pages**:

- **Source:** Deploy from a branch
- **Branch:** `main`, folder `/ (root)`
- **Save**

Wait 1–3 minutes. Site A should load at `https://pmg65247.github.io/opencall-relay/`. The widget demo is at `https://pmg65247.github.io/opencall-relay/widget/`. The `.nojekyll` files at the repo root and in `site-b/` keep GitHub Pages from running Jekyll.

### 2. Publish Site B at its own project URL

Create an empty public repo `pmg65247/opencall-directory`, then copy the contents of `site-b/` to a clean folder and push it as that repo's root:

```bash
mkdir -p /tmp/opencall-directory
cp -R site-b/. /tmp/opencall-directory/
cd /tmp/opencall-directory
git init -b main
git add .
git commit -m "Publish OpenCall Directory (Site B)"
git remote add origin https://github.com/pmg65247/opencall-directory.git
git push -u origin main
```

In that repo, open **Settings → Pages** and choose **Deploy from a branch**, branch `main`, folder `/ (root)`, **Save**. Site B should load at `https://pmg65247.github.io/opencall-directory/`.

If you edit `site-b/` later, repeat the copy, commit and push in this mirror repo so the deployed Site B stays in sync with the source.

### 3. Make the production pair truly cross-origin (recommended)

The two GitHub Pages URLs share the origin `https://pmg65247.github.io`, so use one of these for a real second origin:

- **Different host:** deploy the same `site-b/` contents to Cloudflare Pages, Netlify or another static host. For example, a Cloudflare Pages project might give `https://opencall-directory.pages.dev/`. Drag the folder or connect the mirror repo; there is no build command and the output directory is `/`.
- **Custom domain on the Site B repo:** add a custom domain in that repo's Pages settings.

Then tell Site A where Site B is. Edit `config.js` in the main repo:

```js
directoryUrl: "https://opencall-directory.pages.dev/",
```

or open Site A with `?directory=https://opencall-directory.pages.dev/`. Commit and push the `config.js` change. The default in `config.js` is already `https://pmg65247.github.io/opencall-directory/`.

### 4. Verify the deployed sites

```bash
curl -sI https://pmg65247.github.io/opencall-directory/agent-manifest.json | grep -iE 'HTTP/|access-control-allow-origin|cross-origin-resource-policy'
curl -s https://pmg65247.github.io/opencall-directory/data/calls.json | head -c 200
```

- Both pages must load over HTTPS with no mixed-content warnings.
- `agent-manifest.json` must return `200` and `access-control-allow-origin: *` (GitHub Pages does).
- On Site A, click **Start lookup**; the default directory URL should be the deployed Site B. The log should show HTTP 200 for all six reads and `hello`/`ready`/`search`/`matches`.
- If the two production URLs share an origin, verify the true split by opening Site A with `?directory=` set to your alternate-host Site B. The local loopback demo also shows the split.
- If you use `?directory=` in a video or screenshot, show the address bar so the two origins are visible.

## Reusable widget

The consent card and raw-file reader are packaged separately in [`widget/`](widget/README.md):

- [widget/opencall-relay-consent.js](widget/opencall-relay-consent.js) — ES module, no dependencies, no build step.
- [widget/opencall-relay-consent.css](widget/opencall-relay-consent.css) — scoped styles and mobile layout.
- [widget/README.md](widget/README.md) — copy-paste usage, options and safety notes.
- [widget/index.html](widget/index.html) — standalone demo page; after deploy: `https://pmg65247.github.io/opencall-relay/widget/`.
- [widget/package.json](widget/package.json) — metadata for publishing or copying.

Site A imports the same two files. Other teams can copy the files into any static site and wait for `mountConsentCard(...)` to resolve to `"allow"` before they fetch or send anything.

## Demo video

The ready-to-record script is [demo/script.md](demo/script.md). It is designed for **84 seconds**, under both the 2-minute Devpost limit and the 90-second project brief. It shows the directory, the student card, consent card 1, the live cross-origin reads and log, matches and conflicts, consent card 2, the pitch pack, offline-directory error handling, and the optional BYOK assistant.

Pushpit must record it in his own voice, upload it to YouTube as **Public**, and put the link in [SUBMISSION.md](SUBMISSION.md) and on Devpost.

## Repository map

```
SPEC.md                                      The opencall-relay/1 protocol (read this first)
index.html, app.js, styles.css, config.js   Site A page, Relay Console and student-side UI
relay/student-agent.js                       Caller side: card, fetch, protocol helpers
relay/directory-ids.js                       Call id enum used by Site A actions
site-actions.js, site.js, student_agent.hocon  Site A official actions, assistant mount, network source
agent-manifest.json, links.json, *.network.json, bridge/, .well-known/   Site A public spec files
widget/                                      Reusable consent card + raw-file reader package
site-b/                                      Site B static site (deployable as its own repo/root)
  index.html, app.js, styles.css, config.js  Site B page and directory UI
  data/calls.json, data/call-ids.js          Verified listings and id enum
  relay/directory-agent.js                   Portable deterministic directory agent (publisher side)
  site-actions.js, site.js, directory_agent.hocon  Site B official actions, assistant mount, network source
  agent-manifest.json, links.json, *.network.json, bridge/, .well-known/   Site B public spec files
runtime/, assistant.css                      Official runtime copied unchanged (also under site-b/)
scripts/serve.mjs                            Two-origin local static server with CORS
scripts/build-networks.mjs                   Rebuild networks with the official builder
scripts/verify-data.mjs, check.mjs           Data check and combined local check
scripts/conformance-local.mjs                Official checker runner for both sites
scripts/screenshots.mjs, browser.mjs         Playwright screenshots + 22 browser checks
tests/                                       Node test suite
docs/                                        Architecture SVG, verified calls, conformance outputs
demo/script.md                               Under-90-second demo script
screenshots/                                 Captured screenshots and walkthrough report
SUBMISSION.md                                Devpost fields, video link placeholder and final checklist
```

`reference/agentic-web` is a gitignored clone of the official repo used only for network builds and conformance. `node_modules` is gitignored and rebuilt by `npm install`.

## Limitations and honest scope

- **Not deployed yet.** No production URLs, YouTube video or Devpost entry exist at handoff. The instructions above are what remains.
- **Data is a snapshot.** Facts were checked on December 25, 2026 from official pages. Organizers can change rules. Some secondary details are marked unverified in the data and [docs/verified-calls.md](docs/verified-calls.md); confidence is per call.
- **No production cross-origin test has run yet.** The two-origin split is verified on loopback (`127.0.0.1:8080` vs `localhost:8081`). The default GitHub Pages pair shares one origin; use an alternate host or custom domain for true separation.
- **The core matching is rules, not an LLM.** That is deliberate: the flow is deterministic, testable and free. The official assistant is optional and needs the visitor's own key; its real-model path was not exercised here because no key was available.
- **The agent runs in the caller's browser.** There is no Site B server, database or POST endpoint. The directory's module and data are fetched over HTTP from Site B's origin. The page, log and README say this plainly.
- **Loading a publisher module trusts that publisher.** Imported code runs with the caller page's privileges. v1 checks that the module is on the publisher's origin but does not sandbox it. Only load publishers you trust; a sandboxed worker is future work.
- **The consent card is UI, not enforcement.** A hostile page can change its own code. The browser origin rules are the real boundary.
- **Nothing is sent or submitted.** The pitch pack is local Markdown. The directory never receives the pack or the chat. The lock actions save only to browser local storage; they are not applications.
- **Not affiliated with any organizer.** The directory is a planning aid and the student persona is a demo for Pushpit.

## License

MIT © 2026 Pushpit Maggo. See [LICENSE](LICENSE). The official runtime files copied into `runtime/` and `site-b/runtime/` come from the `cognizant-ai-labs/agentic-web` repository under its own license; see that repository for details.
