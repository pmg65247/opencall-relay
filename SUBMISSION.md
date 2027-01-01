# Devpost submission — OpenCall Relay

**Challenge:** Cognizant Open Agentic Web Challenge  
**Entrant:** Pushpit Maggo (solo, 18+, UNC first-year student, North Carolina)  
**Deadline:** January 11, 2027, 8:00 am PT  
**License:** MIT

> **Before you submit:** replace the video placeholder below, check both live URLs, and confirm the deadline and submission fields on the official Devpost page. Do not paste API keys into the form or the video.

## Name

**OpenCall Relay — two student pages, one team pact**

## Tagline

Two static student pages compare a 10-field work card and negotiate a team pact before names or contact details are shared.

## Links

- Live Site A (student page): https://pmg65247.github.io/opencall-relay/
- Live Site B (labeled sample peer page): https://pmg65247.github.io/opencall-directory/
- Source: https://github.com/pmg65247/opencall-relay
- Protocol spec: https://github.com/pmg65247/opencall-relay/blob/main/SPEC.md
- Reusable consent widget: https://pmg65247.github.io/opencall-relay/widget/
- Video: **TODO — add the public YouTube URL after recording** (under 2 minutes)

## Inspiration

I am a first-year student at UNC trying to enter the Cognizant Open Agentic Web Challenge. I have a project idea and about 15 focus hours a week, but I need a teammate who can cover design and research. The usual path is a public post, a form, or a group chat. That path asks for a name, school and contact handle before either side knows whether the match makes sense.

I wanted the first conversation about a team to happen between two pages, not between two inboxes. Each page should publish its own rules and agent. The student should see exactly what leaves the page, get a counter-offer in plain words, and approve again before a draft is built.

That is the flip of the usual agentic website. Most sites add a chat box that answers one visitor. Here Site B publishes a deterministic agent as static files, and Site A's agent fetches and calls it after consent. The site is the agent.

## What it does

1. On Site A, the visitor builds a 10-field work card: adult yes/no, student yes/no, region, work modes, themes, skills they bring, skills they need, role, weekly hours and team size. Names, school, email, GitHub/Discord handles, private notes and API keys cannot enter the card.
2. A first consent card names the peer origin and lists all 10 shared fields and every private field that stays local. Declining makes zero requests.
3. After approval, Site A reads the peer page's `agent-manifest.json`, declared network file, peer agent module and `data/peer.json` over HTTP with CORS. The peer agent code is fetched from Site B, not copied into Site A.
4. The agents exchange `hello → ready`, then `offer → counter`. The peer agent reads only the 10 fields, applies the rules its page publishes, scores fit out of 100, lists conflicts, and returns a counter-offer with team size, roles, hours and draft milestones.
5. With the default card, team size 4 meets the peer limit of 3. The reply scores **90/100**, marks `team_size` as one open item, and proposes a team of 3. A team of 3 scores 100/100 with no conflicts.
6. A second consent card explains the draft, the one `commit` message and what stays local. On approval, Site A sends `commit → pact` and writes the Markdown draft in this browser. The visitor can copy or download it.

Nothing is emailed, posted, or submitted to any organizer. No model key is needed for the Relay Console.

## How we built it

- **Static sites only.** HTML, CSS and browser ES modules. No server, database, account or paid service.
- **Official Open Agentic Web files on both sites.** Manifest, resolved network built by the official builder, browser runtime, optional BYOK assistant, discovery files and action bridge.
- **A small written protocol, `teampact/1`.** It defines the message envelope, three message pairs, a fixed 10-field card, hard limits, deterministic scoring, conflict codes, counter-offer shape, pact shape and the two consent gates. The full spec is in `SPEC.md`.
- **Peer loading as the spec intends.** Site A imports the peer module from Site B's origin over HTTP after consent. Messages run in the caller's browser. There is no hidden backend.
- **A reusable consent widget.** `widget/opencall-relay-consent.js` and its CSS are imported by Site A and published as a standalone demo for other static sites. It makes no network call and resolves only after a choice.
- **Official network + optional BYOK assistant.** Each site declares a spec-shaped network and two local-page actions. The assistants can read page facts and lock a local draft or note after browser confirmation. They cannot contact the other site, send email or submit anything.

### The protocol in one table

| Message | Reply | What changes |
| --- | --- | --- |
| `hello` | `ready` | Peer label, sample note, target call, allowed fields and disclosure |
| `offer` | `counter` | Card, planning date → score, reasons, conflicts, counter-offer, milestones |
| `commit` | `pact` | Card, planning date → local draft with call links, roles, hours, milestones, clauses |

### Scoring

Base 30, shared themes 0–15, two-way skill complement 0–30, weekly hours 0–12, role 0–8, team size 0–5, minus 5 per conflict. Hard refusals stop before scoring: adult, student-only (if the peer sets it), shared work mode, and deadline not passed.

## Design decisions

- **Consent is a data boundary, not a dialog at the end.** The card lists the exact shared fields before any fetch. The peer agent keeps only the allowlisted fields; extra private fields are dropped and never echoed. Tests inject private canary values and assert they do not appear in the reply.
- **The peer can say no or counter.** A team size over the peer's limit is not hidden or silently reduced. It becomes a visible open item and a counter-offer. The student can accept it or change the card and ask again.
- **A short runway is a warning, not a refusal.** A planning date close to the deadline adds a `too_close` conflict and still lets the student see the counter-offer.
- **The honest limits are in the product, not only the README.** The peer page says "not a real student" in the hero, the card, the data file, the peer reply and the pact. The UI says the peer owner has not confirmed this specific pact. The live log shows messages running in the tab.
- **The demo works with no key.** The Relay Console is deterministic. The optional assistant follows the official BYOK model and is not required for the flow.

