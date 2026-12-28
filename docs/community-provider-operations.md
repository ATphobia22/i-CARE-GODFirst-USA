# Community Provider Directory Operations

## Latest published national snapshot

The latest completed source refresh on 2026-12-28 published the following source-backed coverage:

| Dataset | Published records | Interpretation |
|---|---:|---|
| All provider and referral records | 43,358 | Combined source records, not 43,358 independently verified service providers |
| Public library outlets | 17,533 | IMLS Public Libraries Survey FY2024 |
| HRSA health-center service delivery sites | 18,220 | HRSA national service-delivery and look-alike site file |
| HUD public housing authorities | 3,774 | Public housing agency locations |
| American Job Centers | 2,130 | CareerOneStop national center workbook |
| Local workforce development boards | 518 | CareerOneStop local board workbook |
| Indiana Community Action locations | 103 | Indiana directory contacts; current program intake must be confirmed |
| NCAP local Community Action locations | 920 | 920 of 961 locator records observed (95.73%); source completeness is not service coverage |
| ACF state/territory CSBG program contacts | 56 | State/territory escalation route, not local intake |
| NASCSP state directory contacts | 56 | Statewide directory links |
| NCAP state associations | 48 | Statewide network associations, not local offices |
| Census ZIP-area centroids | 33,791 | ZCTA approximations, not exact USPS ZIP delivery boundaries |

The published manifest reports source records across 56 U.S. jurisdictions, with no jurisdiction omitted from the current source-coverage index. The shard set also retains any additional source jurisdictions published by the underlying datasets. A count of records or jurisdiction coverage must never be presented as proof that a service is open, that a person qualifies, or that a provider serves every ZIP in that geography.

## Contact and service verification contract

- `SOURCE_DATASET_MATCH` means a record was included in the cited dataset; it does not verify the organization independently.
- `NOT_INDEPENDENTLY_CONFIRMED` is the platform's default contact verification status. The NCAP adapter may retain the more specific legacy label `PUBLISHED_BY_NCAP_NOT_INDEPENDENTLY_CONFIRMED` for older published snapshots; both mean that i-CARE has not independently confirmed the displayed contact.
- `UNKNOWN` is the default for live availability and capacity.
- `NOT_ASSESSED` is the default for individual eligibility.
- A source's presence in a nearby-radius search does not establish that it serves the requested ZIP. Only explicit service-area records are eligible for county/state referral matching; source records without service boundaries remain distance or exact-ZIP matches.
- Census ZCTAs approximate postal ZIP geography. Distances are straight-line estimates, not travel times or directions.

The public interface displays these distinctions and advises residents to contact the organization before travelling. Never infer intake status, program eligibility, capacity, or a service-area boundary from proximity alone.


## Public ZIP search

The public interface calls:
- `GET /api/community/providers?zip=NNNNN&radius=25&network=...`
- `POST /api/community/providers/corrections`

The provider endpoint loads the ZIP centroid index and only the requested state plus geographically adjacent state shards. The full national export is retained separately for audit/download; the Worker does not parse the entire 38 MB uncompressed national file on each request.\n\nThe provider endpoint returns public organization contacts only. It never collects beneficiary identity, eligibility details, health data, or case notes.

## Source coverage and limitations

