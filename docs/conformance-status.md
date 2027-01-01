# Official Open Agentic Web conformance status

**Last local run:** January 1, 2027, after the Team Pact rebuild  
**Command:** `CONFORMANCE_CHROME="<path to chromium>" npm run conformance`  
**Checker:** `reference/agentic-web/conformance/check_site.mjs` (official Cognizant AI Labs repo)  
**Full outputs:** [`docs/conformance-a.txt`](conformance-a.txt) (Site A), [`docs/conformance-b.txt`](conformance-b.txt) (Site B)

## Result

- **Stage 1 published-file checks: PASS on both sites.** All file, manifest, links, network, CORS, data-only, agent, secret and reference-runtime checks pass.
  - Site A: network `student_agent`, party role `student_pact_agent`, relay protocol `teampact/1`, two local-site actions (`website_read_student_state`, `website_lock_team_pact`).
  - Site B: network `peer_agent`, party role `peer_pact_agent`, relay protocol `teampact/1`, two local-site actions (`website_read_peer_state`, `website_lock_peer_note`).
- **WARN (expected on local HTTP):** `S2 site.https` — local checks use `http://127.0.0.1` and `http://localhost`. The published sites use GitHub Pages HTTPS.
- **INFO:** no Otari key was set, so the checker skipped its live model request; this does not fail Stage 1. Each network has one agent plus two site-action tools; Stage 1 accepts this.
- **Page check: could not run in this VM.** The checker started Chrome Headless Shell, but the container lacks system shared libraries (`libglib-2.0.so.0` and others) and has no root to install them. The official result is therefore reported as **FAIL / incomplete for the page check**, not because the site failed a check. No site check failed.

## What was checked by hand instead

The real two-site flow was run in the preview browser against the rebuilt pages on January 1, 2027:

- The first consent card names the peer origin, lists all 10 shared fields and lists the private fields kept local.
- The log has **0 entries before** the first approval.
- After approval: HTTP 200 reads for the peer manifest, network file, peer agent module and `peer.json`; messages `hello → ready`, `offer → counter`; score **90/100** with one `team_size` open item and a proposed team of 3.
- The second consent card appears before any commit. After approval: `commit → pact` and the local Markdown draft, with the sample-peer note.
- No application console errors occurred during the Relay Console flow.
- The optional BYOK assistant could not boot in the signed preview host because the official runtime fetches its manifest with `credentials: "omit"`; the preview host returns 403 for that uncredentialed request. The Relay Console uses `credentials: "same-origin"` and works. On public static hosting with no sign-in gate, the assistant loads normally.

The Node tests (`npm run check:local`, 30 tests) also cover the protocol, scoring, card sanitizer canaries, origin checks, CORS, 404/403 paths and the two-origin server.

## Live HTTPS check (January 1, 2027)

After pushing commit `35da276` (Site A) and mirror commit `8ef1aaa` (Site B):

- `https://pmg65247.github.io/opencall-relay/agent-manifest.json` returned HTTP 200 with `teampact/1`; `https://pmg65247.github.io/opencall-directory/data/peer.json` returned HTTP 200 with `teampact-peer/1`.
- The live Site A → Site B flow ran in the preview browser: first consent card named `https://pmg65247.github.io/opencall-directory/` with 0 log entries before approval; then HTTP 200 reads for peer manifest, network, peer agent module and `peer.json`; `hello → ready`, `offer → counter`; **90/100** with one `team_size` item and a proposed team of 3; second consent card; `commit → pact`; local Markdown draft with team size 3 and the sample-peer note.
- The live Site B page loads its sample peer card, standing rules, target call with the Jan 11, 2027, 8:00 am PT deadline, and the optional assistant.
- The optional assistant on both live sites reached its normal "needs your AI provider key" state, so the official runtime and page actions loaded on public hosting. A clean reload showed all requests HTTP 200; no application errors occurred in the Relay Console flow. No 403s appeared on the live site; earlier 403s were only the signed preview host blocking the runtime's `credentials: "omit"` manifest fetch.

## Rerun on HTTPS or with a browser

On a machine with Chrome or Chromium:

```bash
# Local two-origin check
npm run serve
CONFORMANCE_CHROME=/path/to/chrome npm run conformance

# Live HTTPS check
node reference/agentic-web/conformance/check_site.mjs https://pmg65247.github.io/opencall-relay/
node reference/agentic-web/conformance/check_site.mjs https://pmg65247.github.io/opencall-directory/
```

Add `CONFORMANCE_OTARI_API_KEY` only if a real model-request check is wanted. Never commit the key.

## Older evidence

Conformance reports from the earlier directory-listing build (December 25, 2026) were removed because the product, protocol, manifests and data changed. They no longer describe this entry.
