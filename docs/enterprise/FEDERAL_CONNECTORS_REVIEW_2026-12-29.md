# Federal connectors review (feat/national-data-service-connectors-final)
**as_of:** 2026-12-29

## Verdict
**Optional free interoperability** — do not block Cloudflare Pages/Worker production.

## Branch files
- `cloudflare/src/federal-connectors.mjs`
- `site/interoperability-context.js` / `interoperability-discoveries.js`
- migrations for flood benchmark + data.gov candidates

## Fit
- Free-tier friendly if read-only and rate-limited
- Not required for Living Lighthouse, state packages, or public-safety directory
- Merge when CI green; otherwise leave on feature branch

Love · Grace · Mercy.
