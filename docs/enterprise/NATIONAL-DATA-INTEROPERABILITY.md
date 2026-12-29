# National Government Data Interoperability Layer

## Lifecycle
Discovery records that an API or dataset exists. Verification requires reviewer attestation to authority, schema, provenance and geography, supported by a URL on the provider's official domain. Operational acceptance requires purpose-specific schema, geography, freshness, provenance and failure-recovery tests. HTTP success or connector execution does not establish either verification or acceptance.

## Evidence classes
WEATHER_OBSERVATION, WEATHER_ALERT, FLOOD_FORECAST, DISASTER_DECLARATION, COMMUNITY_REPORT, AGENCY_VERIFIED_PROVIDER, REFERENCE_DATA and FUNDING_OPPORTUNITY remain distinct. A prediction is not an observation; a FEMA declaration is not a forecast; a community report is not an agency finding; a provider listing is not agency verification.

## Initial federal catalog
Live connector paths: OpenFEMA declarations, Grants.gov search2, NWS active alerts, USGS instantaneous values, and Census TIGERweb metadata. Discovery-only sources: EPA ECHO, Data.gov Catalog API and NOAA Climate Data Online. Data.gov and NOAA credentials are not embedded; no keyed connector is enabled until secrets and source limits are configured. This is an initial curated catalog, not an exhaustive inventory of all government and community sources.

## Routes
GET /v1/interoperability/catalog
GET /v1/interoperability/sources
POST /v1/interoperability/register\nPOST /v1/interoperability/sync/{source_id}
POST /v1/interoperability/verify/{source_id}
POST /v1/interoperability/model-validation/{source_id}
POST /v1/interoperability/accept/{source_id}

All write routes require the existing SYNC_ADMIN_TOKEN bearer secret and GRANTS_DB. Missing configuration fails closed. Connector responses are bounded to 100 records and 1 MB. No upstream calls run during public page views.

## Flood forecasting acceptance
The initial model-validation screen requires at least 30 paired observed/predicted samples, five independently documented historical flood events, Nash-Sutcliffe Efficiency >= 0.5, absolute percent bias <= 25%, false-alarm rate <= 0.30, a positive reported median lead time, an official validation-dataset URL, at least five distinct official historical-event reference URLs, and an explicit hydrology-review attestation with reviewer identity. All criteria must pass. These thresholds are an initial screening policy, not proof of operational capability. Hydrologist review, event-specific calibration, spatial validation, uncertainty analysis and agency acceptance remain necessary. No forecast is operationally accepted merely because a connector works. Validation requires a named hydrology reviewer, a review attestation and five official-source historical-event references. These are auditable attestations, not identity or credential verification; independent professional and agency acceptance remains a separate release gate. Validation submissions are administrator attestations and still require independent review by qualified hydrology personnel before external operational use.

## Constraints and limits
Uses existing Cloudflare Workers and D1 only. No paid service or external database. Source event history is append-only. Observations retain source URL, retrieval time, evidence class and provenance. Discovery-only providers are never fetched. Every API payload keeps eligibility_verified false. The catalog does not claim exhaustive national coverage or independent certification.
