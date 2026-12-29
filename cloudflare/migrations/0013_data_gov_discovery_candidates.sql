-- 0012_data_gov_discovery_candidates.sql
-- Catalog candidates are durable discovery records, never auto-verified or accepted.
CREATE TABLE IF NOT EXISTS interoperability_discovery_candidates (
 id TEXT PRIMARY KEY,
 catalog_source_id TEXT NOT NULL,
 dataset_identifier TEXT NOT NULL,
 title TEXT NOT NULL,
 publisher TEXT,
 organization_type TEXT,
 landing_page TEXT,
 access_level TEXT,
 last_harvested_at TEXT,
 first_seen_at TEXT NOT NULL,
 last_seen_at TEXT NOT NULL,
 review_state TEXT NOT NULL DEFAULT 'DISCOVERED' CHECK(review_state IN ('DISCOVERED','VERIFIED','REJECTED')),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 UNIQUE(catalog_source_id,dataset_identifier)
);
CREATE INDEX IF NOT EXISTS idx_interoperability_discovery_last_seen ON interoperability_discovery_candidates(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_interoperability_discovery_org_type ON interoperability_discovery_candidates(organization_type,last_seen_at DESC);
