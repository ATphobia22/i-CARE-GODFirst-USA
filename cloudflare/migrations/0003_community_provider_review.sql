-- Community provider index publication metadata.
-- Provider facts live in the immutable, versioned public snapshot generated
-- from official datasets; D1 stores only refresh provenance and review events.
CREATE TABLE IF NOT EXISTS community_provider_imports (
  id TEXT PRIMARY KEY,
  generated_at TEXT NOT NULL,
  source_manifest_json TEXT NOT NULL CHECK(json_valid(source_manifest_json)),
  provider_count INTEGER NOT NULL CHECK(provider_count >= 0),
  zip_centroid_count INTEGER NOT NULL CHECK(zip_centroid_count >= 0),
  artifact_sha256 TEXT NOT NULL CHECK(length(artifact_sha256) = 64),
  import_status TEXT NOT NULL CHECK(import_status IN ('BUILT','PUBLISHED','FAILED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS community_provider_imports_recent
  ON community_provider_imports(created_at DESC);
CREATE TABLE IF NOT EXISTS community_provider_corrections (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  correction_type TEXT NOT NULL CHECK(correction_type IN ('NAME','ADDRESS','PHONE','WEBSITE','SERVICE','CLOSED','DUPLICATE','OTHER')),
  evidence_url TEXT NOT NULL CHECK(evidence_url LIKE 'https://%'),
  description TEXT NOT NULL CHECK(length(description) BETWEEN 1 AND 2000),
  review_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK(review_status IN ('PENDING','UNDER_REVIEW','ACCEPTED','REJECTED')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS community_provider_corrections_queue
  ON community_provider_corrections(review_status, created_at);
