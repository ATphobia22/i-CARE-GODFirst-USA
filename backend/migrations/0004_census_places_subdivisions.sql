CREATE TABLE IF NOT EXISTS national_places (
 geoid CHAR(7) PRIMARY KEY CHECK(geoid ~ '^[0-9]{7}$'),
 state_code CHAR(2) NOT NULL REFERENCES national_jurisdictions(code),
 county_geoid CHAR(5) REFERENCES national_counties(geoid),
 parent_geoid CHAR(2) NOT NULL REFERENCES national_jurisdictions(fips),
 name TEXT NOT NULL,
 lsad CHAR(2),
 functional_status CHAR(1),
 ansi_code TEXT,
 latitude DOUBLE PRECISION,
 longitude DOUBLE PRECISION,
 centroid geography(Point,4326),
 land_area_sqmi DOUBLE PRECISION,
 water_area_sqmi DOUBLE PRECISION,
 source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'),
 source_as_of TEXT NOT NULL,
 import_sha256 CHAR(64) NOT NULL,
 CHECK((latitude IS NULL AND longitude IS NULL) OR
       (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS national_places_state_idx ON national_places(state_code);
CREATE INDEX IF NOT EXISTS national_places_county_idx ON national_places(county_geoid);
CREATE INDEX IF NOT EXISTS national_places_parent_idx ON national_places(parent_geoid);
CREATE INDEX IF NOT EXISTS national_places_centroid_gix ON national_places USING GIST(centroid);

CREATE TABLE IF NOT EXISTS national_county_subdivisions (
 geoid CHAR(10) PRIMARY KEY CHECK(geoid ~ '^[0-9]{10}$'),
 state_code CHAR(2) NOT NULL REFERENCES national_jurisdictions(code),
 county_geoid CHAR(5) NOT NULL REFERENCES national_counties(geoid),
 parent_geoid CHAR(5) NOT NULL REFERENCES national_counties(geoid),
 name TEXT NOT NULL,
 functional_status CHAR(1),
 ansi_code TEXT,
 latitude DOUBLE PRECISION,
 longitude DOUBLE PRECISION,
 centroid geography(Point,4326),
 land_area_sqmi DOUBLE PRECISION,
 water_area_sqmi DOUBLE PRECISION,
 source_url TEXT NOT NULL CHECK(source_url LIKE 'https://%'),
 source_as_of TEXT NOT NULL,
 import_sha256 CHAR(64) NOT NULL,
 CHECK((latitude IS NULL AND longitude IS NULL) OR
       (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);
CREATE INDEX IF NOT EXISTS national_subdivisions_state_idx ON national_county_subdivisions(state_code);
CREATE INDEX IF NOT EXISTS national_subdivisions_county_idx ON national_county_subdivisions(county_geoid);
CREATE INDEX IF NOT EXISTS national_subdivisions_parent_idx ON national_county_subdivisions(parent_geoid);
CREATE INDEX IF NOT EXISTS national_subdivisions_centroid_gix ON national_county_subdivisions USING GIST(centroid);
