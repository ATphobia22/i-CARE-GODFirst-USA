# Open Referral HSDS vocabulary mapping

Alignment target: Open Referral Human Services Data Specification
(HSDS 3.x, docs.openreferral.org) — shared vocabulary for
organizations, services, locations, and accessibility so agencies and
nonprofits can exchange data without inventing formats. This is a
mapping document, not a claim of HSDS certification; our published
data keeps its own license and provenance labels.

| i-CARE record | HSDS object | Notes |
|---|---|---|
| Beacon / source organization | `organization` | name, description, url, verification status as extension |
| Program / pathway / service offered | `service` | eligibility, fees, documents, application process |
| Place a service is offered | `location` | address only when publicly published; state-level summaries stay unlocated, never guessed |
| Service at a specific site | `service_at_location` | location-specific hours/contacts — prevents wrong-location errors |
| Phone / 211 / crisis lines | `phone` | number, type, language |
| Languages offered | `language` | UNAVAILABLE when not evidenced |
| Accessibility features | `accessibility` | UNAVAILABLE when not evidenced |
| Service area (state/county/township/city) | `service_area` | Census GEOID hierarchy from the geography registry |
| Schedule / hours | `schedule` | confirm with provider; never invented |
| Required documents | `required_document` | criteria library checklists |
| Cost / match | `fee` (extension note) | match/cost-share explained in plain language |

Rules carried over: HSDS does not define taxonomy or referral
workflow — our Love/Grace/Mercy pillar and category taxonomy overlay
it. Verification level (listed/connected/human-verified) and
`eligibility_verified: false` travel with every exported record.
Fields without evidence export as UNAVAILABLE/absent, never filled.
