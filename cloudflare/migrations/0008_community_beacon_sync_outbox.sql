CREATE TABLE IF NOT EXISTS community_beacon_sync_outbox (
  id TEXT PRIMARY KEY,
  workflow_item_id TEXT NOT NULL UNIQUE REFERENCES community_workflow_items(id),
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','SENT','FAILED','EXPIRED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
  next_attempt_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  delivered_at TEXT
);
CREATE INDEX IF NOT EXISTS community_beacon_sync_due
  ON community_beacon_sync_outbox(status,next_attempt_at,created_at);
