# National Government Data Interoperability Layer

## Lifecycle
Discovery records that an API or dataset exists. Verification requires reviewer attestation to authority, schema, provenance and geography, supported by a URL on the provider's official domain. Operational acceptance requires purpose-specific schema, geography, freshness, provenance and failure-recovery tests. HTTP success or connector execution does not establish either verification or acceptance.

## Evidence classes
WEATHER_OBSERVATION, HYDROLOGIC_OBSERVATION, WEATHER_ALERT, FLOOD_FORECAST, DISASTER_DECLARATION, COMMUNITY_REPORT, AGENCY_VERIFIED_PROVIDER, REFERENCE_DATA and FUNDING_OPPORTUNITY remain distinct. A climate observation is not a hydrologic streamflow observation; neither is a prediction. A FEMA declaration is not a forecast; a community report is not an agency finding; a provider listing is not agency verification.

## Initial federal catalog
Live connector paths: OpenFEMA declarations, Grants.gov search2, NWS active alerts, EPA Facility Registry Service, Census TIGERweb metadata and ACS 5-year county estimates, and the modern USGS Water Data OGC API. Keyed adapters are implemented for Data.gov Catalog v4, NOAA Climate Data Online, and SAM.gov Opportunities v2; they remain unavailable until DATA_GOV_API_KEY, NOAA_CDO_TOKEN, and SAM_API_KEY are configured as Worker secrets. No credentials are committed. SAM procurement notices remain distinct from grants. The legacy USGS instantaneous-values connector remains available for compatibility while the modern USGS adapter is added ahead of the published February 22, 2027 legacy shutdown. This is an initial curated catalog, not an exhaustive inventory of all government and community sources.

## Routes
GET /v1/interoperability/catalog
GET /v1/interoperability/sources
POST /v1/interoperability/register\nPOST /v1/interoperability/sync/{source_id}
POST /v1/interoperability/verify/{source_id}
POST /v1/interoperability/model-validation/{source_id}
POST /v1/interoperability/accept/{source_id}\nGET /v1/interoperability/context?state=IN\nGET /v1/interoperability/benchmarks\nPOST /v1/interoperability/benchmarks\nPOST /v1/interoperability/benchmarks/{benchmark_id}/review

All write routes require the existing SYNC_ADMIN_TOKEN bearer secret and GRANTS_DB. Missing configuration fails closed. Connector responses are bounded to 100 records and 1 MB. No upstream calls run during public page views.

## Flood forecasting acceptance
The initial model-validation screen requires at least 30 paired observed/predicted samples, five independently documented historical flood events, Nash-Sutcliffe Efficiency >= 0.5, absolute percent bias <= 25%, false-alarm rate <= 0.30, a positive reported median lead time, an official validation-dataset URL, at least five distinct official historical-event reference URLs, and an explicit hydrology-review attestation with reviewer identity. All criteria must pass. These thresholds are an initial screening policy, not proof of operational capability. Hydrologist review, event-specific calibration, spatial validation, uncertainty analysis and agency acceptance remain necessary. No forecast is operationally accepted merely because a connector works. Validation requires a named hydrology reviewer, a review attestation and five official-source historical-event references. These are auditable attestations, not identity or credential verification; independent professional and agency acceptance remains a separate release gate. Validation submissions are administrator attestations and still require independent review by qualified hydrology personnel before external operational use.

## Constraints and limits
Uses existing Cloudflare Workers and D1 only. No paid service or external database. Source event history is append-only. Observations retain source URL, retrieval time, evidence class and provenance. Discovery-only providers are never fetched. Every API payload keeps eligibility_verified false. The catalog does not claim exhaustive national coverage or independent certification.

## Scheduled discovery and refresh
The existing six-hour Worker cron invokes a bounded rotation of five state/territory jurisdictions per run across 52 state/territory codes. Public no-key connectors include NWS alerts, EPA FRS and Census ACS5, plus modern USGS Water Data. NOAA CDO and SAM.gov run only when their corresponding Worker secrets are present. Data.gov Catalog v4 runs six bounded organization-type searches (federal, state, county, city, tribal and nonprofit) only with DATA_GOV_API_KEY. The rotation is deterministic and each run records source sync outcomes through the same append-only interoperability event path. Discovery metadata never auto-promotes a candidate to verified or operationally accepted.

## Community and local registry integration
Federal/state/local/tribal dataset candidates are discoverable through Data.gov Catalog v4 when its key is configured. State-specific public agency records use the existing national state packages and community-provider refresh pipeline. Municipal, county and tribal source candidates can be registered through the authenticated source-registration route and remain DISCOVERED until authority, schema, provenance and geography are reviewed. Nonprofit and community-submitted provider records must continue through the existing opt-in and two-reviewer Beacon workflows; a Data.gov listing or community submission does not establish an authorized provider. Do not bulk-enroll nonprofits or tribal entities without their source authorization and governance approval.

## Flood benchmark and release gate
A real benchmark requires time-aligned, quality-flagged USGS observed hydrographs, independently documented event boundaries and flood extents, FEMA declaration metadata where applicable, gauge/site metadata, datum/units, missingness and rating-curve caveats, and versioned immutable source snapshots with hashes. FEMA declarations are contextual event evidence, not hydrologic observations. NWS alerts are warnings, not observed inundation. The current Worker model screen does not ingest or independently verify those benchmark datasets and does not perform spatial hindcasting or uncertainty calibration. Forecast operational acceptance remains BLOCKED until benchmark datasets are actually ingested, held-out event hindcasts and spatial/uncertainty validation are run, and qualified hydrology reviewers plus participating agencies sign the evidence record.

## Offline and agency acceptance
Unit and Worker dry-run tests use deterministic fixtures and do not require network access. The existing CI workflow applies the complete D1 migration chain locally and runs the Worker dry-run. This is an offline software verification gate, not proof of an offline field deployment. Agency acceptance requires named agency reviewers, jurisdiction-specific test evidence, operational procedures, and signed acceptance; it cannot be inferred from a green CI run.

## Benchmark ingestion contract
The benchmark registry stores immutable, SHA-256-addressed candidate event datasets. Ingestion requires at least 30 and at most 10,000 time-ordered observations from an official USGS water-data URL, one consistent unit, USGS Approved quality status, an identified gauge and event window, a positive gauge flood-stage threshold tied to an official NWS or USGS source URL, and at least two independent official event references including FEMA, NOAA or NWS. Candidate datasets cannot be edited or deleted. Review attestations are append-only and require distinct hydrology and agency reviewer identities before model hindcasting. Reviewer identity and credentials are not externally verified by the application. A benchmark candidate is not an accepted forecast and no benchmark records are pre-populated without source data.
