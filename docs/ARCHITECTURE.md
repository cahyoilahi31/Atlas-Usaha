# Architecture Documentation

## Overview

AI Spatial Recommender is a full-stack application for analyzing retail/F&B location feasibility in Indonesia using OpenStreetMap data. The system consists of a Next.js frontend and a FastAPI backend with a multi-tier caching strategy.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            USER INTERACTION                                  │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (Next.js 15)                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │   BizMap     │  │ ScorePanel   │  │  POILayers   │  │ AddressSearch │   │
│  │  (Leaflet)   │  │ (Recharts)   │  │  (Markers)   │  │  (Nominatim)  │   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘   │
│         │                │                │                │               │
│         └────────────────┼────────────────┼────────────────┘               │
│                          ▼                                                │
│              ┌───────────────────────┐                                    │
│              │   SWR Data Fetching   │                                    │
│              │  (Caching, Retry,     │                                    │
│              │   Deduplication)      │                                    │
│              └───────────┬───────────┘                                    │
└──────────────────────────┼────────────────────────────────────────────────┘
                           │
                           ▼ (HTTPS/JSON)
┌─────────────────────────────────────────────────────────────────────────────┐
│                         BACKEND (FastAPI)                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │  /score      │  │  /pois       │  │  /grid       │  │  /gaps       │   │
│  │  (Scoring)   │  │  (POI Proxy) │  │  (H3 Grid)   │  │  (Gap Analysis)│   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘   │
│         │                │                │                │               │
│         └────────────────┼────────────────┼────────────────┘               │
│                          ▼                                                │
│              ┌───────────────────────┐                                    │
│              │   ScoringEngine       │                                    │
│              │  - Feature Extraction │                                    │
│              │  - Normalization      │                                    │
│              │  - Weighted Scoring   │                                    │
│              │  - Recommendation Gen │                                    │
│              └───────────┬───────────┘                                    │
└──────────────────────────┼────────────────────────────────────────────────┘
                           │
           ┌───────────────┼───────────────┐
           ▼               ▼               ▼
    ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
    │   Overpass  │ │   Supabase  │ │   Redis     │
    │   API       │ │  (PostGIS)  │ │  (Upstash)  │
    │  (OSM Data) │ │  (Cache +   │ │  (L2 Cache) │
    │             │ │   H3 Grid)  │ │             │
    └─────────────┘ └─────────────┘ └─────────────┘
```

## Data Flow

### 1. Score Request Flow
```
User clicks map
      │
      ▼
Frontend: POST /api/score {lat, lon, city}
      │
      ▼
Backend: Check L1 (Memory) → L2 (Redis) → L3 (Supabase)
      │
      ├─ Cache HIT → Return cached score
      │
      └─ Cache MISS:
            │
            ▼
      Query Overpass API for POIs in radius
            │
            ▼
      Extract features (competitors, foot traffic, residential, roads, anchors)
            │
            ▼
      Normalize features (0-1)
            │
            ▼
      Calculate weighted score
            │
            ▼
      Generate Indonesian recommendation
            │
            ▼
      Cache result in all tiers
            │
            ▼
      Return ScoreResponse
```

### 2. POI Fetch Flow
```
Map viewport changes
      │
      ▼
Frontend: GET /api/pois?bbox=...
      │
      ▼
Backend: Check POI cache
      │
      ├─ Cache HIT → Return cached POIs
      │
      └─ Cache MISS:
            │
            ▼
      Query Overpass with bbox
            │
            ▼
      Parse & categorize elements
            │
            ▼
      Cache POIs (24h TTL)
            │
            ▼
      Return POIResponse
```

### 3. Grid/Heatmap Flow
```
Nightly GitHub Action (or on-demand)
      │
      ▼
For each H3 cell in city:
      │
      ├─ Get centroid lat/lon
      ├─ Filter POIs within max radius
      ├─ Extract features
      ├─ Compute score
      └─ Store in H3 grid cache
            │
            ▼
