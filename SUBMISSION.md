# Devpost submission — OpenCall Relay

**Challenge:** Cognizant Open Agentic Web Challenge  
**Entrant:** Pushpit Maggo (solo, 18+, UNC first-year student, North Carolina)  
**Deadline:** January 11, 2027, 8:00 am PT  
**License:** MIT

> **Before you submit:** both repos are public and both sites are live on GitHub Pages (verified January 1, 2027). The demo video is **not recorded yet**, and the alternate-host URL is optional. Record the video from [demo/script.md](demo/script.md), paste the public YouTube link below, then submit. Open every link in a signed-out browser before you submit.

## Devpost fields

### Project name

**OpenCall Relay**

### Elevator pitch (short tagline)

I am a UNC first-year student, and my site's agent asks a directory site's agent which real open calls fit me. It shares only ten chosen fields and stops at a plain consent gate before any data leaves or any output is built. Any static website can be that callable agent: it publishes its agent code and data over HTTP. No server, no API key, no account.

### Links

| Field | Value |
| --- | --- |
| Open spec (`SPEC.md`) | `https://github.com/pmg65247/opencall-relay/blob/main/SPEC.md` |
| Public student site (Site A) | `https://pmg65247.github.io/opencall-relay/` |
| Public directory site (Site B) | `https://pmg65247.github.io/opencall-directory/` |
| True second-origin Site B (recommended) | `[optional: your alternate-host URL, e.g. https://opencall-directory.pages.dev/]` |
| Source repository | `https://github.com/pmg65247/opencall-relay` |
| Site B mirror repository | `https://github.com/pmg65247/opencall-directory` |
| Reusable widget demo | `https://pmg65247.github.io/opencall-relay/widget/` |
| Demo video (YouTube, public) | `[paste the PUBLIC YouTube link here]` |
| Video length | `[e.g. 1:26 — must be under 2:00]` |

**Two-origin note for judges:** two GitHub Pages project URLs under `pmg65247.github.io` share one origin. The browser flow still fetches the files over HTTP and works at those URLs, but the true two-origin split is shown by running `npm run serve` locally (`http://127.0.0.1:8080/` → `http://localhost:8081/`) or by opening Site A with `?directory=` pointing at an alternate-host Site B. The video uses the local loopback origins because they are two real origins with zero setup.

### Built with

HTML5, CSS, vanilla JavaScript (ES modules), Node.js, Node test runner, Playwright (dev-only), the Open Agentic Web MVP spec, a bring-your-own-key chat (Otari / OpenRouter providers supplied by the official runtime), GitHub Pages, MIT license.

### Inspiration

I am Pushpit, a first-year student at UNC, and I want to enter the Cognizant Open Agentic Web Challenge. It closes January 11, 2027 at 8:00 am PT, and it is one of ten real open calls in this directory. Each call has its own deadline, team limit, travel rule and tool ask. I did not want to repeat my details site after site before I knew whether a call fit.

I also did not want to build another chat box that only answers one visitor. The obvious way to use an open agentic website is to add an assistant to one site. I flipped it: my student site's agent calls a directory site's agent, and the directory publishes its agent as static files that any other site can load. That made the question concrete: can two independent static sites hold a real agent-to-agent negotiation in the browser, with my consent first?

### What it does

**OpenCall Relay starts with one real user and one real call: me and the Cognizant Open Agentic Web Challenge.** On my student site I open the Relay Console. I am an 18+ UNC first-year; the card carries only the facts a match needs: age band, student status, US/NC, work modes, themes, team size, focus hours and stack. I click **Start lookup**. A consent card names the directory origin and the ten fields that will leave. I approve. The directory agent checks the ten calls and returns five eligible ones; the top three are the Cognizant Open Agentic Web Challenge (97), Hack-Nation Global AI (97) and SyntaxHacks (90). I pick up to three; a second card comes before the pitch pack, and the pack stays local. Nothing is emailed, posted, submitted or sent to an organizer.

