# Scoring Algorithm Documentation

## Overview

The AI Spatial Recommender uses a transparent, rule-based scoring algorithm to evaluate retail/F&B location feasibility. The algorithm combines five spatial factors with predefined weights, normalizes each to a 0-1 scale, and computes a weighted sum mapped to 0-100.

## Algorithm Summary

```
SCORE = ((Σ normalized_feature_i × weight_i) + 0.25) / 1.0 × 100
```

Where weights sum to 1.0 (including negative weight for competitors).

## Factors & Weights

| Factor | Weight | Radius | Direction | Description |
|--------|--------|--------|-----------|-------------|
| **Competitor Density** | -25% | 300m | Negative | Count of same-category businesses nearby |
| **Foot Traffic Proxies** | +30% | 500m | Positive | Transit, malls, offices, schools, hospitals |
| **Residential Catchment** | +20% | 500m | Positive | Estimated population in residential areas |
| **Road Accessibility** | +15% | 500m | Positive | Distance to primary/secondary roads + parking |
| **Anchor Facilities** | +10% | 1000m | Positive | Major universities, hospitals, markets, malls |

## Detailed Factor Computation

### 1. Competitor Density (Negative Weight)

**Radius**: 300 meters
**Categories**: cafe, restaurant, convenience, laundry, bakery, beauty

```python
competitor_count = count_pois_in_radius(lat, lon, 300, COMPETITOR_CATEGORIES)
competitor_density = competitor_count / (π × 300² / 1,000,000)  # per km²
```

**Normalization** (inverse: fewer competitors = better):
```python
normalized = 1 - clamp((density - 0) / (50 - 0), 0, 1)
# 0 competitors/km² → 1.0 (best)
# 50 competitors/km² → 0.0 (worst)
```

**Rationale**: 300m captures immediate competition for walk-in retail/F&B. High density indicates market saturation.

### 2. Foot Traffic Proxies (Positive Weight)

**Radius**: 500 meters
**Categories**: bus_stop, train_station, mall, office, university, school, hospital, market, clinic, pharmacy

```python
foot_traffic_count = count_pois_in_radius(lat, lon, 500, FOOT_TRAFFIC_CATEGORIES)
foot_traffic_density = foot_traffic_count / (π × 500² / 1,000,000)  # per km²
```

**Normalization**:
```python
normalized = clamp((density - 0) / (200 - 0), 0, 1)
# 0/km² → 0.0
# 200/km² → 1.0 (best)
```

**Rationale**: 500m captures comfortable walking distance. These POI types generate consistent pedestrian flow.

### 3. Residential Catchment (Positive Weight)

**Radius**: 500 meters
**Categories**: residential (landuse), apartments (building)

Two estimation methods, using maximum:

**Method A: Building Count**
```python
building_count = count_pois_in_radius(lat, lon, 500, RESIDENTIAL_CATEGORIES)
pop_estimate_a = building_count × 3.8  # avg household size
```

**Method B: Area-Based**
```python
area_ha = (π × 500²) / 10,000  # hectares in 500m radius
pop_estimate_b = area_ha × 25 × 3.8  # buildings/ha × household size
```

**Final**: `residential_population = max(pop_estimate_a, pop_estimate_b)`

**Normalization**:
```python
normalized = clamp((population - 0) / (10000 - 0), 0, 1)
# 0 people → 0.0
# 10,000 people → 1.0 (best)
```

**Rationale**: Residential areas provide consistent daily customer base. 500m = ~6 min walk.

### 4. Road Accessibility (Positive Weight)

**Radius**: 500 meters
**Categories**: primary, secondary, tertiary (highway), parking

```python
road_distances = [haversine(lat, lon, poi.lat, poi.lon) for poi in ROAD_POIS]
nearest_road_m = min(road_distances) if road_distances else 2000
parking_count = count_pois_in_radius(lat, lon, 500, ["parking"])
```

**Normalization** (inverse: closer = better):
```python
normalized = 1 - clamp((nearest_road_m - 0) / (2000 - 0), 0, 1)
# 0m (on road) → 1.0 (best)
# 2000m → 0.0 (worst)
```

**Rationale**: Good road access enables customer visits, deliveries, and logistics. Parking availability is bonus.

### 5. Anchor Facilities (Positive Weight)

**Radius**: 1000 meters
**Categories**: university_large, hospital_large, market_large, mall_large

```python
anchor_count = count_pois_in_radius(lat, lon, 1000, ANCHOR_CATEGORIES)
```

**Normalization**:
```python
normalized = clamp((anchor_count - 0) / (10 - 0), 0, 1)
# 0 anchors → 0.0
# 10 anchors → 1.0 (best)
```

**Rationale**: Major facilities draw large, consistent crowds from wider area. 1km = ~12 min walk or short drive.

## Score Calculation

### Raw Score
```python
raw_score = (
    normalized_competitor × (-0.25) +
    normalized_foot_traffic × 0.30 +
    normalized_residential × 0.20 +
    normalized_road × 0.15 +
    normalized_anchor × 0.10
)
# Range: -0.25 to +0.75
```

