-- 0011_flood_benchmark_registry.sql
-- Immutable candidate datasets and append-only independent review attestations.
CREATE TABLE IF NOT EXISTS flood_event_benchmarks (
 id TEXT PRIMARY KEY,
 event_name TEXT NOT NULL,
 state TEXT NOT NULL CHECK(length(state)=2),
 gauge_id TEXT NOT NULL,
 event_start TEXT NOT NULL,
 event_end TEXT NOT NULL,
 unit TEXT NOT NULL,
 flood_threshold REAL NOT NULL CHECK(flood_threshold > 0),
 threshold_source_url TEXT NOT NULL CHECK(threshold_source_url LIKE 'https://%'),
 observation_count INTEGER NOT NULL CHECK(observation_count BETWEEN 30 AND 10000),
 dataset_sha256 TEXT NOT NULL CHECK(length(dataset_sha256)=64),
 observation_source_url TEXT NOT NULL CHECK(observation_source_url LIKE 'https://%'),
 event_source_urls_json TEXT NOT NULL CHECK(json_valid(event_source_urls_json)),
 observations_json TEXT NOT NULL CHECK(json_valid(observations_json)),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_flood_benchmarks_state_event ON flood_event_benchmarks(state,event_start DESC);
CREATE TABLE IF NOT EXISTS flood_benchmark_reviews (
 id TEXT PRIMARY KEY,
 benchmark_id TEXT NOT NULL REFERENCES flood_event_benchmarks(id),
 reviewer_id TEXT NOT NULL,
 reviewer_role TEXT NOT NULL CHECK(reviewer_role IN ('hydrology','agency')),
 organization TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('APPROVE','REJECT')),
 evidence_url TEXT NOT NULL CHECK(evidence_url LIKE 'https://%'),
 created_at TEXT NOT NULL,
 UNIQUE(benchmark_id,reviewer_id)
);
CREATE INDEX IF NOT EXISTS idx_flood_benchmark_reviews_id ON flood_benchmark_reviews(benchmark_id,created_at);
CREATE TRIGGER IF NOT EXISTS flood_event_benchmarks_no_update BEFORE UPDATE ON flood_event_benchmarks BEGIN SELECT RAISE(ABORT,'flood benchmark datasets are immutable'); END;
CREATE TRIGGER IF NOT EXISTS flood_event_benchmarks_no_delete BEFORE DELETE ON flood_event_benchmarks BEGIN SELECT RAISE(ABORT,'flood benchmark datasets are immutable'); END;
CREATE TRIGGER IF NOT EXISTS flood_benchmark_reviews_no_update BEFORE UPDATE ON flood_benchmark_reviews BEGIN SELECT RAISE(ABORT,'flood benchmark reviews are append-only'); END;
CREATE TRIGGER IF NOT EXISTS flood_benchmark_reviews_no_delete BEFORE DELETE ON flood_benchmark_reviews BEGIN SELECT RAISE(ABORT,'flood benchmark reviews are append-only'); END;
