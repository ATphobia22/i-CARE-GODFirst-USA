-- 0011_national_beacon_ecosystem.sql
-- Public resource metadata remains in versioned Pages artifacts. D1 stores
-- mutable verification evidence and privacy-minimized referral workflow state.
-- No resident names, email addresses, phone numbers, case narratives, or health
-- information are accepted or persisted by these tables.

CREATE TABLE IF NOT EXISTS beacon_verification_cases (
  id TEXT PRIMARY KEY,
  resource_id TEXT NOT NULL,
  jurisdiction_code TEXT NOT NULL,
  submitter_id TEXT NOT NULL,
  record_json TEXT NOT NULL CHECK (json_valid(record_json)),
  state TEXT NOT NULL CHECK (state IN (
    'SUBMITTED','SOURCE_VERIFIED','PROVIDER_CONFIRMED',
    'INDEPENDENT_REVIEW_COMPLETE','PUBLISHED','NEEDS_CONFIRMATION',
    'UNDER_REVIEW','REJECTED','RETIRED'
  )),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_beacon_verification_cases_resource
  ON beacon_verification_cases(resource_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_beacon_verification_cases_jurisdiction_state
  ON beacon_verification_cases(jurisdiction_code, state, updated_at DESC);

CREATE TABLE IF NOT EXISTS beacon_verification_reviews (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES beacon_verification_cases(id),
  reviewer_id TEXT NOT NULL,
  reviewer_role TEXT NOT NULL CHECK (reviewer_role IN ('reviewer','publisher')),
  decision TEXT NOT NULL CHECK (decision IN (
    'VERIFY_SOURCE','CONFIRM_PROVIDER','APPROVE_INDEPENDENT_REVIEW',
    'PUBLISH','REQUEST_CONFIRMATION','FLAG_FOR_REVIEW','REJECT','RETIRE'
  )),
  evidence_url TEXT NOT NULL,
  evidence_summary TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(case_id, reviewer_id, decision)
);

CREATE INDEX IF NOT EXISTS idx_beacon_verification_reviews_case
  ON beacon_verification_reviews(case_id, created_at);

CREATE TABLE IF NOT EXISTS beacon_verification_events (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES beacon_verification_cases(id),
  from_state TEXT,
  to_state TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  evidence_url TEXT,
  event_json TEXT NOT NULL CHECK (json_valid(event_json)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_beacon_verification_events_case
  ON beacon_verification_events(case_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS beacon_verification_events_no_update
BEFORE UPDATE ON beacon_verification_events
BEGIN
  SELECT RAISE(ABORT, 'beacon verification events are append-only');
END;

CREATE TRIGGER IF NOT EXISTS beacon_verification_events_no_delete
BEFORE DELETE ON beacon_verification_events
BEGIN
  SELECT RAISE(ABORT, 'beacon verification events are append-only');
END;

CREATE TABLE IF NOT EXISTS beacon_referrals (
  id TEXT PRIMARY KEY,
  resource_id TEXT NOT NULL,
  service_id TEXT,
  jurisdiction_code TEXT NOT NULL,
  need_category TEXT NOT NULL,
  consent_scope TEXT NOT NULL CHECK (consent_scope = 'REFERRAL_METADATA'),
  consent_granted_at TEXT NOT NULL,
  resident_token_hash TEXT NOT NULL,
  partner_id TEXT,
  status TEXT NOT NULL CHECK (status IN (
    'PREPARED','SUBMITTED','RECEIVED','ACCEPTED','DECLINED',
    'REDIRECTED','SERVICE_PENDING','SERVICE_PROVIDED','UNRESOLVED',
    'UNDELIVERABLE','WITHDRAWN','EXPIRED','CLOSED'
  )),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_beacon_referrals_status
  ON beacon_referrals(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_beacon_referrals_resource
  ON beacon_referrals(resource_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_beacon_referrals_jurisdiction
  ON beacon_referrals(jurisdiction_code, created_at DESC);

CREATE TABLE IF NOT EXISTS beacon_referral_events (
  id TEXT PRIMARY KEY,
  referral_id TEXT NOT NULL REFERENCES beacon_referrals(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('resident','partner','system')),
  actor_id TEXT NOT NULL,
  partner_id TEXT,
  event_json TEXT NOT NULL CHECK (json_valid(event_json)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_beacon_referral_events_referral
  ON beacon_referral_events(referral_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS beacon_referral_events_no_update
BEFORE UPDATE ON beacon_referral_events
BEGIN
  SELECT RAISE(ABORT, 'beacon referral events are append-only');
END;

CREATE TRIGGER IF NOT EXISTS beacon_referral_events_no_delete
BEFORE DELETE ON beacon_referral_events
BEGIN
  SELECT RAISE(ABORT, 'beacon referral events are append-only');
END;
