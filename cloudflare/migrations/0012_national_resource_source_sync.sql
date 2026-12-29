-- 0012_national_resource_source_sync.sql
-- Tracks source authorization and static artifact publication metadata only.
-- Provider payloads remain in versioned Pages artifacts; never store resident data,
-- API credentials, raw source payloads, or unreviewed provider records in these tables.

CREATE TABLE IF NOT EXISTS beacon_source_sync_state (
  source_id TEXT PRIMARY KEY,
  sync_mode TEXT NOT NULL CHECK (sync_mode IN (
    'LINK_ONLY','MANUAL_REVIEW','AUTHORIZED_API_DELTA','HSDS_DELTA','DISABLED'
  )),
  state TEXT NOT NULL CHECK (state IN (
    'NOT_CONFIGURED','AWAITING_AUTHORIZATION','READY_FOR_REVIEW',
    'SYNCING','SYNCED_REQUIRES_REVIEW','PUBLISHED','FAILED','PAUSED'
  )),
  authorization_reference TEXT,
  last_attempt_at TEXT,
  last_success_at TEXT,
  next_review_at TEXT,
  last_cursor TEXT,
  etag TEXT,
  content_sha256 TEXT,
  artifact_path TEXT,
  last_error_code TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_beacon_source_sync_state_state
  ON beacon_source_sync_state(state, next_review_at);

CREATE TABLE IF NOT EXISTS beacon_source_sync_events (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('STARTED','SUCCEEDED','FAILED','REVIEW_REQUIRED','PUBLISHED','PAUSED')),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('SYSTEM','STEWARD','PUBLISHER')),
  actor_id TEXT NOT NULL,
  event_json TEXT NOT NULL CHECK (json_valid(event_json)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_beacon_source_sync_events_source
  ON beacon_source_sync_events(source_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS beacon_source_sync_events_no_update
BEFORE UPDATE ON beacon_source_sync_events
BEGIN
  SELECT RAISE(ABORT, 'beacon source sync events are append-only');
END;

CREATE TRIGGER IF NOT EXISTS beacon_source_sync_events_no_delete
BEFORE DELETE ON beacon_source_sync_events
BEGIN
  SELECT RAISE(ABORT, 'beacon source sync events are append-only');
END;

INSERT INTO beacon_source_sync_state
  (source_id, sync_mode, state, next_review_at, updated_at)
VALUES
  ('usagov-state-social-services','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('acf-liheap-state-territory-directory','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('usda-snap-state-directory','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('usda-wic-state-agencies','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('medicaid-state-agencies','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('acf-tanf-state-programs','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('ncsha-state-hfas','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('988-crisis-centers','MANUAL_REVIEW','READY_FOR_REVIEW','2027-01-28','2026-12-28'),
  ('nvoad-state-territory','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('hrsa-find-health-center','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('211-ndp','AUTHORIZED_API_DELTA','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('hsds-3','HSDS_DELTA','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('samhsa-find-treatment','AUTHORIZED_API_DELTA','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('careeronestop-state-resources','AUTHORIZED_API_DELTA','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('feeding-america-food-banks','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('community-action-partnership','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('hud-find-shelter','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('in-wic','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('in-988-indiana','MANUAL_REVIEW','READY_FOR_REVIEW','2027-01-28','2026-12-28'),
  ('in-voad-directory','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('careportal-network','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28'),
  ('catholic-charities-usa','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('salvation-army-locator','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('svdp-usa','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('lutheran-services-america','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('convoy-of-hope','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('samaritans-purse-us-disaster-relief','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('american-red-cross-disaster-relief','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('national-domestic-violence-hotline','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('eldercare-locator','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('immigration-legal-services-directory','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('nfcc-counseling','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('findhelp-directory','DISABLED','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('uniteus-network','DISABLED','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('mealconnect-network','DISABLED','AWAITING_AUTHORIZATION',NULL,'2026-12-28'),
  ('techsoup-nonprofit-technology','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('988-lifeline','LINK_ONLY','NOT_CONFIGURED','2027-01-28','2026-12-28'),
  ('211-national','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('usa-gov-benefit-finder','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('samhsa-helpline','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('in-211','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('in-fssa-benefits','LINK_ONLY','NOT_CONFIGURED','2027-03-28','2026-12-28'),
  ('in-eap','MANUAL_REVIEW','READY_FOR_REVIEW','2027-01-28','2026-12-28'),
  ('in-local-government','MANUAL_REVIEW','READY_FOR_REVIEW','2027-03-28','2026-12-28')
ON CONFLICT(source_id) DO NOTHING;
