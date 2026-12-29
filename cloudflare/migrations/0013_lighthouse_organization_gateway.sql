-- 0013_lighthouse_organization_gateway.sql
-- Public organization facts only. No individual applicant identity or resident case data.
CREATE TABLE IF NOT EXISTS lighthouse_organization_submissions (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>=1),
  access_token_hash TEXT NOT NULL,
  organization_name TEXT NOT NULL CHECK (length(organization_name) BETWEEN 1 AND 200),
  organization_type TEXT NOT NULL CHECK (organization_type IN ('CHURCH','MINISTRY','NONPROFIT','PUBLIC_AGENCY','TRIBAL_ORGANIZATION','COMMUNITY_GROUP','OTHER')),
  website TEXT NOT NULL CHECK (website LIKE 'https://%'),
  public_email TEXT,
  public_phone TEXT,
  public_address TEXT,
  city TEXT NOT NULL,
  jurisdiction_code TEXT NOT NULL CHECK (length(jurisdiction_code)=2),
  postal_code TEXT,
  service_categories_json TEXT NOT NULL CHECK (json_valid(service_categories_json)),
  service_area TEXT,
  public_description TEXT,
  status TEXT NOT NULL CHECK (status IN ('SUBMITTED','SOURCE_VERIFIED','PROVIDER_CONFIRMED','INDEPENDENT_REVIEW_COMPLETE','PUBLISHED','NEEDS_CONFIRMATION','REJECTED','RETIRED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_lighthouse_org_publication
  ON lighthouse_organization_submissions(status,jurisdiction_code,expires_at,organization_name);

CREATE TABLE IF NOT EXISTS lighthouse_organization_reviews (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES lighthouse_organization_submissions(id),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>=1),
  reviewer_id TEXT NOT NULL,
  reviewer_role TEXT NOT NULL CHECK (reviewer_role IN ('reviewer','publisher')),
  decision TEXT NOT NULL CHECK (decision IN ('VERIFY_SOURCE','CONFIRM_PROVIDER','APPROVE_INDEPENDENT_REVIEW','PUBLISH','REQUEST_CONFIRMATION','REJECT','RETIRE')),
  evidence_url TEXT NOT NULL CHECK (evidence_url LIKE 'https://%'),
  evidence_summary TEXT NOT NULL CHECK (length(evidence_summary) BETWEEN 1 AND 1200),
  created_at TEXT NOT NULL,
  UNIQUE(submission_id,revision,reviewer_id,decision)
);
CREATE INDEX IF NOT EXISTS idx_lighthouse_org_reviews_submission
  ON lighthouse_organization_reviews(submission_id,revision,created_at);

CREATE TABLE IF NOT EXISTS lighthouse_organization_events (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES lighthouse_organization_submissions(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('SYSTEM','REVIEWER','PUBLISHER')),
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_json TEXT NOT NULL CHECK (json_valid(event_json)),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lighthouse_org_events_submission
  ON lighthouse_organization_events(submission_id,created_at DESC);
CREATE TRIGGER IF NOT EXISTS lighthouse_organization_events_no_update
BEFORE UPDATE ON lighthouse_organization_events
BEGIN SELECT RAISE(ABORT,'organization events are append-only'); END;
CREATE TRIGGER IF NOT EXISTS lighthouse_organization_events_no_delete
BEFORE DELETE ON lighthouse_organization_events
BEGIN SELECT RAISE(ABORT,'organization events are append-only'); END;

CREATE TRIGGER IF NOT EXISTS lighthouse_organization_reviews_no_update
BEFORE UPDATE ON lighthouse_organization_reviews
BEGIN SELECT RAISE(ABORT,'organization review evidence is append-only'); END;
CREATE TRIGGER IF NOT EXISTS lighthouse_organization_reviews_no_delete
BEFORE DELETE ON lighthouse_organization_reviews
BEGIN SELECT RAISE(ABORT,'organization review evidence is append-only'); END;
