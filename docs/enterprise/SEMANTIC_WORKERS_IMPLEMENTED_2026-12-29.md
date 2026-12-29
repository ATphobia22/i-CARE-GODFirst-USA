# Semantic Workers Implemented — Love · Mercy · Amazing Grace
**as_of:** 2026-12-29  
**cost:** Free on Cloudflare Workers (no paid LLM API)

## Routes
- `GET|POST /api/reason/love?q=`
- `GET|POST /api/reason/mercy?q=`
- `GET|POST /api/reason/grace?q=`
- Same under `/v1/reason/...`

## Behavior
1. **Route** by pillar path
2. **Retrieve** from in-worker verified graph (SNAP, LIHEAP, SSA, 211, grants, lighthouses, care, harbor, public safety)
3. **Reason** with token scoring + pillar prior
4. **Reflect** honesty flags (no eligibility, no belief gate, no invented programs)
5. **Crisis override** → always surface 911 · 988 · 211

## Files
- `cloudflare/src/semantic-reason.mjs`
- `cloudflare/src/index.mjs` (wired)

## Sources expansion
- Script: `scripts/national/expand_public_safety_into_sources.py --all`
- Merges EMS / fire marshal / state police from national directory into each `sources.json` as `listed`

Love · Grace · Mercy.
