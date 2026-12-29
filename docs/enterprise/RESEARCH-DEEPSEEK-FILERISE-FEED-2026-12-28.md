# Research: DeepSeek V4.1 Flash, FileRise v3.52, and feed patterns — 2026-12-28

Research-and-apply pass for i-CARE GODFirst Edition
(ATphobia22/i-CARE-GODFirst-USA, Cloudflare Free: Pages + Worker
`tri-state-grants-api` v2.4.0 + D1). Companion docs:
[CLOUDFLARE-VERIFIED-2026-12-28.md](CLOUDFLARE-VERIFIED-2026-12-28.md),
[GODFIRST-AI-GUARDRAILS.md](GODFIRST-AI-GUARDRAILS.md),
[FILE-OPERATIONS-SECURITY-REFERENCE.md](FILE-OPERATIONS-SECURITY-REFERENCE.md).

Standing rules honored throughout: $0 / free tier only, no payment
method, R2 and Zero Trust Access stay off, no secrets set, faith is the
charter and never a service gate, `eligibility_verified: false`,
missing data is UNAVAILABLE, human decision remains final.

## 1. DeepSeek V4.1 Flash 1214 — evaluated, REJECTED for the free platform

- Model: `@cf/deepseek-ai/deepseek-v4.1-flash-1214`, multimodal MoE,
  vision + reasoning + parallel tool calling, 1M-token context,
  launched on Workers AI 2026-12-14; the 1017 ID aliases to 1214 on
  2026-12-28. [1]
- Pricing: $0.300/M input tokens, $0.006/M cached input, $1.200/M
  output (27,273 / 545 / 109,091 neurons per M). [1][2]
- **Requires the Workers Paid plan or prepaid AI Gateway credits**;
  default rate limit 20 requests/minute (50 with prepaid credits). [1]
- Decision: **not used.** i-CARE is a zero-dollar platform; a paid-only
  model would break that commitment and require a payment method
  Anthony has declined. Capability does not override the charter.
  Revisit only if Anthony explicitly approves a paid plan.

## 2. Workers AI Free — adopted, with guardrails

Verified on Cloudflare's pricing page (updated 2026-12-23, read
2026-12-28): [2]

- Free allocation: **10,000 Neurons/day** on Workers Free and Paid,
  resetting **00:00 UTC**. On Workers Free, exceeding the allocation
  makes further operations **fail with an error — it does not bill**.
  Paid overage is $0.011/1,000 Neurons (not applicable here).
- Cheap free-allocation models: `@cf/meta/llama-3.2-1b-instruct`
  (2,457 neurons/M input, 18,252/M output) and
  `@cf/meta/llama-3.1-8b-instruct-fp8-fast` (4,119 / 34,868). [2]

### Applied: steward help routing endpoint

`POST /api/steward/help` (alias `/v1/steward/help`), `GET` for
capabilities, in `cloudflare/src/steward-help.mjs`, wired in
`cloudflare/src/index.mjs`, `ai` binding + `STEWARD_HELP_LIMITER`
(20/min) in `cloudflare/wrangler.jsonc`. Deploys through the existing
Workers Builds Git integration (single deployer; Actions stays
verify-only).

Guardrails implemented in code, per GODFIRST-AI-GUARDRAILS.md:

- **Classification/help routing only.** The model picks one category
  from a fixed taxonomy (find_grants, beacons_help, crisis_support,
  deadlines_dates, eligibility_question, submit_correction,
  documents_files, how_it_works, other). Guidance text is canned;
  raw AI output is never returned.
- **No eligibility determinations**, no invented deadlines/amounts;
  every response carries `eligibility_verified: false`,
  `evidence_label: "DERIVED"`, `human_decision_final: true`.
- **Beneficiary protections:** 800-char question cap, 4 KB body cap,
  personal-identifier (SSN-pattern) rejection, nothing stored or
  logged, `cache-control: no-store`.
- **Neuron budget guard in code:** per-request estimate from published
  rates (a capped request estimates <10 neurons), per-isolate daily
  estimate capped at 8,000 of the 10,000 free allocation (estimate is
  DERIVED, not authoritative across isolates; Cloudflare's hard free
  cap is the backstop and errors rather than bills).
- **Hash/cache gate:** SHA-256 of the normalized question; identical
  questions within 1 hour are answered from cache without spending
  neurons.
