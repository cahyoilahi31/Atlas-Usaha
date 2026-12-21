-- Migration 002: H3 Grid Optimization
-- Adds partitioning and optimized indexes for H3 grid queries

-- ============================================
-- PARTITION H3_SCORES BY CITY (for large datasets)
-- ============================================

-- Note: Partitioning is optional and only beneficial when you have
-- millions of rows per city. For now, we keep it simple with indexes.

-- If you need partitioning later, uncomment and adjust:
--
-- CREATE TABLE h3_scores_partitioned (
--     LIKE h3_scores INCLUDING ALL
-- ) PARTITION BY LIST (city);
--
-- CREATE TABLE h3_scores_bandung PARTITION OF h3_scores_partitioned FOR VALUES IN ('bandung');
-- CREATE TABLE h3_scores_jakarta PARTITION OF h3_scores_partitioned FOR VALUES IN ('jakarta');
-- CREATE TABLE h3_scores_surabaya PARTITION OF h3_scores_partitioned FOR VALUES IN ('surabaya');
-- CREATE TABLE h3_scores_medan PARTITION OF h3_scores_partitioned FOR VALUES IN ('medan');
-- CREATE TABLE h3_scores_yogyakarta PARTITION OF h3_scores_partitioned FOR VALUES IN ('yogyakarta');
-- CREATE TABLE h3_scores_default PARTITION OF h3_scores_partitioned DEFAULT;
--
-- Then migrate data and rename tables.

-- ============================================
-- MATERIALIZED VIEW FOR FAST HEATMAP QUERIES
-- ============================================

-- Pre-aggregated view for heatmap tiles
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_h3_heatmap AS
SELECT
    city,
    resolution,
    h3_index,
    lat,
    lon,
    score,
    breakdown,
    -- Pre-compute color for frontend
    CASE
        WHEN score >= 80 THEN '#22c55e'
        WHEN score >= 60 THEN '#84cc16'
        WHEN score >= 40 THEN '#f97316'
        ELSE '#ef4444'
    END as color,
    -- Pre-compute level label
    CASE
        WHEN score >= 80 THEN 'Sangat Layak'
        WHEN score >= 60 THEN 'Layak'
        WHEN score >= 40 THEN 'Perlu Pertimbangan'
        ELSE 'Kurang Layak'
    END as level
FROM h3_scores
WHERE score IS NOT NULL;

CREATE UNIQUE INDEX idx_mv_h3_heatmap_pk ON mv_h3_heatmap(city, resolution, h3_index);
CREATE INDEX idx_mv_h3_heatmap_city_res ON mv_h3_heatmap(city, resolution);
CREATE INDEX idx_mv_h3_heatmap_score ON mv_h3_heatmap(score);

-- Function to refresh materialized view
CREATE OR REPLACE FUNCTION refresh_h3_heatmap()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_h3_heatmap;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- H3 NEIGHBOR QUERY OPTIMIZATION
-- ============================================

-- Function to get H3 neighbors efficiently
CREATE OR REPLACE FUNCTION get_h3_neighbors_scores(
    p_h3_index TEXT,
    p_k INTEGER DEFAULT 1
)
RETURNS TABLE (
    h3_index TEXT,
    city TEXT,
    resolution INTEGER,
    lat DOUBLE PRECISION,
    lon DOUBLE PRECISION,
    score INTEGER,
    breakdown JSONB,
    distance_k INTEGER
) AS $$
DECLARE
    v_city TEXT;
    v_resolution INTEGER;
BEGIN
    -- Get city and resolution from the index
    SELECT city, resolution INTO v_city, v_resolution
    FROM h3_scores
    WHERE h3_index = p_h3_index
    LIMIT 1;

    IF v_city IS NULL THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        h.h3_index,
        h.city,
        h.resolution,
        h.lat,
        h.lon,
        h.score,
        h.breakdown,
        h3.h3_distance(h.h3_index, p_h3_index) as distance_k
    FROM h3_scores h
    WHERE h.city = v_city
        AND h.resolution = v_resolution
        AND h.h3_index IN (
            SELECT * FROM h3.k_ring(p_h3_index, p_k)
        )
    ORDER BY distance_k;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- STATISTICS VIEWS
-- ============================================

-- City-level statistics
CREATE OR REPLACE VIEW v_city_stats AS
SELECT
    city,
    resolution,
    COUNT(*) as total_cells,
    MIN(score) as min_score,
    MAX(score) as max_score,
    ROUND(AVG(score)::numeric, 1) as avg_score,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY score) as median_score,
    COUNT(*) FILTER (WHERE score >= 80) as sangat_layak_count,
    COUNT(*) FILTER (WHERE score BETWEEN 60 AND 79) as layak_count,
    COUNT(*) FILTER (WHERE score BETWEEN 40 AND 59) as perlu_pertimbangan_count,
    COUNT(*) FILTER (WHERE score < 40) as kurang_layak_count,
    MAX(computed_at) as last_computed
FROM h3_scores
GROUP BY city, resolution;

-- Category distribution in POIs
CREATE OR REPLACE VIEW v_poi_category_stats AS
SELECT
    city,
    category_group,
    category,
    COUNT(*) as count,
    MIN(fetched_at) as first_seen,
    MAX(fetched_at) as last_updated
FROM pois
GROUP BY city, category_group, category
ORDER BY city, category_group, count DESC;

-- ============================================
-- CLEANUP FUNCTION FOR OLD DATA
-- ============================================

CREATE OR REPLACE FUNCTION cleanup_old_data(p_older_than_days INTEGER DEFAULT 90)
RETURNS void AS $$
DECLARE
    v_cutoff TIMESTAMPTZ := NOW() - (p_older_than_days || ' days')::interval;
BEGIN
    -- Clean old score requests (keep analytics but remove PII)
    DELETE FROM score_requests
    WHERE created_at < v_cutoff
    AND (user_agent IS NOT NULL OR ip_hash IS NOT NULL);

    -- Clean old POIs (keep latest per OSM ID)
    DELETE FROM pois p1
    WHERE p1.fetched_at < v_cutoff
    AND EXISTS (
        SELECT 1 FROM pois p2
        WHERE p2.osm_type = p1.osm_type
        AND p2.osm_id = p1.osm_id
        AND p2.fetched_at > p1.fetched_at
    );

    RAISE NOTICE 'Cleanup completed for data older than % days', p_older_than_days;
END;
$$ LANGUAGE plpgsql;