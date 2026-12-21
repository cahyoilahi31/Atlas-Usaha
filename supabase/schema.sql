-- Supabase Schema for Spatial Recommender
-- Run this in Supabase SQL Editor

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;
CREATE EXTENSION IF NOT EXISTS h3_pg;  -- If available, otherwise use manual H3 functions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- CACHE TABLES
-- ============================================

-- Generic cache table (used by tiered cache)
CREATE TABLE IF NOT EXISTS cache_general (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    cache_type TEXT NOT NULL DEFAULT 'general',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cache_general_expires ON cache_general(expires_at);
CREATE INDEX IF NOT EXISTS idx_cache_general_type ON cache_general(cache_type);

-- Score cache
CREATE TABLE IF NOT EXISTS cache_score (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    city TEXT NOT NULL,
    business_type TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cache_score_expires ON cache_score(expires_at);
CREATE INDEX IF NOT EXISTS idx_cache_score_location ON cache_score(lat, lon);
CREATE INDEX IF NOT EXISTS idx_cache_score_city ON cache_score(city);

-- POI cache
CREATE TABLE IF NOT EXISTS cache_poi (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    bbox_min_lat DOUBLE PRECISION NOT NULL,
    bbox_min_lon DOUBLE PRECISION NOT NULL,
    bbox_max_lat DOUBLE PRECISION NOT NULL,
    bbox_max_lon DOUBLE PRECISION NOT NULL,
    categories TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cache_poi_expires ON cache_poi(expires_at);
CREATE INDEX IF NOT EXISTS idx_cache_poi_bbox ON cache_poi(bbox_min_lat, bbox_min_lon, bbox_max_lat, bbox_max_lon);

-- Grid cache (pre-computed H3 scores)
CREATE TABLE IF NOT EXISTS cache_grid (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    city TEXT NOT NULL,
    resolution INTEGER NOT NULL,
    cell_count INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cache_grid_expires ON cache_grid(expires_at);
CREATE INDEX IF NOT EXISTS idx_cache_grid_city_res ON cache_grid(city, resolution);

-- ============================================
-- H3 GRID TABLES (for pre-computed scores)
-- ============================================

-- H3 cells with scores
CREATE TABLE IF NOT EXISTS h3_scores (
    h3_index TEXT PRIMARY KEY,
    city TEXT NOT NULL,
    resolution INTEGER NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    breakdown JSONB NOT NULL,
    competitor_count INTEGER,
    foot_traffic_count INTEGER,
    residential_estimate INTEGER,
    nearest_road_m DOUBLE PRECISION,
    anchor_count INTEGER,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Spatial index for fast bbox queries
CREATE INDEX IF NOT EXISTS idx_h3_scores_city_res ON h3_scores(city, resolution);
CREATE INDEX IF NOT EXISTS idx_h3_scores_score ON h3_scores(score);
CREATE INDEX IF NOT EXISTS idx_h3_scores_location ON h3_scores(lat, lon);

-- Add geometry column for PostGIS spatial queries
SELECT AddGeometryColumn('h3_scores', 'geom', 4326, 'POINT', 2);
CREATE INDEX IF NOT EXISTS idx_h3_scores_geom ON h3_scores USING GIST(geom);

-- Update geometry from lat/lon
UPDATE h3_scores SET geom = ST_SetSRID(ST_MakePoint(lon, lat), 4326)
WHERE geom IS NULL;

-- Trigger to keep geometry updated
CREATE OR REPLACE FUNCTION update_h3_scores_geom()
RETURNS TRIGGER AS $$
BEGIN
    NEW.geom = ST_SetSRID(ST_MakePoint(NEW.lon, NEW.lat), 4326);
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_h3_scores_geom ON h3_scores;
CREATE TRIGGER trigger_update_h3_scores_geom
    BEFORE INSERT OR UPDATE ON h3_scores
    FOR EACH ROW EXECUTE FUNCTION update_h3_scores_geom();

-- ============================================
-- POI TABLES (optional: for persistent POI storage)
-- ============================================

CREATE TABLE IF NOT EXISTS pois (
    id TEXT PRIMARY KEY,
    osm_type TEXT NOT NULL,  -- node, way, relation
    osm_id BIGINT NOT NULL,
    name TEXT,
    category TEXT NOT NULL,
    category_group TEXT NOT NULL,
    tags JSONB,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    geom GEOMETRY(POINT, 4326),
    city TEXT,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pois_category ON pois(category);
CREATE INDEX IF NOT EXISTS idx_pois_category_group ON pois(category_group);
CREATE INDEX IF NOT EXISTS idx_pois_city ON pois(city);
CREATE INDEX IF NOT EXISTS idx_pois_geom ON pois USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_pois_fetched ON pois(fetched_at);

-- ============================================
-- ANALYTICS / LOGGING
-- ============================================

CREATE TABLE IF NOT EXISTS score_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    city TEXT,
    business_type TEXT,
    score INTEGER,
    level TEXT,
    user_agent TEXT,
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_score_requests_created ON score_requests(created_at);
CREATE INDEX IF NOT EXISTS idx_score_requests_city ON score_requests(city);
CREATE INDEX IF NOT EXISTS idx_score_requests_score ON score_requests(score);

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================

-- Enable RLS on all tables
ALTER TABLE cache_general ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_score ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_poi ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_grid ENABLE ROW LEVEL SECURITY;
ALTER TABLE h3_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE pois ENABLE ROW LEVEL SECURITY;
ALTER TABLE score_requests ENABLE ROW LEVEL SECURITY;

-- Policies: Allow service role full access, anon read-only for public tables
-- Service role policies (full access)
CREATE POLICY "Service role full access" ON cache_general FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON cache_score FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON cache_poi FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON cache_grid FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON h3_scores FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON pois FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON score_requests FOR ALL USING (auth.role() = 'service_role');

-- Anon policies (read-only for public data)
CREATE POLICY "Anon read h3_scores" ON h3_scores FOR SELECT USING (auth.role() = 'anon');
CREATE POLICY "Anon read pois" ON pois FOR SELECT USING (auth.role() = 'anon');

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Clean expired cache entries
CREATE OR REPLACE FUNCTION clean_expired_cache()
RETURNS void AS $$
BEGIN
    DELETE FROM cache_general WHERE expires_at IS NOT NULL AND expires_at < NOW();
    DELETE FROM cache_score WHERE expires_at IS NOT NULL AND expires_at < NOW();
    DELETE FROM cache_poi WHERE expires_at IS NOT NULL AND expires_at < NOW();
    DELETE FROM cache_grid WHERE expires_at IS NOT NULL AND expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Get H3 scores within bounding box
CREATE OR REPLACE FUNCTION get_h3_scores_in_bbox(
    p_city TEXT,
    p_resolution INTEGER,
    p_min_lat DOUBLE PRECISION,
    p_min_lon DOUBLE PRECISION,
    p_max_lat DOUBLE PRECISION,
    p_max_lon DOUBLE PRECISION
)
RETURNS TABLE (
    h3_index TEXT,
    lat DOUBLE PRECISION,
    lon DOUBLE PRECISION,
    score INTEGER,
    breakdown JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        h3_index,
        lat,
        lon,
        score,
        breakdown
    FROM h3_scores
    WHERE city = p_city
        AND resolution = p_resolution
        AND lat BETWEEN p_min_lat AND p_max_lat
        AND lon BETWEEN p_min_lon AND p_max_lon;
END;
$$ LANGUAGE plpgsql;

-- Get nearby H3 scores
CREATE OR REPLACE FUNCTION get_nearby_h3_scores(
    p_city TEXT,
    p_resolution INTEGER,
    p_lat DOUBLE PRECISION,
    p_lon DOUBLE PRECISION,
    p_radius_m DOUBLE PRECISION
)
RETURNS TABLE (
    h3_index TEXT,
    lat DOUBLE PRECISION,
    lon DOUBLE PRECISION,
    score INTEGER,
    breakdown JSONB,
    distance_m DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        h3_index,
        lat,
        lon,
        score,
        breakdown,
        ST_Distance(
            ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography,
            ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography
        ) as distance_m
    FROM h3_scores
    WHERE city = p_city
        AND resolution = p_resolution
        AND ST_DWithin(
            ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography,
            ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography,
            p_radius_m
        )
    ORDER BY distance_m;
END;
$$ LANGUAGE plpgsql;