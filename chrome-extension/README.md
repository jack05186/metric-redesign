# MetricVault — Chrome Extension

Quick-access SEO intelligence everywhere you browse.

## What it does

- **Click the extension icon** on any webpage → popup shows that domain's Authority score, monthly visits, top 5 keywords, top 3 backlinks, tech stack, and AI visibility — in under 2 seconds.
- **SERP overlay**: on google.com/search and bing.com/search, adds a small MetricVault badge next to every result showing the domain's authority score. Hover for visits. Click to open the full MetricVault report.

## Files in this directory

```
chrome-extension/
├── manifest.json       Manifest V3 config
├── popup.html          Extension popup (360×480)
├── popup.js            Popup logic (tab detection, API fetch, render)
├── content.js          SERP overlay injected on Google/Bing
├── content.css         Badge styles
├── background.js       Service worker (cache cleanup)
├── icons/              16/32/48/128 px PNGs (generated)
└── README.md           This file
```

## Local testing (no Chrome Web Store needed)

1. Open Chrome → `chrome://extensions/`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked**
4. Select this `chrome-extension/` directory
5. The MetricVault icon should appear in your toolbar. Click it on any page to test.
6. To test the SERP overlay, go to `google.com/search?q=running+shoes` — you should see small MetricVault badges next to organic results.

## Submitting to the Chrome Web Store

**Prerequisites:**
- A Chrome Web Store developer account (one-time $5 fee)
  Sign up at: https://chrome.google.com/webstore/devconsole/

**Submission:**

1. **Zip the extension**:
   ```bash
   cd chrome-extension
   zip -r ../metricvault-extension.zip . -x "README.md"
   ```
2. Open https://chrome.google.com/webstore/devconsole/
3. Click **New item** → upload the `metricvault-extension.zip`
4. Fill in the store listing:
   - **Name**: MetricVault — Instant SEO Intelligence
   - **Summary (132 char max)**: "One-click SEO intelligence for any URL. See authority, traffic, keywords, and AI visibility instantly."
   - **Description**: see `store-listing.md` (below)
   - **Category**: Developer Tools or Productivity
   - **Language**: English
   - **Primary purpose**: "Provides on-demand SEO + competitive intelligence for any domain the user visits, plus an optional overlay on Google search results."
5. Upload screenshots (1280×800 or 640×400):
   - Screenshot 1: extension popup on a real domain
   - Screenshot 2: SERP overlay on Google
   - Screenshot 3: full MetricVault dashboard it links to
6. **Privacy** section:
   - Host permissions justification: "To fetch SEO data for domains the user is viewing. No data is collected about the user or sent anywhere other than metricvaultai.com."
   - `activeTab` justification: "To read the current tab's domain for the quickview."
   - `storage` justification: "To cache SEO responses for 1 hour, reducing API load."
   - No data collected: confirm "No"
7. Submit for review. Google typically approves extensions within 1–3 days.

## Store listing description (paste into the form)

```
Get instant SEO intelligence for any URL you visit — no browsing away from your current task.

WHAT YOU GET (click the icon):
• Authority score (0–100)
• Estimated monthly visits
• Top 5 ranking keywords with positions and volumes
• Top 3 backlinks with domain authority
• Tech stack breakdown
• AI visibility score (how the domain appears in ChatGPT / Gemini / Perplexity)
• One-click deep link to full MetricVault report

GOOGLE SEARCH OVERLAY:
On google.com and bing.com results, each organic listing gets a small MetricVault badge showing that domain's authority score at a glance. Click to open the full report.

WHO IT'S FOR:
• SEO professionals doing competitive research
• Agencies pitching client work
• Marketers evaluating partner domains
• Founders auditing their own site and competitors

PRIVACY:
MetricVault does not track you, your browsing history, or any personal data. The only network requests are to metricvaultai.com to fetch public SEO data for the domain you're viewing. Cached locally for 1 hour.

Requires a free MetricVault account for full reports. The popup works without an account (limited quota).
```

## Permissions explained (for reviewers)

| Permission | Why |
|---|---|
| `activeTab` | Read the URL of the currently-active tab to show its SEO data |
| `storage` | Cache API responses for 1 hour to reduce server load |
| `host_permissions: metricvaultai.com` | Fetch data from our API |
| `host_permissions: google.com, bing.com` | Run the SERP overlay content script on search result pages |

## Development notes

- Manifest V3 (required — V2 is deprecated)
- Service worker is minimal (just cache cleanup); no long-running background state
- API calls hit `https://metricvaultai.com/api/extension/quickview` with `X-Extension-Version` header for future routing
- Icons generated via PIL with a purple→pink gradient and white M
- CSS is scoped to `.mv-serp-badge` to avoid conflicts with Google's CSS
- Content script observes DOM mutations so badges render on "load more results" too

## Updating the extension

1. Bump `"version"` in `manifest.json` (e.g., `1.0.0` → `1.0.1`)
2. Zip the folder again
3. Chrome Web Store → dashboard → metricvault → Package → upload new zip
4. Submit for re-review