Under the hood, **OpenCall Relay** is an open protocol (`opencall-relay/1`, in [SPEC.md](https://github.com/pmg65247/opencall-relay/blob/main/SPEC.md)) plus two static sites that implement it on separate origins:

- **Site A — student portfolio agent (caller).** It holds a demo student card: 18+, UNC first-year, US/NC, online or travel with support, AI agents / voice / developer tools / science, a small team, 15 focus hours per week, JavaScript / Python / GitHub Pages. Hard limits stay on the student side. The card that can leave has exactly 10 fields and never includes name, school, email, GitHub handle or keys.
- **Site B — OpenCall Directory (publisher).** A public directory of ten real open calls, each with deadline, prize, eligibility, format, travel support, themes, required tools, submission asks, official links and a confidence note. It publishes its agent manifest, resolved network file, agent module and `data/calls.json` over HTTP.

The flow, end to end:

1. Site A's agent fetches Site B's public `agent-manifest.json`, network file, agent module and calls data over HTTP with CORS and no key, **only after the visitor approves a plain consent card**. Decline makes zero requests.
2. The student card and a planning date go into `hello`, `search` and `negotiate` messages. The directory agent reads only the 10 allowed fields, checks hard eligibility, excludes passed deadlines, scores fit, explains reasons, flags conflicts (`travel`, `team_size`, `tool_requirement`, `not_enough_time`, `too_close`) and returns a three-step pitch outline per call. For the default card on December 25, 2026 it checks 10 calls and returns 5 eligible ones; the top three are Open Agentic Web (97), Hack-Nation Global AI (97) and SyntaxHacks (90).
3. The student picks up to three calls. A **second consent card** appears before the pitch pack is built. The pack is local Markdown. **Nothing is emailed, posted, submitted or sent to any organizer.**
4. A live log shows every HTTP read and each message with its direction; the raw public manifests are visible on screen.
5. When the directory URL is offline or wrong, the page shows a clear error card and no fake matches.
6. Both sites also ship the official spec-shaped assistant with an optional bring-your-own-key model box. The Relay Console itself is deterministic and works without any key.

### What is new here (honest)

The agent manifest, resolved network file, browser runtime, peer-loading model and bring-your-own-key chat come from the Open Agentic Web MVP spec (`cognizant-ai-labs/agentic-web`). Discovery is that spec's job.

What I added on top:

- **The flip: a site that is called, not a chat box that answers.** The official spec already supports linked peer sites. This entry makes that link the product. The directory publishes its agent as static files; the student site's agent loads and calls it. The main flow has no chat and no model key. The directory site receives no card and no message; its module runs in the caller's browser.
- **A small application protocol.** `opencall-relay/1` defines a same-origin relay file contract (`relay_agent` block, module, data), three message pairs (`hello`, `search`, `negotiate`), a fixed 10-field card that both sides filter, deterministic scoring and conflict rules, and logging.
- **Two real static sites that run it end to end.** The caller fetches the callee's agent code from the callee's origin after consent, then runs the negotiation in the browser. No server process, no POST.
- **Two consent gates in the flow.** One before any fetch, one before any output. Automated browser checks assert that declining the first gate produces no cross-site request.
- **A readable trace.** Every HTTP read and message is visible, along with the raw files and the honest label that the module runs in this browser.
- **A deterministic reference agent** with no imports and no DOM access, so the same file runs in the browser and in Node tests.

What I do **not** claim: this is not a standards-body specification and has no outside adopters or partners. The consent card is an interface control, not a security boundary; the browser origin rules are the boundary. Because the caller imports the publisher's module, that code runs with the caller page's privileges; load only publishers you trust. A real LLM reply was not tested here because no key was available. The directory data is a dated snapshot.

### How we built it

- Started from the official `cognizant-ai-labs/agentic-web` repository (checked at commit `2775370`). Read the spec, the `agentify-website` skill, the runtime and the conformance checker.
- Built both sites as static HTML/CSS/JS with no paid services. The local server (`scripts/serve.mjs`) serves Site A on `127.0.0.1:8080` and Site B on `localhost:8081` with CORS, so the two origins are genuinely different in a browser.
- Wrote the directory agent as a portable ES module (`site-b/relay/directory-agent.js`): no imports, no DOM, no key. Site A imports it over HTTP from Site B's origin after consent, following the spec's peer-loading model. Messages execute in the caller's browser against the fetched module; there is no server-side POST. The UI says this plainly.
- Wrote the student-side relay (`relay/student-agent.js`) for the 10-field card, local constraint checks, safe URL rules, same-origin validation of the directory's published relay paths, a fetch helper that logs every read, and protocol reply checks.
- Wrote the protocol down first in `SPEC.md`: publisher contract, caller contract, message formats, card schema, scoring rules, logging, security limits and versioning. Wrote the README around the same one-line claim and cut anything that did not support it.
- Researched all ten calls from official pages on December 25, 2026. Corrected Mindcase to the official Jan 17, 2027 deadline, noted Future AGI's earlier Dec 31 registration cutoff, itemized Cognizant's cash and Otari credits, and labeled SyntaxHacks' headline as a mixed package rather than cash. Unverified details are marked in each listing instead of being presented as fact.
- Added the official runtime, manifests, resolved networks, BYOK assistant, local page actions and irreversible-action confirmations to both sites. Built networks with the official `build_network.mjs`.
- Packaged the consent card and raw public-file reader as a reusable, dependency-free widget in `widget/`.
- Tested with Node's test runner (33 tests), the official conformance checker, and a Playwright walkthrough that captures screenshots and runs 22 browser checks.

### Challenges

- **Two origins without a server.** GitHub Pages gives static files only. The spec's peer-loading approach — publish a module and data on the directory origin, load them from the caller after consent — makes genuine cross-origin agent messages possible without hosting a backend. Explaining that honestly in the UI and README mattered more than pretending there was a server.
- **Two GitHub Pages URLs, one origin.** Under one account, project Pages share `pmg65247.github.io`. I documented the limit and the fix (alternate host or custom domain for Site B) instead of calling it cross-origin when it is not. Locally, loopback host names give a real split.
- **A consent flow that cannot be bypassed by accident.** The lookup only starts after the card resolves. The pack only builds after the second card. Declining the first card leaves the log empty and makes zero cross-site requests. Browser checks assert this.
- **Keeping private data out at every layer.** The card builder, the directory sanitizer and the tests each reject or drop extra fields; tests inject canary values and assert they never appear in a reply. A test also caught an age-check bug where an adult flag false could slip past an 18+ call because of the age band; the eligibility check and tests were fixed.
- **Official action schema limits.** The official runtime's schema checker rejected `uniqueItems` on my first action definition. I read the runtime's supported keywords, removed it, and kept duplicate protection in the action handler. Both official assistants then booted and passed the page checks.
- **Mobile overflow.** A long `<pre>` line inside a CSS grid expanded the directory hero on a 390 px phone and clipped text. Fixed with `minmax(0, 1fr)`, `min-width: 0`, and tighter mobile type. Browser checks now assert no clipped hero/header elements.

### Accomplishments

- A working cross-origin flow between two static sites with no API key and no paid service.
- A written protocol (`SPEC.md`) with a reference implementation and tests for each rule.
- Official conformance **PASS** on both sites: 26 PASS, 1 WARN (local HTTP), 1 INFO (live model skipped because no key was set), 0 FAIL each.
- 33 passing Node tests and 22 passing browser checks with 0 console errors.
- Ten real, source-linked calls with explicit confidence notes and corrected dates.
- A reusable widget with a live demo page and integration guide.
- A privacy model a judge can inspect in the network log: only 10 fields leave, and the pack stays local.

### What we learned

- A clear consent boundary is a design feature, not a dialog box added at the end. It changed what data the agents exchange and made the demo easier to explain.
- Writing the spec first forced hard choices: what runs where, what is required, what is only a reference rule, and what is honestly not covered. The claim became one sentence I can repeat.
- The spec's peer-loading model is a good fit for static hosting, but the honest description — "the caller fetches the module and runs it in this tab" — has to appear wherever the flow is described.
- Data accuracy is part of the product. Three of the ten listings had a detail that needed a correction or a caveat (Mindcase's date, Future AGI's registration cutoff, SyntaxHacks' mixed prize package). A `confidence` field and visible notes are better than a confident wrong number.
- Browser checks are for layout and behavior; Node tests are for rules and privacy invariants. The age-check bug was found by writing the test, not by clicking the happy path.

### What's next

- Get one independent implementation of `opencall-relay/1` (another static site that acts as caller or publisher) to test whether the spec is readable and complete.
- Deploy Site B on a host different from Site A and run the full flow across real HTTPS origins. The default GitHub Pages pair shares one origin.
- Sandbox the publisher module in a worker so a caller does not trust imported code with its full page privileges.
- Test the optional BYOK assistant with real model keys from Otari and OpenRouter.
- Keep listings fresh with a small manual verification pass and update the snapshot date.

### Try it out

1. Open **Site A** (`https://pmg65247.github.io/opencall-relay/`) and **Site B** (`https://pmg65247.github.io/opencall-directory/`).
2. On Site A, click **Start lookup**. Read the consent card and approve it.
3. Watch the live log and raw files fill in. Read the top matches, reasons, conflicts and pitch outlines.
4. Click **Review shortlist & pitch pack**, approve the second card, and copy or download the pitch pack. Confirm that nothing was sent or posted.
5. For error handling, change the directory URL to `http://localhost:59999/` and run another lookup; the page shows an error card and no matches.
6. To see the true two-origin split, run locally with `npm run serve` and compare `http://127.0.0.1:8080/` with `http://localhost:8081/`, or open Site A with `?directory=[alternate-host Site B]`.

### Screenshots for Devpost

Use fresh captures from the live sites if possible. Local captures are in `screenshots/`:

1. `screenshots/01-student-home.png` — Site A first screen.
2. `screenshots/02-consent-card.png` — consent card before any request; shared vs local lists.
3. `screenshots/03-matches.png` — ranked matches with reasons and pitch outline.
4. `screenshots/06-manifests-and-log.png` — raw manifests and live cross-site log.
5. `screenshots/04-pitch-consent.png` — second consent before the pack.
6. `screenshots/05-pitch-pack.png` — pitch pack built locally.
7. `screenshots/08-tight-deadline-conflicts.png` — tight-deadline conflict example.
8. `screenshots/09-error-handling.png` — offline directory error.
9. `screenshots/10-directory-home.png` — Site B home.
10. `screenshots/11-directory-calls.png` — directory listings.
11. `screenshots/07-assistant-chat.png` — official spec-shaped assistant with BYOK box.

Optional mobile shots: `14-mobile-student.png`, `15-mobile-consent.png`, `16-mobile-directory.png`.

### Additional information

- **Open spec:** [SPEC.md](https://github.com/pmg65247/opencall-relay/blob/main/SPEC.md) — the protocol, file contract, message formats, card schema, scoring rules, security limits and versioning.
- **Data snapshot:** December 25, 2026. Sources and confidence notes: [docs/verified-calls.md](https://github.com/pmg65247/opencall-relay/blob/main/docs/verified-calls.md).
- **Not affiliated with any organizer.** The directory is a planning aid. It does not submit applications or contact organizers.
- **Demo persona:** Pushpit Maggo, first-year student at UNC, US/NC, 18+. Only the public GitHub handle `pmg65247` is used. No private contact details are in the repo or the card.
- **Otari credits:** if the Devpost form asks for an Otari account email for credits, enter your own Otari account email. Never paste an API key into the form, a repo file or the demo video.
- **Official spec compliance:** public manifests, resolved networks, reference runtime, BYOK model box, grounded site actions, irreversible-action confirmations, MIT license.

## What Pushpit must do next

Do these in order. The build, tests, push and Pages deploy are done. The remaining items are an optional alternate host, recording, Devpost fields and submission.

- [x] **1. Check the repo.** `npm run check:local` passed: data check + 33 Node tests, 0 failures (January 1, 2027).
- [x] **2. Push the main repo and enable Pages.** `https://github.com/pmg65247/opencall-relay` is public, Pages serves `main` / root, and `https://pmg65247.github.io/opencall-relay/` loads with the widget demo at `/widget/`.
- [x] **3. Publish Site B.** `https://github.com/pmg65247/opencall-directory` is public, Pages serves `main` / root, and `https://pmg65247.github.io/opencall-directory/` loads with the directory.
- [x] **4. Verify the deployed flow.** In a browser on the live Site A: 0 directory requests before consent, all four reads after consent, matches and pitch pack built, no requests after the pack, 0 console errors. `agent-manifest.json` returns HTTP 200 with `access-control-allow-origin: *`.
- [ ] **5. Optional: make the production split truly cross-origin.** Deploy the same `site-b/` contents to an alternate static host (Cloudflare Pages or Netlify are free) or add a custom domain to the Site B repo. Set that URL in `config.js` or use `?directory=`. Confirm the Site A log reads all files from that different origin. The default GitHub Pages pair shares one origin; the local loopback demo shows the true split.
- [ ] **6. Record the video in your own voice.** Follow [demo/script.md](demo/script.md). Start `npm run serve`; use `http://127.0.0.1:8080/?plan=2026-12-25` and `http://localhost:8081/` so both origins show in the address bar. Keep the final video under 90 seconds (Devpost allows under 2 minutes). Trim dead time.
- [ ] **7. Upload to YouTube as Public.** Title it `OpenCall Relay — any static site can be a callable agent | Cognizant Open Agentic Web Challenge`. In a signed-out window, confirm the video plays, is audible, is public, and is under 2 minutes. Put the link in this file and on Devpost.
- [ ] **8. Optional: verify the real-model chat path with your own key.** Open the assistant on each deployed site, paste your own Otari or OpenRouter key in the model settings, ask one question, and confirm a reply. Do not show the key on camera or paste it into any file. If you do not test this, the deterministic Relay Console demo still meets the brief; do not claim a live model reply was shown.
- [ ] **9. Refresh Devpost screenshots if needed.** Use fresh screenshots from the deployed sites, or upload the local ones in `screenshots/`. Include the consent card, matches/log, Site B listings and an error state.
- [ ] **10. Fill in Devpost and submit early.** Paste the fields above, replace the remaining bracketed links (video and optional alternate host), add the built-with tags, upload screenshots and the public YouTube link. Submit before **January 11, 2027, 8:00 am PT** — aim for January 10. After submitting, open the Devpost page while signed out and click every link, including the video, both sites, the spec, the repo and the widget.
- [ ] **11. Keep proof.** Do not make the repo private, delete the video, or change the Site B URL after submission without updating Devpost. Save confirmation emails and the Devpost URL.

If the optional Otari credits require an account email, use your own Otari account email. The project works without any Otari key in the deterministic demo.
