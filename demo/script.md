# OpenCall Relay — demo video script

**Target length: 84 seconds.** The Devpost limit is 2 minutes, and the project brief asks for under 90 seconds. Keep the final video below 90 seconds.

**Before recording**

1. Open a terminal in the repo and run `npm run serve`.
2. Open Site B at `http://localhost:8081/` and Site A at `http://127.0.0.1:8080/?plan=2026-12-25` in two tabs of the same browser window. These are two real origins because the host names differ.
3. Make the browser window 1280–1440 px wide. Set browser zoom to 100%. Close extra tabs and notifications.
4. Check that the Site A plan date is `2026-12-25`. If the date is after Feb 1, 2027, use another date before the deadlines, or keep the snapshot date by opening the URL above.
5. Speak in your own voice. Devpost requires the entrant to explain the project. Record with a screen recorder that shows the browser address bar.

**Recording beats**

| Time | On screen | What you say |
| --- | --- | --- |
| 0:00–0:07 | Site B tab (`localhost:8081`), top of the page, then scroll once past the call cards. | "This is OpenCall Directory, a public site with ten real open calls. It publishes its listings and an agent network file that other sites can read." |
| 0:07–0:15 | Site A tab (`127.0.0.1:8080`), top hero and the "Relay console" card on the left. | "This is OpenCall Relay, my student site on a separate origin. Each site is static. No server, no database, no paid service." |
| 0:15–0:23 | Point at the student card fields and the hard limits list. | "The student card is a demo persona. It keeps ten fields that can leave this page. My name, school and keys never enter the card." |
| 0:23–0:33 | Click **Start lookup**. The consent card appears. Move the pointer over the shared list and the stays-local list. Do not approve yet. | "Before any request leaves this page, I see a plain consent card. This is what will be shared. This stays on my device. If I decline, no request is made." |
| 0:33–0:36 | Click **Approve this lookup**. The results and live log appear. | "I approve." |
| 0:36–0:47 | Scroll to the live log and raw files. Point at the lines for `agent-manifest.json`, `directory_agent.network.json`, the module and `data/calls.json`. | "Watch the live log. The student agent fetches the directory's public manifest, network file, agent module and call data over HTTP, with CORS and no key." |
| 0:47–0:55 | Scroll back to the top matches. Point at the 97 scores, reasons, and the Twilio conflict badge if visible in the list. | "The directory agent reads the card, checks eligibility and deadlines, and scores the fit. Open Agentic Web and Hack-Nation both score 97. Conflicts are shown in plain words." |
| 0:55–1:03 | Click **Review shortlist**. The second consent card appears. Pause on it, then click **Approve and build my pack**. The pitch pack appears. | "A second card comes before the pitch pack. When I approve, I get a tailored outline and checklist for three calls. It stays in this tab. Nothing is emailed, posted or submitted." |
| 1:03–1:12 | Click **New lookup** or reload Site A. Type `http://localhost:59999/` in the directory URL box. Click **Start lookup**, approve the consent card, and show the error card. | "Now the failure case. If the directory is offline, the lookup fails with a clear error. There are no fake matches and no crash." |
| 1:12–1:20 | Scroll to **Ask this site**. Point at the key box and the "API key required" label. Do not paste a real key on camera. | "An optional spec-shaped chat uses your own model key. The core lookup above works without any key because the rules are deterministic." |
| 1:20–1:28 | Show the project footer or a simple end card with the two public URLs and the GitHub repo. | "Both sites use the Open Agentic Web spec, an MIT license and a reusable consent widget. Public links and the source are in the Devpost description. Thank you." |

**Stop the recording at 1:30 or earlier.** Trim pauses, keep the whole video under 90 seconds, and do not add a long intro.

**After recording**

1. Export at 1080p, 16:9, MP4 or MOV.
2. Upload to YouTube as **Public** (not Private, not Unlisted, unless Devpost later says otherwise). Title: `OpenCall Relay — two static sites, two agents, one consent gate | Cognizant Open Agentic Web Challenge`.
3. Paste the YouTube link into `SUBMISSION.md` and into the Devpost video field.
4. Play the uploaded video once without signing in to confirm it is public, under 90 seconds, and audible.

**If you want to show the optional LLM chat working**

Record that as a separate clip only if you already have your own Otari or OpenRouter key. Never show the key on screen. The main 90-second demo must not depend on a model key.
