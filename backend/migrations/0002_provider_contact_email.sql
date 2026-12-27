ALTER TABLE community_providers
  ADD COLUMN IF NOT EXISTS email TEXT
  CHECK (email IS NULL OR email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
