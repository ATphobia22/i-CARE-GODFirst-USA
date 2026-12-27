-- Pending community provider corrections for authorized operational review.
SELECT id, provider_id, source_id, correction_type, evidence_url, description, created_at
FROM community_provider_corrections
WHERE review_status = 'PENDING'
ORDER BY created_at ASC
LIMIT 100;
