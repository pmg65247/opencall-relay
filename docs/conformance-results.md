# Local conformance check — results

**Run date:** December 25, 2026  
**Official checker:** `reference/agentic-web/conformance/check_site.mjs` from `cognizant-ai-labs/agentic-web` at commit `2775370`  
**Command shape:** `node reference/agentic-web/conformance/check_site.mjs <url> --local-site --chrome <chrome wrapper>` (run through `npm run conformance`)

Both local sites were served by `scripts/serve.mjs`:

- Site A (student): `http://127.0.0.1:8080/`
- Site B (directory): `http://localhost:8081/`

The official checker ran its **page check** as well as its file checks. No real Otari key was set, so the checker used its scripted model to drive the page and skipped the live model request.

## Summary

| Site | Result | PASS | WARN | INFO | FAIL | Full output |
| --- | --- | --- | --- | --- | --- | --- |
| Site A (student) | **PASS** | 26 | 1 | 1 | 0 | [conformance-a.txt](conformance-a.txt) |
| Site B (directory) | **PASS** | 26 | 1 | 1 | 0 | [conformance-b.txt](conformance-b.txt) |

Both runs printed:

> `Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (no key was set), so it didn't confirm that a real model accepts the page's requests.`

## The one warning (same on both sites)

- **`S2 site.https` — Uses http on this computer, which is fine for testing. The published site must use https.**  
  Expected for a loopback test. GitHub Pages and the other static hosts provide HTTPS in production.

## The one info line (same on both sites)

- **`P2 page.model` — The check skipped the real model request (no key was set).**  
  This is not a pass claim for the model path. The scripted page check did verify page startup, grounded action calls, the irreversible-action confirmation, and key routing. Test the optional BYOK chat manually with a real key before relying on it.

## Page check details that passed

For both sites the checker opened the page, typed a stand-in key in the model settings, sent its test prompts, and observed the scripted model call the grounded read action and the irreversible write action. It refused the confirmation dialog to test that the page asks first. The relevant checks:

| Check | Site A | Site B |
| --- | --- | --- |
| `P1 page.runs` | PASS — 5 model requests, `website_read_student_state` called | PASS — 5 model requests, `website_read_directory_state` called |
| `P3 page.grounded` | PASS | PASS |
| `P4 page.asks` | PASS — `website_lock_application_pack` asked first | PASS — `website_lock_shortlist_reminder` asked first |
| `P5 page.partner` | PASS — no partner | PASS — no partner |
| `P6 page.key` | PASS — stand-in key went only to the model router | PASS — stand-in key went only to the model router |

File checks include the published manifest, CORS header, network name/front man/HOCON shape, router, peer policy, `links.json`, network file CORS and parsing, resolved data, agent list, front agent, instructions, tool references, groundings, private-context rules, no coded tools, and no API key in the public files (`F1 files.secrets`). All passed.

The checker's `N5` note says the network has one agent and Stage 1 accepts that; the two-agent, two-origin negotiation is implemented by the separate OpenCall Relay protocol and is exercised by the Playwright walkthrough and the Node tests, not by the single-network chat. This is stated so the scope of the conformance PASS is clear.

## Reproduce

```bash
# From the repo root
git clone https://github.com/cognizant-ai-labs/agentic-web reference/agentic-web
npm install
npm run conformance
```

On this build machine, Chromium needed a small wrapper to set library and font paths. That wrapper is specific to this container and is not part of the project. On a normal desktop, install Chrome or run `npx playwright install chromium` and pass its path with `CONFORMANCE_CHROME` if needed:

```bash
CONFORMANCE_CHROME=/path/to/chrome npm run conformance
```

To run only the scripted model check (the same result without a real key), add `-- --scripted-only`:

```bash
npm run conformance -- --scripted-only
```

After deployment, rerun the same checker with your production URLs and **without** `--local-site`:

```bash
node reference/agentic-web/conformance/check_site.mjs https://pmg65247.github.io/opencall-relay/
node reference/agentic-web/conformance/check_site.mjs https://pmg65247.github.io/opencall-directory/
```

Then set `CONFORMANCE_OTARI_API_KEY` in your own shell (never commit it) if you want the checker to test a real model request.

## Not covered by this check

- A real LLM reply from Otari or OpenRouter (`P2` skipped, no key).
- Production HTTPS and production cross-origin headers (sites were not deployed when this check ran; they went live on GitHub Pages on January 1, 2027).
- The custom two-origin Relay Console flow. That flow is covered by `npm test` and the Playwright walkthrough (`screenshots/walkthrough.json`: 22/22 checks, 0 console errors).
