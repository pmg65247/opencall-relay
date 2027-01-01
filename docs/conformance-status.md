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
