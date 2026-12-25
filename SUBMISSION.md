# Devpost submission — OpenCall Relay

**Challenge:** Cognizant Open Agentic Web Challenge  
**Entrant:** Pushpit Maggo (solo, 18+, UNC first-year student, North Carolina)  
**Deadline:** January 11, 2027, 8:00 am PT  
**License:** MIT

> **Before you submit:** this file is ready to copy into Devpost, but the project is **not deployed and the video is not recorded yet**. Replace the bracketed links after you finish the steps in [README.md → Deploy to GitHub Pages](README.md#deploy-to-github-pages-two-urls) and record the video from [demo/script.md](demo/script.md). Do not claim a link works until you have opened it in a signed-out browser.

## Devpost fields

### Project name

**OpenCall Relay**

### Elevator pitch (short tagline)

Two static sites on separate origins. A student agent asks a directory agent which real open calls fit, negotiates conflicts, and waits for a consent card before anything is built or sent.

### Links

| Field | Value |
| --- | --- |
| Public student site (Site A) | `https://pmg65247.github.io/opencall-relay/` — **verify after deploy** |
| Public directory site (Site B) | `https://pmg65247.github.io/opencall-directory/` — **verify after deploy** |
| True second-origin Site B (recommended) | `[your alternate-host URL, e.g. https://opencall-directory.pages.dev/]` |
| Source repository | `https://github.com/pmg65247/opencall-relay` — **verify after push** |
| Reusable widget demo | `https://pmg65247.github.io/opencall-relay/widget/` — **verify after deploy** |
| Demo video (YouTube, public) | `[paste the PUBLIC YouTube link here]` |
| Video length | `[e.g. 1:24 — must be under 2:00]` |

**Two-origin note for judges:** two GitHub Pages project URLs under `pmg65247.github.io` share one origin. The browser flow still fetches the files over HTTP and works at those URLs, but the true two-origin split is shown by running `npm run serve` locally (`http://127.0.0.1:8080/` → `http://localhost:8081/`) or by opening Site A with `?directory=` pointing at an alternate-host Site B. The video uses the local loopback origins because they are two real origins with zero setup.

### Built with

HTML5, CSS, vanilla JavaScript (ES modules), Node.js, Node test runner, Playwright (dev-only for screenshots and browser checks), the Open Agentic Web MVP spec, a bring-your-own-key chat (Otari / OpenRouter providers supplied by the official runtime), GitHub Pages, MIT license.

### Inspiration

Open calls for students are scattered across Devpost, event sites and social posts. Each listing has different deadlines, eligibility, travel support and required tools, and most application pages ask for personal details before you even know whether a call fits. I wanted to see whether two independent websites could carry that matching conversation themselves: one site that knows a student's side, one directory that knows the calls, and a clear stop before anything private moves.

The challenge's two-origin requirement was the useful constraint. It forced the agent network file, transport, consent and failure handling to be real rather than a single-site mock.

### What it does

**OpenCall Relay** is two static websites on separate origins:

- **Site A — student portfolio agent.** It holds a demo student card (18+, UNC first-year, US/NC, online or travel with support, AI agents / voice / developer tools / science, a small team, 15 focus hours per week, JavaScript / Python / GitHub Pages). Hard limits stay on the student side. The card that can leave has exactly 10 fields and never includes name, school, email, GitHub handle or keys.
- **Site B — OpenCall Directory.** A public directory of ten real open calls, each listed with deadline, prize, eligibility, format, travel support, themes, required tools, submission asks, official links and a confidence note. The directory page and the directory agent read the same `data/calls.json` file.

The flow:

1. Site A's agent fetches Site B's public `agent-manifest.json`, network file, agent module and calls data over HTTP with CORS and no key, **only after the visitor approves a plain consent card**.
2. The student card and a planning date go into `hello`, `search` and `negotiate` messages. The directory agent checks hard eligibility, excludes passed deadlines, scores fit, explains reasons, flags conflicts (`travel`, `team_size`, `tool_requirement`, `not_enough_time`, `too_close`) and returns a three-step pitch outline for each call.
3. The student picks up to three calls. A **second consent card** appears before the pitch pack is built. The pack is local Markdown. **Nothing is emailed, posted, submitted or sent to any organizer.**
4. A live log shows the cross-site reads and each message; the raw public manifests are visible on screen.
5. When the directory URL is offline or wrong, the page shows a clear error card and no fake matches.
6. Both sites also ship the official spec-shaped assistant with an optional bring-your-own-key model box. The Relay Console itself is deterministic and works without any key.

### How we built it

- Started from the official `cognizant-ai-labs/agentic-web` repository (checked at commit `2775370`). Read the spec, the `agentify-website` skill, the runtime and the conformance checker.
- Built both sites as static HTML/CSS/JS with no paid services. The local server (`scripts/serve.mjs`) serves Site A on `127.0.0.1:8080` and Site B on `localhost:8081` with CORS, so the two origins are genuinely different in a browser.
- Wrote the directory agent as a portable ES module (`site-b/relay/directory-agent.js`): no imports, no DOM, no key. Site A imports it over HTTP from Site B's origin after consent, following the spec's peer-loading model. Messages execute in the caller's browser against the fetched module; there is no server-side POST. The UI says this plainly.
- Wrote the student-side relay (`relay/student-agent.js`) for the 10-field card, local constraint checks, safe URL rules, same-origin validation of the directory's published relay paths, a fetch helper that logs every read, and protocol reply checks.
- Scored fit deterministically: base 50 plus theme (0–18), format (0–8), team (0–6), tools (0–8) and time/runway (0–10), minus 5 per conflict, clamped 0–100. Hard eligibility and passed deadlines are handled before scoring.
- Researched all ten calls from official pages on December 25, 2026. Corrected Mindcase to the official Jan 17, 2027 deadline, noted Future AGI's earlier Dec 31 registration cutoff, itemized Cognizant's cash and Otari credits, and labeled SyntaxHacks' headline as a mixed package rather than cash. Unverified details are marked in each listing instead of being presented as fact.
- Added the official runtime, manifests, resolved networks, BYOK assistant, local page actions and irreversible-action confirmations to both sites. Built networks with the official `build_network.mjs`.
- Packaged the consent card and raw public-file reader as a reusable, dependency-free widget in `widget/`.
- Tested with Node's test runner (33 tests), the official conformance checker, and a Playwright walkthrough that captures screenshots and 22 browser checks.

### Challenges

- **Two origins without a server.** GitHub Pages gives static files only. The spec's peer-loading approach — publish a module and data on the directory origin, load them from the caller after consent — makes genuine cross-origin agent messages possible without hosting a backend. Explaining that honestly in the UI and README mattered more than pretending there was a server.
- **Two GitHub Pages URLs, one origin.** Under one account, project Pages share `pmg65247.github.io`. I documented the limit and the fix (alternate host or custom domain for Site B) instead of calling it cross-origin when it is not. Locally, loopback host names give a real split.
- **A consent flow that cannot be bypassed by accident.** The lookup only starts after the card resolves. The pack only builds after the second card. Declining the first card leaves the log empty and makes zero cross-site requests. Browser checks assert this.
- **Keeping private data out at every layer.** The card builder, the directory sanitizer and the tests each reject or drop extra fields; tests inject canary values and assert they never appear in a reply. A test also caught an age-check bug where an adult flag false could slip past an 18+ call because of the age band; the eligibility check and tests were fixed.
- **Official action schema limits.** The official runtime's schema checker rejected `uniqueItems` on my first action definition. I read the runtime's supported keywords, removed it, and kept duplicate protection in the action handler. Both official assistants then booted and passed the page checks.
- **Mobile overflow.** A long `<pre>` line inside a CSS grid expanded the directory hero on a 390 px phone and clipped text. Fixed with `minmax(0, 1fr)`, `min-width: 0`, and tighter mobile type. Browser checks now assert no clipped hero/header elements.

### Accomplishments

- A working cross-origin flow between two static sites with no API key and no paid service.
- Official conformance **PASS** on both sites: 26 PASS, 1 WARN (local HTTP), 1 INFO (live model skipped because no key was set), 0 FAIL each.
- 33 passing Node tests and 22 passing browser checks with 0 console errors.
- Ten real, source-linked calls with explicit confidence notes and corrected dates.
- A reusable widget with a live demo page and integration guide.
- A privacy model a judge can inspect in the network log: only 10 fields leave, and the pack stays local.

### What we learned

- A clear consent boundary is a design feature, not a dialog box added at the end. It changed what data the agents exchange and made the demo easier to explain.
- The spec's peer-loading model is a good fit for static hosting, but the honest description — "the caller fetches the module and runs it in this tab" — has to appear wherever the flow is described.
- Data accuracy is part of the product. Three of the ten listings had a detail that needed a correction or a caveat (Mindcase's date, Future AGI's registration cutoff, SyntaxHacks' mixed prize package). A `confidence` field and visible notes are better than a confident wrong number.
- Browser checks are for layout and behavior; Node tests are for rules and privacy invariants. The age-check bug was found by writing the test, not by clicking the happy path.

### What's next

- Deploy Site B on a different host from Site A in production and run the full flow across real HTTPS origins.
- Keep listings fresh with a small manual verification pass and update the snapshot date.
- Test the optional BYOK assistant with real model keys from Otari and OpenRouter.
- Add more student-side constraints (graduation date, citizenship for certain grants) as opt-in fields, still with the same plain consent card.
- Turn the directory into a community-maintained JSON file with source links and change notes.

### Try it out

1. Open **Site A** (`[Site A public URL]`) and **Site B** (`[Site B public URL]`).
2. On Site A, click **Start lookup**. Read the consent card and approve it.
3. Watch the live log and raw files fill in. Read the top matches, reasons, conflicts and pitch outlines.
4. Click **Review shortlist**, approve the second card, and copy or download the pitch pack. Confirm that nothing was sent or posted.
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

- **Data snapshot:** December 25, 2026. Sources and confidence notes: [docs/verified-calls.md](docs/verified-calls.md).
- **Not affiliated with any organizer.** The directory is a planning aid. It does not submit applications or contact organizers.
- **Demo persona:** Pushpit Maggo, first-year student at UNC, US/NC, 18+. Only the public GitHub handle `pmg65247` is used. No private contact details are in the repo or the card.
- **Otari credits:** if the Devpost form asks for an Otari account email for credits, enter your own Otari account email. Never paste an API key into the form, a repo file or the demo video.
- **Official spec:** public manifests, resolved networks, reference runtime, BYOK model box, grounded site actions, irreversible-action confirmations, MIT license.

## What Pushpit must do next

Do these in order. The build is finished and locally verified; the remaining items are accounts, deployment, recording and form fields.

- [ ] **1. Check the repo once.** Run `npm run check:local`; it should print `Local checks: PASS`. Open `README.md` and replace nothing yet; deploy first.
- [ ] **2. Push the main repo.** Create an empty public repo `pmg65247/opencall-relay` on GitHub, run the main-repo commands in [README.md → Deploy to GitHub Pages](README.md#deploy-to-github-pages-two-urls), and enable Pages from `main` / root. Confirm `https://pmg65247.github.io/opencall-relay/` loads and the widget demo at `/widget/` loads.
- [ ] **3. Publish Site B.** Create an empty public repo `pmg65247/opencall-directory`, copy `site-b/` contents to a clean folder, push as that repo's root, and enable Pages. Confirm `https://pmg65247.github.io/opencall-directory/` loads with 10 cards.
- [ ] **4. Make the production split truly cross-origin.** Deploy the same `site-b/` contents to an alternate static host (Cloudflare Pages or Netlify are free) or add a custom domain to the Site B Pages repo. Set that URL in `config.js` or use `?directory=`. Confirm the Site A log reads all files from that different origin.
- [ ] **5. Verify the deployed flow.** Open Site A in a signed-out/incognito window. Click **Start lookup**, approve, check matches and the live log, approve the second card, download the pack, and test one offline URL for the error card. Check the browser console has no errors. Check `curl -sI https://pmg65247.github.io/opencall-directory/agent-manifest.json` shows HTTP 200 and `access-control-allow-origin: *`.
- [ ] **6. Record the video in your own voice.** Follow [demo/script.md](demo/script.md). Start `npm run serve`; use `http://127.0.0.1:8080/?plan=2026-12-25` and `http://localhost:8081/` so both origins show in the address bar. Keep the final video under 90 seconds (Devpost allows under 2 minutes). Trim dead time.
- [ ] **7. Upload to YouTube as Public.** Title it `OpenCall Relay — two static sites, two agents, one consent gate | Cognizant Open Agentic Web Challenge`. In a signed-out window, confirm the video plays, is audible, is public, and is under 2 minutes. Put the link in this file and on Devpost.
- [ ] **8. Optional: verify the real-model chat path with your own key.** Open the assistant on each deployed site, paste your own Otari or OpenRouter key in the model settings, ask one question, and confirm a reply. Do not show the key on camera or paste it into any file. If you do not test this, the deterministic Relay Console demo still meets the brief; do not claim a live model reply was shown.
- [ ] **9. Refresh Devpost screenshots if needed.** Use fresh screenshots from the deployed sites, or upload the local ones in `screenshots/`. Include the consent card, matches/log, Site B listings and an error state.
- [ ] **10. Fill in Devpost and submit early.** Paste the fields above, replace all bracketed links, add the built-with tags, upload screenshots and the public YouTube link. Submit before **January 11, 2027, 8:00 am PT** — aim for January 10. After submitting, open the Devpost page while signed out and click every link, including the video, both sites, the repo and the widget.
- [ ] **11. Keep proof.** Do not make the repo private, delete the video, or change the Site B URL after submission without updating Devpost. Save confirmation emails and the Devpost URL.

If the optional Otari credits require an account email, use your own Otari account email. The project works without any Otari key in the deterministic demo.