Frontend: GET /api/grid/{city} → Render heatmap
```

## Caching Strategy

### Three-Tier Cache

| Tier | Technology | TTL | Use Case |
|------|------------|-----|----------|
| L1 | In-Memory (Python dict) | 5 min | Ultra-fast repeated requests |
| L2 | Redis (Upstash) | 1 hr - 30 days | Shared across instances |
| L3 | Supabase (PostgreSQL) | 7-30 days | Persistent, survives restarts |

### Cache Keys

```
Score:  "score:{city}:{lat:.6f}:{lon:.6f}:{business_type?}"
POI:    "pois:{city}:{bbox_min_lat:.4f}:{bbox_min_lon:.4f}:{bbox_max_lat:.4f}:{bbox_max_lon:.4f}"
Grid:   "grid:{city}:{resolution}"
```

### Invalidation

- **Score/POI**: TTL-based expiration
- **Grid**: Recomputed nightly via GitHub Action
- **Manual**: Admin endpoint `/admin/precompute/{city}`

## Scoring Algorithm

### Feature Extraction Radii

| Factor | Radius | Weight | Direction |
|--------|--------|--------|-----------|
| Competitor Density | 300m | -25% | Negative (fewer = better) |
| Foot Traffic Proxies | 500m | +30% | Positive |
| Residential Catchment | 500m | +20% | Positive |
| Road Accessibility | 500m | +15% | Positive (closer = better) |
| Anchor Facilities | 1000m | +10% | Positive |

### Normalization

Each feature normalized to 0-1 using min-max bounds:
- Competitor density: 0-50/km² (inverse)
- Foot traffic density: 0-200/km²
- Residential population: 0-10,000
- Road distance: 0-2000m (inverse)
- Anchor count: 0-10

### Final Score

```
raw_score = Σ(normalized_feature × weight)
score = (raw_score + 0.25) / 1.0 × 100  // Maps [-0.25, 0.75] → [0, 100]
```

### Score Levels

| Score | Level | Color |
|-------|-------|-------|
| 80-100 | Sangat Layak | #22c55e |
| 60-79 | Layak | #84cc16 |
| 40-59 | Perlu Pertimbangan | #f97316 |
| 0-39 | Kurang Layak | #ef4444 |

## Technology Stack

### Frontend
- **Framework**: Next.js 15 (App Router, React 18)
- **Language**: TypeScript (strict mode)
- **Styling**: Tailwind CSS + shadcn/ui
- **Maps**: Leaflet + react-leaflet
- **Charts**: Recharts (radar chart)
- **Data Fetching**: SWR (stale-while-revalidate)
- **Validation**: Zod
- **Deployment**: Vercel

### Backend
- **Framework**: FastAPI (async, auto OpenAPI docs)
- **Language**: Python 3.11+
- **Geospatial**: H3, Shapely, pyproj
- **ML**: scikit-learn (DBSCAN clustering)
- **HTTP Client**: httpx (async)
- **Caching**: aiocache + redis + supabase
- **Validation**: Pydantic v2
- **Deployment**: Railway/Render (Docker)

### Database
- **Primary**: Supabase (PostgreSQL + PostGIS)
- **Extensions**: PostGIS, uuid-ossp
- **Tables**: Cache tables, H3 scores, POIs, Analytics

### Infrastructure
- **CI/CD**: GitHub Actions
- **Frontend Deploy**: Vercel
- **Backend Deploy**: Railway/Render
- **Cache**: Upstash Redis
- **Maps**: OpenStreetMap (Overpass API, Nominatim)
- **Tiles**: CartoDB (free, no API key)

## Security

- **CORS**: Configured for specific origins
- **Rate Limiting**: Application-level (100 req/min default)
- **RLS**: Supabase Row Level Security on all tables
- **Service Role**: Backend uses service role key for writes
- **Anon Role**: Frontend uses anon key for reads
- **Secrets**: All secrets in environment variables

## Scalability Considerations

### Horizontal Scaling
- Backend is stateless (cache in Redis/Supabase)
- Multiple API replicas can run behind load balancer
- Frontend is static (Next.js on Vercel Edge)

### Performance Optimization
- Parallel Overpass queries for different category groups
- H3 grid precomputation for instant heatmap
- SWR deduplication prevents duplicate requests
- Map clustering for >50 POIs per category

### Cost Optimization
- All external services use free tiers:
  - Overpass API: Free, rate-limited
  - Nominatim: Free, rate-limited
  - CartoDB tiles: Free
  - Supabase: Free tier (500MB DB, 1GB bandwidth)
  - Upstash Redis: Free tier (10k requests/day)
  - Vercel: Free tier (100GB bandwidth)
  - Railway/Render: Free tier (limited hours)

## Monitoring & Observability

- **Structured Logging**: structlog (JSON format)
- **Health Checks**: `/health` endpoint checks all dependencies
- **Error Tracking**: Structured error responses with codes
- **Analytics**: Score requests logged to `score_requests` table

## Future Enhancements

1. **Real-time Data**: WebSocket for live POI updates
2. **ML Scoring**: Train model on historical success/failure data
3. **User Accounts**: Save favorite locations, custom weights
4. **Export**: PDF reports, GeoJSON export
5. **Mobile App**: React Native version
6. **Multi-language**: English, regional Indonesian languages