# MetricVault smoke tests

One-file Node regression harness that fires every tool against a live
MetricVault deployment and verifies each one returns a usable payload.

## Why this exists

Earlier this month we discovered 17 tools that looked "working" to users
(the button clicked, the spinner showed) but silently threw ReferenceError
inside the renderer and never displayed data. Same class of bug: scope
issue in a JS closure. `smoke.mjs` catches that class of bug by actually
hitting each endpoint and inspecting the response.

## Running

```bash
# full suite against production
BASE_URL=https://metricvaultai.com node tests/smoke.mjs

# filtered — just a few tools
BASE_URL=https://metricvaultai.com node tests/smoke.mjs --tools=audience_overlap,tech_stack

# more aggressive — 8 parallel workers, 90s timeout per call
BASE_URL=https://metricvaultai.com node tests/smoke.mjs --concurrency=8 --timeout-ms=90000

# against a Cloudflare Pages preview
BASE_URL=https://preview-abc123.metricvaultai.pages.dev node tests/smoke.mjs
```

Exit codes: `0` = all passed · `1` = one or more failed · `2` = config error.

## Adding a new tool

Drop a new entry into the `CASES` array in `smoke.mjs`:

```js
{ kind: 'ai', tool: 'my_new_tool', query: 'test input', required: ['coreField'], minLen: { items: 3 } }
```

- `kind: 'ai'` → hits `/api/premium-ai` with `{type, query}`
- `kind: 'tool'` → hits `/api/tools` with `{type, url}`
- `required` → list of fields (dotted paths like `demographics.age` are fine)
  that must be present in the response
- `minLen` → optional `{ fieldPath: minCount }` for arrays

## Integrating with CI

Add to `.github/workflows/deploy.yml` as a post-deploy step:

```yaml
- name: Smoke test
  run: node tests/smoke.mjs
  env:
    BASE_URL: https://metricvaultai.com
```

If the smoke test fails, the deploy workflow fails — and you'll know
within 2 minutes of pushing, not 2 days later when a user reports it.
