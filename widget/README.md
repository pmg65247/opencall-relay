# OpenCall Relay consent widget

A small, dependency-free ES module for static agent sites. It gives you two pieces:

1. **Consent card** — a plain-language permission step. It resolves only after the visitor chooses **Approve** or **Decline**.
2. **Raw public-file reader** — shows the exact JSON a site loaded, using `textContent` so file contents cannot inject HTML.

Live demo (after GitHub Pages deployment): `https://pmg65247.github.io/opencall-relay/widget/`

The files are:

- `opencall-relay-consent.js` — no imports, no build step, no network calls.
- `opencall-relay-consent.css` — scoped `.relay-widget-*` classes, plus a mobile layout.
- `index.html` — standalone demo page.
- `package.json` — package metadata for copying or publishing.

## Drop it into a static site

Copy the two files into your site, for example `vendor/opencall-relay-consent.js` and `vendor/opencall-relay-consent.css`.

```html
<link rel="stylesheet" href="./vendor/opencall-relay-consent.css">
<div id="consent-host"></div>
<div id="manifest-host"></div>

<script type="module">
  import { mountConsentCard, mountManifestViewer } from "./vendor/opencall-relay-consent.js";

  const choice = await mountConsentCard(document.querySelector("#consent-host"), {
    title: "Let this agent contact the directory?",
    destination: "https://directory.example/",
    purpose: "Read the directory's public files and ask which calls fit my card.",
    sharedFields: ["Age band 18–19", "Region: US-NC", "Themes: AI agents, Voice AI"],
    keptLocal: ["Name", "Email", "API keys", "Messages to other sites"],
    approveLabel: "Approve this lookup",
    declineLabel: "Not now",
  });

  if (choice === "allow") {
    // Only now fetch the directory, send the card, or build the pack.
  }
</script>
```

### `mountConsentCard(container, options)`

Returns a Promise that resolves to `"allow"` or `"decline"`. It never sends a request and never builds a payload. **Your code must wait for `"allow"` before it acts.**

| Option | Purpose |
| --- | --- |
| `headingId` | ID for the heading. Keep it unique if you mount more than one card. Default `relay-consent-title`. |
| `step` | Small pill in the top corner, for example `Step 1 of 2`. |
| `kicker` | Top label. Default `Your permission`. |
| `title` | Main question. |
| `destination` | The site or place that will receive data. Shown in a code-style row. |
| `purpose` | One or two plain sentences about what happens next. |
| `sharedFields` | Array of strings: what leaves this page. |
| `keptLocal` | Array of strings: what stays on this device. |
| `items` / `itemsTitle` | Optional list of calls or actions included in this step. |
| `note` | Small print below the lists. |
| `approveLabel` / `declineLabel` | Button text. |

The card takes focus on its heading, so a stray Enter does not approve. Both buttons disable after a choice. It does not collect data, set cookies, or call `fetch`.

### `mountManifestViewer(container, options)`

Shows a raw public file with a small header.

| Option | Purpose |
| --- | --- |
| `title` | Name of the file, for example `Directory manifest`. |
| `meta` | Short status line, for example `HTTP 200 · 2,421 bytes`. |
| `href` | Optional link to open the original file in a new tab. |
| `raw` | Exact file text. Written with `textContent`. |

## Use it safely

- Treat the card as an interface helper, not a security boundary. A hostile page can change its own code. The trust comes from the code you ship and the browser origin rules.
- Fetch public files only after **Approve**. Use `mode: "cors"` and `credentials: "same-origin"` when the other site is on another origin. `same-origin` sends no cookies to a different origin.
- Keep API keys out of any card, manifest, log or message. The BYOK model key belongs only in the model settings of the official runtime.
- List the fields that leave the page in `sharedFields`. If you add a field to the payload, add it to the card too.
- Test with keyboard only, a narrow phone screen, and the browser console open.

## License and credits

MIT. Copyright 2026 Pushpit Maggo. The card was built for [OpenCall Relay](../README.md); the same files are imported by Site A and available here for other teams.
