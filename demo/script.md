# OpenCall Relay — demo video script

**Target length: 86 seconds.** The Devpost limit is 2 minutes. Keep the final video below 90 seconds.

**The one line the video must land:** two static student pages negotiate a team pact before names or contact details are shared. A 10-field work card crosses to one peer agent after consent; the peer returns a counter-offer; a second consent builds a local draft. No server, no API key, no submission.

**The flip the video makes clear:** the obvious agentic site adds a chat box that answers one visitor. Here the peer page publishes its agent as static files, and the student page's agent fetches and calls it. The site is the agent.

**Rule for real users (do not break this):** Pushpit is the only real user in this video. The peer page is a labeled **sample**, not a real student. Do not add a classmate's name, quote, clip or "testimonial" unless that person really said it and agreed. Say only what is true for you. Do not invent numbers, users, teams, quotes or results. If a future real teammate appears, mark that clip as a placeholder until it is recorded with their permission.

**Before recording**

1. Open a terminal in the repo and run `npm run serve`.
2. Open Site B at `http://localhost:8081/` and Site A at `http://127.0.0.1:8080/?plan=2027-01-01` in two tabs of the same browser window. These are two real origins because the host names differ.
3. Make the browser window 1280–1440 px wide. Set browser zoom to 100%. Close extra tabs and notifications.
4. On Site B, check that the hero and card say **"not a real student"** and that the target call deadline reads `Jan 11, 2027, 8:00 am PT`.
5. On Site A, check that the work card shows the default example: themes AI agents + Open web, brings JavaScript/Python/GitHub Pages/AI agents, needs Design/Research/Video, role Builder, team size 4, 15 focus hours.
6. Speak in your own voice. Devpost requires the entrant to explain the project. Record with a screen recorder that shows the browser address bar.

**Recording beats**

| Time | On screen | What you say |
| --- | --- | --- |
| 0:00–0:07 | Optional 2–3 second clip or still of Pushpit, then the Site B hero and target call. Point at "not a real student" and the Jan 11 deadline. | "I'm Pushpit, a first-year student at UNC. I'm entering the Open Agentic Web Challenge, and I need a teammate. This peer page is a labeled sample, not a real student." |
| 0:07–0:14 | Switch to Site A. Point at the work card JSON preview and the hard-limits list. | "This is my student page. My work card is ten fields: what I bring, what I need, my role, team size and focus hours. No name, school, email, handles or keys can enter it." |
| 0:14–0:25 | Click **Ask the peer page**. The first consent card appears. Move the pointer over **Goes to**, the shared list and the stays-local list. Do not approve yet. | "Before my agent contacts the peer page, I get a plain consent card. This is the origin it will read. These ten fields go. My name and keys stay here. If I decline, no request is sent." |
| 0:25–0:28 | Click **Allow this ask**. The counter-offer and live log appear. | "I allow it." |
| 0:28–0:43 | Scroll to the live log and raw files. Point at `agent-manifest.json`, `peer_agent.network.json`, the peer agent module, `peer.json`, then `hello`, `offer` and `counter`. | "Watch the log. My agent reads the peer's public manifest, network file, agent module and peer card over HTTP, with CORS and no key. Then the two agents exchange hello, ready, offer and counter." |
| 0:43–0:56 | Scroll to the counter-offer. Point at **90/100**, **Needs check**, the `team_size` open item, and the proposed team of 3. | "Here is the flip. Most agentic sites add a chat box. This peer page publishes its agent as static files, and my page calls it. My card asks for four people. The peer can commit to three, so it says so and counters with three. That's a real negotiation, not a match score." |
| 0:56–1:10 | Click **Review the pact draft**. The second consent card appears. Pause on it, then click **Approve and build the pact**. The local Markdown draft appears. | "The score is ninety out of a hundred with one open item. Before a draft is built, a second card explains what stays local. When I allow it, the peer returns a pact and this browser writes the Markdown. Nothing is emailed, posted or submitted." |
| 1:10–1:17 | Scroll the draft to **Open items**, **Draft milestones** and **Still private**. Point at the milestone dates and the sample-peer note. | "The draft has the team, roles, hours, milestone dates and the open item, and it still says the peer owner has not confirmed. A real teammate must publish their own page and confirm before contacts are shared." |
| 1:17–1:23 | Go back to the work card, set **Team size you want** to 3, click **Ask the peer page**, approve the first card, and show **100/100** with no open items. | "If I set team size to three, the same peer scores it a hundred with no open items." |
| 1:23–1:30 | Show an end card with the two public URLs, the protocol name `teampact/1` and the repo. | "The protocol, both sites and the consent widget are MIT licensed. Links and source are in the description. Two student pages, one team pact." |

**Stop the recording at 1:30 or earlier.** Trim pauses, keep the whole video under 90 seconds, and do not add a long intro.

**After recording**

1. Export at 1080p, 16:9, MP4 or MOV.
2. Upload to YouTube as **Public** (not Private or Unlisted). Title: `OpenCall Relay — two student pages, one team pact | Cognizant Open Agentic Web Challenge`.
3. Paste the YouTube link into `SUBMISSION.md` and the Devpost video field.
4. Play the uploaded video once without signing in to confirm it is public, under 90 seconds, and audible.

**If you want to show the optional LLM chat**

Record that as a separate clip only if you already have your own Otari or OpenRouter key. Never show the key on screen. The main 90-second demo must not depend on a model key. Both sites ship the official spec-shaped assistant with a bring-your-own-key box; the Relay Console itself is deterministic and works without any key.