## Judging criteria

- **Technological Implementation.** Both sites publish valid spec manifests and resolved networks; the peer agent is a portable ES module fetched cross-origin after consent; the protocol, scoring, hard limits and card sanitizer have reference code and 30 Node tests; the two-origin local server test checks CORS, origin checks and 404/403 paths.
- **Design.** The page leads with one plain promise, shows the exact card payload, uses two simple consent cards, explains every score and conflict in ordinary words, and shows the live trace and raw files. The peer page labels itself as sample data at every level.
- **Potential Impact.** Student team formation is a real, recurring problem. The pattern extends to any pair of static pages that want to compare fit before sharing contacts: project partners, study groups, local clubs, open-source maintainers. The protocol and widget are MIT licensed and reusable.
- **Quality of the Idea.** It flips the sponsor's product from "add a chat box" to "publish an agent another page can call". It uses the peer-loading model for a concrete negotiation, with a counter-offer and two consent gates, rather than ranking a list of links.

## Challenges

- **Keeping the sample honest without making the demo weak.** I wanted a real peer agent with real rules and a real counter-offer, but I do not have a real teammate who agreed to publish a page. The answer was a clearly labeled sample peer page, a real target call, and a draft pact that says its owner has not confirmed. Pushpit is the only real user.
- **Making cross-origin loading work on static hosting.** Site A checks that the peer module, network and data stay on the peer's declared origin. It fetches them only after the first consent card. No credentials go to another origin.
- **Keeping private fields out at every layer.** The card builder, the peer sanitizer and tests each enforce the 10-field allowlist. Canary tests inject names, emails, schools and fake API keys and assert they never appear in a counter or pact.
- **Avoiding a crowded "contest directory" idea.** A list of open calls or a deadline tracker is easy to build and already crowded in this challenge. Team formation before contact is narrower, more human, and uses the two-site link for a real negotiation.
- **Preview-host auth vs. the optional runtime.** The official runtime fetches its manifest with `credentials: "omit"`, which the signed preview host rejects. The Relay Console uses `credentials: "same-origin"` and works. On a public static host with no sign-in gate, the optional assistant loads normally.

## Accomplishments

- A working two-site flow with a real counter-offer: default card **90/100**, proposed team **3**, one open item; team of 3 scores **100/100**.
- A written protocol (`teampact/1`) with a reference implementation and tests for each rule.
- Two consent gates: zero requests before the first approval, no commit or draft before the second.
- 30 passing Node tests and a passing data check.
- Official spec files on both sites, rebuilt with the official builder.
- A reusable consent widget with its own demo page and guide.
- A live log and raw public files that let a judge inspect every HTTP read and message.
- A target call checked against the official page on December 25, 2026, with the exact deadline and links.

## What we learned

- A clear consent boundary changes the design, not just the copy. It forced the card to be small and made the flow easier to explain.
- A counter-offer is more useful than a score. The team-size conflict shows the peer's limit in plain words and gives the student a next step.
- Honesty can be a feature. Labeling the peer as sample data and saying the owner has not confirmed made the draft more trustworthy, not less.
- Browser checks are for layout and behavior; Node tests are for rules and privacy invariants. The private-field canary tests are the ones I trust most.

## What's next

- Swap in a real teammate page with that person's own rules and confirmation step, then test whether the protocol reads clearly to someone who did not write it.
- Add a second real peer page and a way to ask two or three peers in one sitting, still with one consent card per origin.
- Publish the consent widget and `teampact/1` for other static sites, and collect one independent implementation.
- Keep the target call facts fresh and link every deadline to the official page.

## Try it

1. Open **Site A**: https://pmg65247.github.io/opencall-relay/ (or `http://127.0.0.1:8080/` after `npm run serve`).
2. Keep the default work card and click **Ask the peer page**.
3. On the first consent card, check the origin, shared fields and kept-local fields. Click **Allow this ask**.
4. Show the **90/100** counter-offer, the `team_size` open item and the proposed team of 3.
5. Click **Review the pact draft**, read the second consent card, and click **Approve and build the pact**.
6. Copy or download the Markdown. Confirm that nothing was sent or posted.
7. Change team size to 3 and ask again to see **100/100** with no open items. Choose **Jan 7 test** to see the `too_close` warning.

## Submission checklist

- [x] Site A is public and loads with CORS: https://pmg65247.github.io/opencall-relay/
- [x] Site B is public and loads with CORS: https://pmg65247.github.io/opencall-directory/
- [x] Live flow checked after the Team Pact push in a real browser on January 1, 2027 (see `docs/conformance-status.md`)
- [ ] Video recorded (under 2 minutes, public on YouTube, entrant explains the work)
- [ ] Video URL added here and on Devpost
- [ ] Devpost form filled: description, screenshots, live URL, repo, optional tools
- [ ] Official rules and deadline rechecked on Jan 11 before 8:00 am PT

**Screenshots to upload:** `screenshots/01-student-home.png`, `02-consent-card.png`, `03-counter-offer.png`, `04-pact-consent.png`, `05-team-pact.png`, `06-manifests-and-log.png`, `07-peer-page.png`, `08-peer-card.png`.
