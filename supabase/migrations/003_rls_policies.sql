-- Migration 003: RLS Policies and Security
-- Comprehensive Row Level Security policies for all tables

-- ============================================
-- ENABLE RLS ON ALL TABLES
-- ============================================

ALTER TABLE cache_general ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_score ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_poi ENABLE ROW LEVEL SECURITY;
ALTER TABLE cache_grid ENABLE ROW LEVEL SECURITY;
ALTER TABLE h3_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE pois ENABLE ROW LEVEL SECURITY;
ALTER TABLE score_requests ENABLE ROW LEVEL SECURITY;

-- ============================================
-- SERVICE ROLE POLICIES (Full Access)
-- ============================================

-- Cache tables
CREATE POLICY "service_role_all_cache_general" ON cache_general
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_cache_score" ON cache_score
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_cache_poi" ON cache_poi
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_cache_grid" ON cache_grid
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Data tables
CREATE POLICY "service_role_all_h3_scores" ON h3_scores
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_pois" ON pois
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_all_score_requests" ON score_requests
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================
-- ANON POLICIES (Public Read Access)
-- ============================================

-- H3 Scores: Public read for heatmap visualization
CREATE POLICY "anon_read_h3_scores" ON h3_scores
    FOR SELECT TO anon USING (true);

-- POIs: Public read for map display
CREATE POLICY "anon_read_pois" ON pois
    FOR SELECT TO anon USING (true);

-- Materialized view for heatmap
CREATE POLICY "anon_read_mv_h3_heatmap" ON mv_h3_heatmap
    FOR SELECT TO anon USING (true);

-- ============================================
-- AUTHENTICATED USER POLICIES (Future Use)
-- ============================================

-- Authenticated users can read all public data
CREATE POLICY "authenticated_read_h3_scores" ON h3_scores
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "authenticated_read_pois" ON pois
    FOR SELECT TO authenticated USING (true);

-- Authenticated users can log their own score requests
CREATE POLICY "authenticated_insert_own_score_requests" ON score_requests
    FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "authenticated_read_own_score_requests" ON score_requests
    FOR SELECT TO authenticated USING (
        -- In future, could add user_id column and check auth.uid() = user_id
        true
    );

-- ============================================
-- API KEY / CUSTOM ROLE POLICIES (Future Use)
-- ============================================

-- Example: API key role for external integrations
-- CREATE ROLE api_key;
-- GRANT SELECT ON h3_scores, pois TO api_key;
-- CREATE POLICY "api_key_read_h3_scores" ON h3_scores FOR SELECT TO api_key USING (true);
-- CREATE POLICY "api_key_read_pois" ON pois FOR SELECT TO api_key USING (true);

-- ============================================
-- COLUMN-LEVEL SECURITY (Future Use)
-- ============================================

-- Example: Hide sensitive columns from anon
-- ALTER TABLE score_requests ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "anon_read_score_requests_no_pii" ON score_requests
--     FOR SELECT TO anon USING (true)
--     WITH CHECK (false); -- No insert for anon
--
-- -- Create a view without PII for anon
-- CREATE VIEW public_score_requests AS
-- SELECT id, lat, lon, city, business_type, score, level, created_at
-- FROM score_requests;
-- GRANT SELECT ON public_score_requests TO anon;

-- ============================================
-- FUNCTION SECURITY
-- ============================================

-- Ensure functions run with security definer where needed
ALTER FUNCTION clean_expired_cache() SECURITY DEFINER;
ALTER FUNCTION get_h3_scores_in_bbox(TEXT, INTEGER, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) SECURITY DEFINER;
ALTER FUNCTION get_nearby_h3_scores(TEXT, INTEGER, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) SECURITY DEFINER;
ALTER FUNCTION get_h3_neighbors_scores(TEXT, INTEGER) SECURITY DEFINER;
ALTER FUNCTION refresh_h3_heatmap() SECURITY DEFINER;
ALTER FUNCTION cleanup_old_data(INTEGER) SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION clean_expired_cache() TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_h3_scores_in_bbox(TEXT, INTEGER, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO service_role, authenticated, anon;
GRANT EXECUTE ON FUNCTION get_nearby_h3_scores(TEXT, INTEGER, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO service_role, authenticated, anon;
GRANT EXECUTE ON FUNCTION get_h3_neighbors_scores(TEXT, INTEGER) TO service_role, authenticated, anon;
GRANT EXECUTE ON FUNCTION refresh_h3_heatmap() TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_old_data(INTEGER) TO service_role;

-- ============================================
-- AUDIT LOGGING (Optional)
-- ============================================

-- Create audit table for sensitive operations
CREATE TABLE IF NOT EXISTS audit_log (
    id BIGSERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    operation TEXT NOT NULL, -- INSERT, UPDATE, DELETE
    old_data JSONB,
    new_data JSONB,
    user_role TEXT,
    user_id UUID,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_log_table_time ON audit_log(table_name, created_at);
CREATE INDEX idx_audit_log_user ON audit_log(user_id);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_audit" ON audit_log FOR ALL TO service_role USING (true);
CREATE POLICY "authenticated_read_own_audit" ON audit_log
    FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Trigger function for audit logging
CREATE OR REPLACE FUNCTION audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO audit_log (table_name, operation, old_data, new_data, user_role, user_id)
    VALUES (
        TG_TABLE_NAME,
        TG_OP,
        CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
        CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
        current_setting('role', true),
        NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'sub'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Apply audit trigger to sensitive tables (optional, enable as needed)
-- CREATE TRIGGER audit_score_requests AFTER INSERT OR UPDATE OR DELETE ON score_requests
--     FOR EACH ROW EXECUTE FUNCTION audit_trigger();

-- ============================================
-- RATE LIMITING HELPER (Application Level)
-- ============================================

-- Table for tracking API usage per key/IP
CREATE TABLE IF NOT EXISTS api_usage (
    id BIGSERIAL PRIMARY KEY,
    identifier TEXT NOT NULL, -- API key hash or IP hash
    endpoint TEXT NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 1,
    window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_api_usage_identifier_endpoint_window ON api_usage(identifier, endpoint, window_start);

ALTER TABLE api_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_api_usage" ON api_usage FOR ALL TO service_role USING (true);

-- Function to check/increment rate limit
CREATE OR REPLACE FUNCTION check_rate_limit(
    p_identifier TEXT,
    p_endpoint TEXT,
    p_limit INTEGER,
    p_window_seconds INTEGER
)
RETURNS BOOLEAN AS $$
DECLARE
    v_window_start TIMESTAMPTZ := date_trunc('second', NOW()) - (p_window_seconds || ' seconds')::interval;
    v_count INTEGER;
BEGIN
    -- Clean old windows
    DELETE FROM api_usage WHERE window_start < v_window_start;

    -- Get or create current window
    INSERT INTO api_usage (identifier, endpoint, window_start, request_count)
    VALUES (p_identifier, p_endpoint, date_trunc('second', NOW()), 1)
    ON CONFLICT (identifier, endpoint, window_start)
    DO UPDATE SET request_count = api_usage.request_count + 1
    RETURNING request_count INTO v_count;

    IF v_count > p_limit THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION check_rate_limit(TEXT, TEXT, INTEGER, INTEGER) TO service_role;