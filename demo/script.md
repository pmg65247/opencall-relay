# OpenCall Relay — demo video script

**Target length: 86 seconds.** The Devpost limit is 2 minutes, and the project brief asks for under 90 seconds. Keep the final video below 90 seconds.

**The one line the video must land:** any static website can be a callable agent — it publishes its agent code and data over HTTP, another site's agent negotiates with it in the browser, and a plain consent gate comes first. No server, no API key, no account.

**The flip the video must make clear:** the obvious agentic site adds a chat box that answers one visitor. Here the directory publishes its agent as static files, and the student site's agent loads and calls it. The site is the agent, not a chat window. The official spec already supports linked peer sites; this entry builds the relay contract, the directory agent and the two consent gates around that link.

**Rule for real users (do not break this):** Pushpit is the only real user in this video. The opening uses his own first-person words and, if he has one, a short clip or photo of him. Do not add a classmate's name, quote or clip unless that person really said it and agreed. Say only what is true for you. Do not invent numbers, users or quotes.

**Before recording**

1. Open a terminal in the repo and run `npm run serve`.
2. Open Site B at `http://localhost:8081/` and Site A at `http://127.0.0.1:8080/?plan=2026-12-25` in two tabs of the same browser window. These are two real origins because the host names differ.
3. Make the browser window 1280–1440 px wide. Set browser zoom to 100%. Close extra tabs and notifications.
4. On Site B, scroll to the **Open Agentic Web Challenge** card and check that the deadline reads `Jan 11, 2027, 8:00 am PT`. This is the real contest in the opening.
5. Check that the Site A plan date is `2026-12-25` (the URL sets it). After Feb 1, 2027 Site A also falls back to this date without the query.
6. Speak in your own voice. Devpost requires the entrant to explain the project. Record with a screen recorder that shows the browser address bar.

**Recording beats**

| Time | On screen | What you say |
| --- | --- | --- |
| 0:00–0:06 | Optional 2–3 second clip or still of Pushpit, then the Site B **Open Agentic Web Challenge** card. Point at the name and the Jan 11 deadline. | "I'm Pushpit, a first-year student at UNC. I want to enter this call: the Cognizant Open Agentic Web Challenge. It closes January 11 at 8 am Pacific." |
| 0:06–0:14 | Scroll Site B through the call cards and back to the top. | "I built a directory of ten real open calls. I have 15 focus hours a week. I need to know which calls fit before I share my details or spend time." |
| 0:14–0:21 | Switch to Site A (`127.0.0.1:8080`). Point at the student card fields and the hard limits list. | "This is my student site, on a separate origin. This is my card: ten fields. No name, no school, no email, no keys." |
| 0:21–0:31 | Click **Start lookup**. The consent card appears. Move the pointer over **Goes to**, the shared list and the stays-local list. Do not approve yet. | "Before my agent contacts the directory, I get a plain consent card. This is the site it will read. These ten fields go. My name and keys stay here. If I decline, no request is sent." |
| 0:31–0:34 | Click **Allow this lookup**. The results and live log appear. | "I allow it." |
| 0:34–0:46 | Scroll to the live log and raw files. Point at the lines for `agent-manifest.json`, `directory_agent.network.json`, the module and `data/calls.json`, then the hello and search messages. | "Watch the log. My agent reads the directory's public manifest, network file, agent module and call data over HTTP, with CORS and no key. Then the two agents exchange hello, search and negotiate." |
| 0:46–0:59 | Scroll to the top matches. Point at the 97 scores, the reasons and the conflicts. Pause on the raw public files for the flip line. | "Here is the flip. Most agentic sites add a chat box that answers one visitor. This directory has no chat in this flow. It publishes its agent as static files, and my site's agent calls it. The site is the agent. The directory never receives my card or a message." |
| 0:59–1:09 | Click **Review shortlist & pitch pack**. The second consent card appears. Pause on it, then click **Approve and build my pack**. The pitch pack appears. | "The scores rank the calls, and conflicts show in plain words. I pick three. A second card comes before my pitch pack. When I allow it, the outline and checklist stay in this tab. Nothing is emailed, posted or submitted." |
| 1:09–1:17 | Click **New lookup** or reload Site A. Type `http://localhost:59999/` in the directory URL box. Click **Start lookup**, click **Allow this lookup**, and show the error card. | "If the directory is offline, the lookup fails with a clear error and no fake matches." |
| 1:17–1:26 | Show the project footer or a simple end card with the two public URLs, the spec and the GitHub repo. | "The protocol, the two sites and a reusable consent widget are MIT licensed. Links and source are in the description. Any static website can be a callable agent." |

**Stop the recording at 1:26 or earlier.** Trim pauses, keep the whole video under 90 seconds, and do not add a long intro.

**After recording**

1. Export at 1080p, 16:9, MP4 or MOV.
2. Upload to YouTube as **Public** (not Private, not Unlisted, unless Devpost later says otherwise). Title: `OpenCall Relay — any static site can be a callable agent | Cognizant Open Agentic Web Challenge`.
3. Paste the YouTube link into `SUBMISSION.md` and into the Devpost video field.
4. Play the uploaded video once without signing in to confirm it is public, under 90 seconds, and audible.

**If you want to show the optional LLM chat working**

Record that as a separate clip only if you already have your own Otari or OpenRouter key. Never show the key on screen. The main 90-second demo must not depend on a model key. Both sites ship the official spec-shaped assistant with a bring-your-own-key box; the Relay Console lookup itself is deterministic and works without any key.
