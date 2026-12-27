CREATE TABLE IF NOT EXISTS community_provider_service_status (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  service_code TEXT NOT NULL,
  intake_status TEXT NOT NULL CHECK (intake_status IN ('OPEN', 'WAITLIST', 'PAUSED', 'CLOSED')),
  capacity_status TEXT NOT NULL CHECK (capacity_status IN ('AVAILABLE', 'LIMITED', 'FULL', 'UNKNOWN')),
  verification_method TEXT NOT NULL CHECK (verification_method IN ('DIRECT_PROVIDER_CONTACT', 'PROVIDER_API', 'OFFICIAL_SOURCE')),
  evidence_url TEXT NOT NULL,
  evidence_summary TEXT,
  verified_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  reviewer_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (expires_at > verified_at)
);
CREATE INDEX IF NOT EXISTS idx_community_service_status_provider_service_expiry
ON community_provider_service_status (provider_id, service_code, expires_at, verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_service_status_expiry
ON community_provider_service_status (expires_at);
