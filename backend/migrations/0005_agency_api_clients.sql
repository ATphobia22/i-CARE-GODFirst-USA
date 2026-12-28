CREATE TABLE IF NOT EXISTS agency_api_clients (
 client_id TEXT PRIMARY KEY CHECK(client_id ~ '^[A-Za-z0-9._:-]{2,80}$'),
 agency_name TEXT NOT NULL CHECK(length(trim(agency_name)) BETWEEN 2 AND 160),
 token_sha256 CHAR(64) NOT NULL UNIQUE CHECK(token_sha256 ~ '^[0-9a-f]{64}$'),
 jurisdiction_codes TEXT[] NOT NULL CHECK(cardinality(jurisdiction_codes)>0),
 permissions TEXT[] NOT NULL CHECK(cardinality(permissions)>0),
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(array_position(jurisdiction_codes,NULL) IS NULL),
 CHECK(array_position(permissions,NULL) IS NULL),
 CHECK(jurisdiction_codes <@ ARRAY[
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY',
  'LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH',
  'OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','PR','AS','GU','MP','VI'
 ]::TEXT[]),
 CHECK(permissions <@ ARRAY['providers:read','geographies:read']::TEXT[])
);
CREATE INDEX IF NOT EXISTS agency_api_clients_active_idx
 ON agency_api_clients(client_id) WHERE is_active;