| Source | Coverage | Freshness / limitation |
|---|---|---|
| IMLS Public Libraries Survey FY2024 | Public library outlets | FY2024 public-use outlet file; library hours and service capacity are not verified. |
| CareerOneStop American Job Centers | National comprehensive and affiliate AJC offices | Official workbook updated September 2026; coordinates and closure flag are imported from the current workbook. Closed centers are excluded. |
| CareerOneStop Local Workforce Development Boards | Approximately 560 local workforce board contacts | Official workbook updated September 2026; office address is searchable but state is not inferred as the board's complete service area. |
| HRSA Health Center Service Delivery and Look-Alike Sites | National health center service delivery sites | HRSA public workbook dated 2026-09-02; site status is filtered to active records when the source marks it. |
| HUD Public Housing Authorities | National public housing agency offices | HUD dataset dated 2026-10-25; only HUD geocode accuracy codes R and 4 are treated as address coordinates. |
| Census 2026 ZCTA Gazetteer | ZIP-area centroids | ZCTAs approximate USPS ZIPs; they are not exact postal delivery boundaries. |
| Census 2020 ZCTA-to-county relationship | ZIP-area county/state crosswalk | Multi-county ZIP areas are assigned to the county with the largest land overlap. |
| INCAA county Energy Assistance intake directory | Indiana county-level Community Action intake offices | Source page still displays 2024-2025 EAP dates. It is included as a contact locator only; verify current intake before referral. |
| NASCSP State Contacts | State-specific CSBG/WAP office directory links across states and territories | Link-only statewide referral; phone and office details are not imported or independently confirmed. Not a direct service provider. |
| ACF CSBG State and Territory Grantee Contacts | Federal state/territory program contact table including DC and five inhabited U.S. territories | Program-contact phone/email/address/website imported where published; source retrieval timestamp recorded; contact is not independently confirmed and availability remains UNKNOWN. This is a state network escalation route, not local intake. |

The national Community Action Partnership locator, HUD Find Shelter, HUD CoC, 211, SAMHSA, CareerOneStop, and HRSA locator remain direct referral pathways. ACF state and territory CSBG contacts are now included in the ZIP-matched statewide escalation path; they identify the responsible network office but do not claim local intake or current capacity. No unsupported local providers are synthesized from those directories.

## Status semantics

- `SOURCE_DATASET_MATCH`: the organization is present in the cited public dataset.
- `NOT_INDEPENDENTLY_CONFIRMED`: i-CARE has not independently called or otherwise confirmed the displayed contact.
- `UNKNOWN`: current availability and capacity have not been confirmed.
- `NOT_ASSESSED`: i-CARE has not determined beneficiary eligibility.

ZIP distances are straight-line estimates. County service-area matches may be returned even when the listed intake office lies outside the selected radius. HUD CoC matching identifies a FY2024 geography only; it is not a shelter or coordinated-entry appointment.

## Correction review queue

The public correction form accepts only provider metadata corrections and an HTTPS evidence URL. It explicitly warns users not to submit beneficiary or other personal information. Submissions are rate-limited and stored as `PENDING`; they do not change public data automatically.

After the D1 migration is deployed, review pending submissions with:

```sh
cd cloudflare
npx wrangler d1 execute GRANTS_DB --remote --command "SELECT id, provider_id, source_id, correction_type, evidence_url, description, created_at FROM community_provider_corrections WHERE review_status = 'PENDING' ORDER BY created_at ASC LIMIT 100"
```

Move a record into review:

```sql
UPDATE community_provider_corrections
SET review_status = 'UNDER_REVIEW', reviewed_by = 'reviewer-handle', reviewed_at = CURRENT_TIMESTAMP
WHERE id = 'CORRECTION_UUID' AND review_status = 'PENDING';
```

Accept or reject only after checking the official source and, when needed, independently contacting the provider. Use the same audit fields and never overwrite the original evidence. To accept:

```sql
UPDATE community_provider_corrections
SET review_status = 'ACCEPTED', reviewed_by = 'reviewer-handle', reviewed_at = CURRENT_TIMESTAMP
WHERE id = 'CORRECTION_UUID' AND review_status = 'UNDER_REVIEW';
```

Accepted corrections must be applied to the upstream source adapter or a reviewed curated source record, tested, and republished through the deterministic snapshot pipeline. The correction queue is not a direct-write mechanism for public listings.

## Refresh

The GitHub Actions workflow `.github/workflows/community-provider-refresh.yml` refreshes the source snapshot weekly and on manual dispatch. A newer `main` push supersedes an in-flight refresh so the latest importer is not held behind a stale run. The job validates minimum record counts, ZIP crosswalk coverage, and status policy before committing the compressed snapshot and state shards. A failed required source download or schema change leaves the last published snapshot untouched; the NASCSP statewide directory is optional because the direct directory link remains available in the public referral list.
