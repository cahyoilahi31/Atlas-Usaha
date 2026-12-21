# AI Spatial Recommender — Retail/F&B Location Intelligence

Interactive web app for analyzing business location feasibility in Indonesia using OpenStreetMap data. Click any location to get an instant feasibility score (0-100) with detailed breakdown.

## 🎯 Features

- **Real-time Feasibility Scoring** — Click map → instant 0-100 score with radar chart breakdown
- **Multi-factor Analysis** — Competitors, foot traffic, residential catchment, road access, anchor facilities
- **Overpass API Integration** — Free, global, real-time OSM data (no API keys needed)
- **H3 Hexagonal Grid** — Pre-computed heatmaps for entire cities (Bandung, Jakarta, etc.)
- **Indonesian Language** — UI and recommendations in Bahasa Indonesia
- **Free Tier Deploy** — Vercel (frontend) + Railway/Render (API) + Supabase (PostGIS)

## 🏗️ Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│  Next.js 15 │────▶│  FastAPI     │────▶│  Overpass   │
│  + Leaflet  │     │  + scikit-learn│   │  (OSM)      │
└─────────────┘     └──────┬───────┘     └─────────────┘
                           │
                    ┌──────┴───────┐
                    │  Supabase    │
                    │  (PostGIS)   │
                    └──────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- Python 3.11+
- Supabase account (free tier)
- GitHub account

### Local Development

```bash
# 1. Clone and install frontend
cd apps/web
npm install
npm run dev

# 2. Install backend (separate terminal)
cd ../scoring-api
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # Fill in Supabase credentials
uvicorn main:app --reload --port 8000
```

### Environment Variables

**Frontend (`apps/web/.env.local`):**
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

**Backend (`apps/scoring-api/.env`):**
```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_service_role_key
REDIS_URL=redis://localhost:6379  # Optional, for caching
OVERPASS_ENDPOINT=https://overpass-api.de/api/interpreter
```

## 📊 Scoring Algorithm

| Factor | Weight | Description |
|--------|--------|-------------|
| Competitor Density | -25% | Same-category POIs in 300m (lower = better) |
| Foot Traffic Proxies | +30% | Transit, malls, offices, schools in 500m |
| Residential Catchment | +20% | Building count × household size in 500m |
| Road Accessibility | +15% | Distance to primary/secondary roads + parking |
| Anchor Facilities | +10% | Universities, hospitals, markets in 1km |

**Output**: Score 0-100 + breakdown + Bahasa Indonesia recommendation

## 🗺️ Supported Cities (Pre-computed)

- Bandung (default)
- Jakarta
- Surabaya
- Medan
- Yogyakarta
- Add more via GitHub Action

## 📁 Project Structure

```
spatial-recommender/
├── apps/
│   ├── web/                 # Next.js 15 + Leaflet + Tailwind + shadcn/ui
│   └── scoring-api/         # FastAPI + scikit-learn + H3
├── packages/
│   └── shared-types/        # TypeScript ↔ Python shared schemas
├── supabase/
│   ├── schema.sql           # PostGIS tables + indexes
│   └── migrations/          # Versioned migrations
├── .github/workflows/       # CI/CD + nightly precompute
└── docs/                    # Architecture, API, Deployment guides
```

## 🔧 Tech Stack

| Layer | Technology | Why |
|-------|------------|-----|
| Frontend | Next.js 15, React 18, TypeScript | App Router, RSC, type safety |
| Maps | Leaflet + react-leaflet | Free, no token, lightweight |
| Styling | Tailwind CSS + shadcn/ui | Utility-first, accessible components |
| Backend | FastAPI, Python 3.11 | Async, auto-docs, fast |
| ML/Geo | scikit-learn, H3, Shapely, Turf.js | Clustering, hex grids, geometry |
| Database | Supabase (PostGIS) | Free tier, PostGIS, realtime, auth |
| Caching | Upstash Redis | Serverless, free tier |
| Deploy | Vercel + Railway/Render | Free tiers, auto-deploy |

## 📈 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/score` | POST | Get feasibility score for lat/lon |
| `/pois` | GET | Fetch POIs for map layers |
| `/health` | GET | Health check |
| `/grid/:city` | GET | Pre-computed H3 grid scores |

## 🤝 Contributing

1. Fork the repo
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## 📄 License

MIT License — feel free to use for commercial or personal projects.

## 🙏 Acknowledgments

- OpenStreetMap contributors
- Overpass API maintainers
- H3 by Uber
- Leaflet, MapLibre, Turf.js communities