### Final Score (0-100)
```python
score = int((raw_score + 0.25) / 1.0 × 100)
score = clamp(score, 0, 100)
```

### Score Levels

| Score | Level | Color | Interpretation |
|-------|-------|-------|----------------|
| 80-100 | Sangat Layak | #22c55e | Strong location, minimal risks |
| 60-79 | Layak | #84cc16 | Good location, minor considerations |
| 40-59 | Perlu Pertimbangan | #f97316 | Mixed signals, needs analysis |
| 0-39 | Kurang Layak | #ef4444 | Significant challenges |

## Recommendation Generation

The system generates Indonesian-language recommendations combining:

1. **Level description** (based on score)
2. **Strongest factor** (highest normalized value)
2. **Weakest factor** (lowest normalized value)
3. **Business-specific advice** (based on business_type parameter)

### Template
```
{LEVEL} ({SCORE}/100).
{LEVEL_DESCRIPTION}
Kelebihan: {STRONGEST_FACTOR} ({VALUE}/100).
Risiko: {WEAKEST_FACTOR} ({VALUE}/100).
{BUSINESS_ADVICE}
```

### Business-Specific Advice Examples

**Cafe**:
- High foot traffic → "Cocok untuk kafe malam dengan target pelajar/pekerja."
- High competitors → "Banyak kompetitor - diferensiasi dengan konsep unik/produk signature."
- No parking → "Parkir terbatas - pertimbangkan layanan antar/ambil."

**Restaurant**:
- High residential → "Area residensial padat - cocok untuk keluarga/makan siang."
- Poor road access → "Akses jalan terbatas - pastikan parkir memadai."
- Good anchors → "Dekat fasilitas besar - potensi tangkap pelanggan transit."

**Convenience Store**:
- High residential → "Sangat cocok - kebutuhan harian warga sekitar tinggi."
- High competitors → "Kompetitor minimarket banyak - fokus pada produk lokal/unik."
- Good roads → "Akses baik - cocok untuk format drive-thru/parkir mudah."

## Parameter Sensitivity

### Weight Changes Impact

| Weight Change | Effect on Score Range |
|---------------|----------------------|
| Competitor: -0.25 → -0.30 | More penalty for competition |
| Foot Traffic: 0.30 → 0.35 | More reward for accessibility |
| Residential: 0.20 → 0.25 | More reward for population |
| Road: 0.15 → 0.10 | Less importance on road access |
| Anchors: 0.10 → 0.15 | More reward for major facilities |

### Normalization Bounds Impact

Tighter bounds (lower max) → easier to achieve high normalized values → higher scores overall.

Current bounds based on Indonesian urban analysis:
- Competitor max: 50/km² (dense commercial areas)
- Foot traffic max: 200/km² (CBD/transit hubs)
- Residential max: 10,000 (dense urban neighborhoods)
- Road max: 2000m (remote areas)
- Anchors max: 10 (university/hospital districts)

## Validation & Testing

### Unit Tests (Backend)
```python
def test_scoring_known_locations():
    # Known good location (Cihampelas, Bandung)
    score = engine.score_location(-6.925, 107.605, "bandung")
    assert score.score >= 70
    assert score.level in ["Layak", "Sangat Layak"]
    
    # Known poor location (remote residential)
    score = engine.score_location(-6.955, 107.642, "bandung")
    assert score.score <= 50
    assert score.level in ["Perlu Pertimbangan", "Kurang Layak"]
```

### Sensitivity Analysis
```python
def test_weight_sensitivity():
    base_weights = ENGINE.WEIGHTS.copy()
    for factor, weight in base_weights.items():
        for delta in [-0.05, +0.05]:
            test_weights = base_weights.copy()
            test_weights[factor] += delta
            # Renormalize
            total = sum(test_weights.values())
            test_weights = {k: v/total for k, v in test_weights.items()}
            # Score sample locations
            scores = [engine.score_with_weights(loc, test_weights) for loc in TEST_LOCATIONS]
            # Check rank correlation with base
            assert spearman_rank_correlation(base_scores, scores) > 0.9
```

## Limitations & Future Improvements

### Current Limitations
1. **Static weights** - Same for all business types
2. **No demographic data** - Uses building count as population proxy
3. **No temporal patterns** - Doesn't account for day/night differences
4. **No competitor quality** - Counts all competitors equally
5. **No rental/land cost** - Purely spatial analysis

### Planned Enhancements
1. **Business-type specific weights** - Configurable per category
2. **Demographic integration** - BPS census data, telco mobility
3. **Temporal scoring** - Day vs night, weekday vs weekend
4. **Competitor quality scoring** - Ratings, review count, chain vs independent
5. **Economic factors** - Land price estimates, rental trends
6. **ML-based scoring** - Train on historical business success/failure data

## References

- **H3 Hierarchical Grid**: Uber Engineering
- **DBSCAN Clustering**: Ester et al. (1996)
- **OSM/Overpass API**: OpenStreetMap Foundation
- **Indonesian Urban Planning**: BPS, Ministry of Public Works
- **Retail Location Theory**: Huff Model, Reilly's Law