- **Fail-open fallback:** missing binding, rate limit, budget guard,
  model error/over-quota, or AI output outside the taxonomy all fall
  back to a static keyword (TF-IDF-style) classifier, labeled
  `ai.model: "UNAVAILABLE"` / `fallback: "static_keyword_classifier"`.
  Help never blocks on AI.
- **Explicitly not DeepSeek:** a test asserts the model ID never
  contains "deepseek".

Local tests (`cloudflare/tests/steward-help.test.mjs`, 9 tests) use a
**mock AI binding — a mock proves handler logic only**, not the live
model. Live verification is the deployed-endpoint check below.

## 3. FileRise v3.52.0 — patterns adopted, product not deployed

FileRise is a self-hosted PHP/Docker file manager (MIT core) with
granular ACLs, upload-only file requests, expiring/password shares,
encryption at rest, and optional ClamAV. v3.52.0 (2026-12-27/28)
improved input validation and authorization consistency across file
operations, storage/shared-content access controls, and archive/
transfer permission checks. [3] Full adoption requirements are in
FILE-OPERATIONS-SECURITY-REFERENCE.md (landed earlier in this pass).

Decision unchanged: **do not deploy FileRise** — a second PHP/Docker
runtime and storage boundary contradicts the Cloudflare-Free,
single-record-of-truth architecture, and R2 stays off (no payment).

### Applied: submission document-metadata hardening

Community submissions currently carry no file fields, so the safe win
is validation-before-storage, implemented in
`cloudflare/src/document-validation.mjs` and exposed as
`POST /api/steward/document-metadata/validate` (validation only —
stores nothing, accepts no file bytes, creates no shares):

- Filename: 1–180 chars, no path separators/control chars/`..`, no
  leading/trailing spaces or dots, no reserved names, no hidden
  executable extension (`invoice.exe.pdf` rejected).
- Type: extension allowlist (pdf/txt/md/csv/json/png/jpg/jpeg) with
  matching content-type required.
- Size: integer 1 byte–10 MiB metadata cap; optional SHA-256 must be
  64 hex.
- Expiring-share concept enforced in validation: any future share
  must expire within 30 days; unbounded shares are rejected now,
  before storage ever exists.
- Authorization consistency: `authorizeDocumentOperation()` checks
  required permissions for every operation (list/preview/download/
  upload/rename/move/copy/delete/archive/share/revoke) — the
  FileRise v3.52 lesson that authorization must not live only in UI.

## 4. Feed patterns reviewed — noted, not adopted

- **Federated credential bindings / `cf init --from-worker`:** useful
  future tooling; no change needed while Workers Builds is the single
  deployer and secrets remain Anthony-only.
- **Agents SDK / Pi-style agent loops:** not adopted for production.
  An autonomous agent loop conflicts with "human authority remains
  final" for consequential actions; the bounded classifier above is
  the deliberate ceiling for now.
- **Staaash / KeptBox / Syncthing permission patterns:** consistent
  with the FileRise lessons (least-privilege per-folder ACLs,
  expiring shares, upload-only requests). Recorded as requirements
  for any future document feature; no new storage introduced.
- **Secret scanning + push protection:** already enabled on the repo
  (verified in the 2026-12-25/26 lockdown sweeps); keep on. No secret
  values appear in this document or the new code.

## 5. Verification record

- Local (new code only, mock AI labeled as logic-only): 9/9 tests in
  `cloudflare/tests/steward-help.test.mjs`; `node --check` clean for
  the new modules and `index.mjs`.
- Live, after Workers Builds deploy of this commit: `/readyz`
  `warnings: []`, `GET /api/steward/help`, a `POST` classification,
  and the document-metadata validator are checked from outside; the
  observed responses (including whether `ai.used` was true or the
  static fallback answered) are reported in the pass report. If the
  AI binding or deploy fails, the endpoint remains fail-open with
  `ai.model: "UNAVAILABLE"` and that is reported, not hidden.
- Main-branch checks must be green before this pass is called done.

## Citations

[1] Cloudflare changelog, "DeepSeek V4.1 Flash 1214 now available on
Workers AI" (2026-12-14):
https://developers.cloudflare.com/changelog/post/2026-12-14-deepseek-v4.1-flash-1214-workers-ai/

[2] Cloudflare Workers AI pricing (updated 2026-12-23):
https://developers.cloudflare.com/workers-ai/platform/pricing/

[3] FileRise changelog / v3.52.0 release (2026-12-27):
https://filerise.net/changelog.php and
https://github.com/error311/FileRise/releases/tag/v3.52.0
