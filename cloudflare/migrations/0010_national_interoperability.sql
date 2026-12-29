-- 0010_national_interoperability.sql
-- Append-only governance events; source observations remain in source_evidence.
CREATE TABLE IF NOT EXISTS interoperability_events (
 id TEXT PRIMARY KEY,
 source_id TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('DISCOVERED','SYNCED','SYNC_FAILED','VERIFIED','REJECTED','MODEL_VALIDATION','OPERATIONALLY_ACCEPTED')),
 event_json TEXT NOT NULL CHECK(json_valid(event_json)),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_interoperability_events_source_time ON interoperability_events(source_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_interoperability_events_type_time ON interoperability_events(event_type,created_at DESC);
