-- D1 is the only authoritative runtime database. Approved community Beacons
-- are queried directly from community_workflow_items by the public provider
-- adapter; no external PostgreSQL synchronization outbox is required.
DROP INDEX IF EXISTS community_beacon_sync_due;
DROP TABLE IF EXISTS community_beacon_sync_outbox;
