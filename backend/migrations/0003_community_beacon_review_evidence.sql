ALTER TABLE community_beacon_publications
  ADD COLUMN review_evidence JSONB;
ALTER TABLE community_beacon_publications
  ADD CONSTRAINT community_beacon_review_evidence_shape
  CHECK (review_evidence IS NULL OR
    (jsonb_typeof(review_evidence)='array' AND jsonb_array_length(review_evidence)=2));
