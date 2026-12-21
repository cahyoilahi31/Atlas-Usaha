# API Reference

Base URL: `https://api.spatial-recommender.com` (production) or `http://localhost:8000` (development)

## Authentication

Currently no authentication required for public endpoints. Rate limiting applies (100 requests/minute per IP).

For production deployments with higher limits, API key authentication can be added.

## Endpoints

### Health Check

```http
GET /health
```

**Response (200):**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2024-01-15T10:30:00Z",
  "services": {
    "overpass": true,
    "cache": true,
    "supabase": true
  }
}
```

### Get Feasibility Score

```http
POST /score
Content-Type: application/json

{
  "lat": -6.9175,
  "lon": 107.6191,
  "city": "bandung"
}
```

**Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| lat | number | Yes | Latitude (-90 to 90) |
| lon | number | Yes | Longitude (-180 to 180) |
| city | string | No | City context (bandung, jakarta, surabaya, medan, yogyakarta) |
| business_type | string | No | Business type hint (cafe, restaurant, convenience, laundry, beauty) |

**Response (200):**
```json
{
  "score": 72,
  "breakdown": {
    "competitor_density": 0.65,
    "foot_traffic_density": 0.82,
    "residential_population": 0.71,
    "road_accessibility": 0.88,
    "anchor_facilities": 0.45
  },
  "recommendation": "Layak (72/100).\nLokasi ini layak dengan pertimbangan minor.\nKelebihan: Akses Pelanggan (82/100).\nRisiko: Fasilitas Pendukung (45/100).\nSaran: Cocok untuk kafe malam dengan target pelajar/pekerja. Banyak kompetitor - diferensiasi dengan konsep unik/produk signature. Parkir terbatas - pertimbangkan layanan antar/ambil atau kolaborasi parkir tetangga.",
  "level": "Layak",
  "details": {
    "competitor_count": 8,
    "foot_traffic_count": 45,
    "residential_estimate": 8500,
    "nearest_road_m": 120.5,
    "anchor_count": 3,
    "radii_m": {
      "competitors": 300,
      "foot_traffic": 500,
      "residential": 500,
      "roads": 500,
      "anchors": 1000
    }
  },
  "location": { "lat": -6.9175, "lon": 107.6191 },
  "computed_at": "2024-01-15T10:30:00Z",
  "cached": false
}
```

**Error Responses:**
- 400: Invalid coordinates
- 429: Rate limit exceeded
- 500: Internal server error
- 503: Upstream service unavailable

### Get POIs for Map

```http
GET /pois?minLat=-6.93&minLon=107.60&maxLat=-6.90&maxLon=107.64&categories=cafe,restaurant
```

**Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| minLat | number | Yes | Minimum latitude |
| minLon | number | Yes | Minimum longitude |
| maxLat | number | Yes | Maximum latitude |
| maxLon | number | Yes | Maximum longitude |
| categories | string | No | Comma-separated category IDs |

**Response (200):**
```json
{
  "pois": [
    {
      "id": "node123456",
      "lat": -6.9180,
      "lon": 107.6185,
      "name": "Kopi Kenangan",
      "category": "cafe",
      "tags": {
        "amenity": "cafe",
        "name": "Kopi Kenangan",
        "brand": "Kopi Kenangan"
      },
      "distance": 150.3
    }
  ],
  "categories": [
    {
      "id": "cafe",
      "name": "Kafe",
      "query": "[\"amenity\"=\"cafe\"]",
      "color": "#ef4444",
      "icon": "☕",
      "group": "competitors"
    }
  ],
  "bbox": {
    "minLat": -6.93,
    "minLon": 107.60,
    "maxLat": -6.90,
    "maxLon": 107.64
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Get Pre-computed H3 Grid

```http
GET /grid/bandung?resolution=8
```

**Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| city | string | Yes (path) | City ID |
| resolution | integer | No | H3 resolution (7-10, default from city config) |

**Response (200):**
```json
{
  "city": "bandung",
  "resolution": 8,
  "cells": [
    {
      "h3_index": "88283082dffffffff",
      "lat": -6.9175,
      "lon": 107.6191,
      "score": 72,
      "breakdown": {
        "competitor_density": 0.65,
        "foot_traffic_density": 0.82,
        "residential_population": 0.71,
        "road_accessibility": 0.88,
        "anchor_facilities": 0.45
      },
      "resolution": 8
    }
  ],
  "bbox": {
    "minLat": -7.1,
    "minLon": 107.4,
    "maxLat": -6.7,
    "maxLon": 107.85
  },
  "computed_at": "2024-01-15T02:00:00Z"
}
```

### Get Competitor Gaps

```http
GET /gaps/bandung?resolution=8&opportunity_threshold=500
```

**Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| city | string | Yes (path) | City ID |
| resolution | integer | No | H3 resolution (7-10) |
| opportunity_threshold | integer | No | Distance threshold for "opportunity" label (meters) |

**Response (200):**
```json
{
  "city": "bandung",
  "resolution": 8,
  "competitor_count": 156,
  "saturation_analysis": {
    "city": "bandung",
    "total_hex_cells": 2847,
    "competitor_count": 156,
    "saturation_index": 0.12,
    "label_distribution": {
      "SATURATED": 342,
      "LOW_COMPETITION": 1205,
      "OPPORTUNITY": 1300
    },
    "opportunity_percentage": 45.7,
    "low_competition_percentage": 42.3,
    "saturated_percentage": 12.0,
    "avg_competitors_per_cell": 0.05
  },
  "gaps": [
    {
      "h3_index": "88283082dffffffff",
      "lat": -6.9175,
      "lon": 107.6191,
      "label": "OPPORTUNITY",
      "nearest_competitor_m": 850.3,
      "competitor_count_nearby": 0
    }
  ],
  "computed_at": "2024-01-15T10:30:00Z"
}
```

### Get Supported Cities

```http
GET /cities
```

**Response (200):**
```json
[
  {
    "id": "bandung",
    "name": "Bandung",
    "center": { "lat": -6.9175, "lon": 107.6191 },
    "zoom": 12,
    "bbox": { "minLat": -7.1, "minLon": 107.4, "maxLat": -6.7, "maxLon": 107.85 },
    "h3_resolution": 8
  }
]
```

### Get Algorithm Info

```http
GET /algorithm
```

**Response (200):**
```json
{
  "weights": {
    "competitor_density": -0.25,
    "foot_traffic_density": 0.30,
    "residential_population": 0.20,
    "road_accessibility": 0.15,
    "anchor_facilities": 0.10
  },
  "normalization_bounds": {
    "competitor_density": { "min": 0, "max": 50, "inverse": true },
    "foot_traffic_density": { "min": 0, "max": 200, "inverse": false },
    "residential_population": { "min": 0, "max": 10000, "inverse": false },
    "road_distance": { "min": 0, "max": 2000, "inverse": true },
    "anchor_count": { "min": 0, "max": 10, "inverse": false }
  },
  "radii_meters": {
    "competitors": 300,
    "foot_traffic": 500,
    "residential": 500,
    "roads": 500,
    "anchors": 1000
  },
  "score_levels": [
    { "label": "Sangat Layak", "min": 80, "max": 100, "color": "#22c55e" },
    { "label": "Layak", "min": 60, "max": 79, "color": "#84cc16" },
    { "label": "Perlu Pertimbangan", "min": 40, "max": 59, "color": "#f97316" },
    { "label": "Kurang Layak", "min": 0, "max": 39, "color": "#ef4444" }
  ],
  "poi_categories": {
    "competitors": ["cafe", "restaurant", "convenience", "laundry", "bakery", "beauty"],
    "foot_traffic": ["bus_stop", "train_station", "mall", "office", "university", "school", "hospital", "market", "clinic", "pharmacy"],
    "residential": ["residential", "apartments"],
    "roads": ["primary", "secondary", "tertiary", "parking"],
    "anchors": ["university_large", "hospital_large", "market_large", "mall_large"]
  },
  "constants": {
    "avg_household_size": 3.8,
    "building_density_per_ha": 25
  }
}
```

### Admin: Trigger Precompute

```http
POST /admin/precompute/bandung?resolution=8
```

**Response (200):**
```json
{
  "message": "Precomputation started for bandung at resolution 8",
  "city": "bandung",
  "resolution": 8,
  "started_at": "2024-01-15T10:30:00Z"
}
```

## Category Reference

### Competitors (Negative Weight)
| ID | Name | Overpass Query |
|----|------|----------------|
| cafe | Kafe | `["amenity"="cafe"]` |
| restaurant | Restoran | `["amenity"="restaurant"]` |
| convenience | Minimarket | `["shop"="convenience"]` |
| laundry | Laundry | `["shop"="laundry"]` |
| bakery | Toko Roti | `["shop"="bakery"]` |
| beauty | Salon/Kosmetik | `["shop"="beauty"]` |

### Foot Traffic Proxies (Positive Weight)
| ID | Name | Overpass Query |
|----|------|----------------|
| bus_stop | Halte Bus | `["highway"="bus_stop"]` |
| train_station | Stasiun | `["railway"="station"]` |
| mall | Mal | `["shop"="mall"]` |
| office | Kantor | `["office"="company"]` |
| university | Universitas | `["amenity"="university"]` |
| school | Sekolah | `["amenity"="school"]` |
| hospital | Rumah Sakit | `["amenity"="hospital"]` |
| market | Pasar | `["amenity"="marketplace"]` |
| clinic | Klinik | `["amenity"="clinic"]` |
| pharmacy | Apotek | `["amenity"="pharmacy"]` |

### Residential (Positive Weight)
| ID | Name | Overpass Query |
|----|------|----------------|
| residential | Perumahan | `["landuse"="residential"]` |
| apartments | Apartemen | `["building"="apartments"]` |

### Roads (Positive Weight)
| ID | Name | Overpass Query |
|----|------|----------------|
| primary | Jalan Utama | `["highway"="primary"]` |
| secondary | Jalan Sekunder | `["highway"="secondary"]` |
| tertiary | Jalan Kolektor | `["highway"="tertiary"]` |
| parking | Parkir | `["amenity"="parking"]` |

### Anchor Facilities (Positive Weight)
| ID | Name | Overpass Query |
|----|------|----------------|
| university_large | Univ. Besar | `["amenity"="university"]["name"~".*"]` |
| hospital_large | RS Besar | `["amenity"="hospital"]["emergency"="yes"]` |
| market_large | Pasar Besar | `["amenity"="marketplace"]["building"="yes"]` |
| mall_large | Mal Besar | `["shop"="mall"]["building"="yes"]` |

## Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| INVALID_COORDINATES | 400 | Latitude/longitude out of valid range |
| INVALID_BBOX | 400 | Bounding box invalid or too large |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| OVERPASS_ERROR | 502 | Overpass API error |
| CACHE_ERROR | 500 | Cache backend error |
| INTERNAL_ERROR | 500 | Unexpected server error |
| SERVICE_UNAVAILABLE | 503 | Upstream dependency down |

## Rate Limits

| Tier | Requests | Window |
|------|----------|--------|
| Default | 100 | 60 seconds |
| Authenticated (future) | 1000 | 60 seconds |

Headers returned:
- `X-RateLimit-Limit`: Max requests
- `X-RateLimit-Remaining`: Remaining requests
- `X-RateLimit-Reset`: Unix timestamp when limit resets

## Example Usage

### JavaScript/TypeScript
```typescript
async function getScore(lat: number, lon: number, city = 'bandung') {
  const response = await fetch('/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lon, city })
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail);
  }
  
  return response.json();
}

// Usage
const score = await getScore(-6.9175, 107.6191);
console.log(`Skor: ${score.score}/100 (${score.level})`);
console.log(score.recommendation);
```

### Python
```python
import httpx

async def get_score(lat: float, lon: float, city: str = "bandung"):
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "http://localhost:8000/score",
            json={"lat": lat, "lon": lon, "city": city},
            timeout=30.0
        )
        response.raise_for_status()
        return response.json()

# Usage
score = await get_score(-6.9175, 107.6191)
print(f"Skor: {score['score']}/100 ({score['level']})")
```

### cURL
```bash
# Get score
curl -X POST http://localhost:8000/score \
  -H "Content-Type: application/json" \
  -d '{"lat": -6.9175, "lon": 107.6191, "city": "bandung"}'

# Get POIs
curl "http://localhost:8000/pois?minLat=-6.93&minLon=107.60&maxLat=-6.90&maxLon=107.64"

# Get grid
curl "http://localhost:8000/grid/bandung"

# Health check
curl http://localhost:8000/health
```