# Deployment Guide

## Konfigurasi saat ini

Frontend Next.js memakai rute `/api` sebagai penghubung ke FastAPI. Set `API_URL`
pada **runtime** frontend ke alamat backend yang dapat dijangkau server frontend.
Set `SITE_URL` ke URL publik website sebelum build untuk metadata dan tautan sosial.
Jangan gunakan `localhost:8000` pada hosting terpisah. Data snapshot Bandung
(`bandung-osm.json.gz`, `bandung-roads.json.gz`, dan
`bandung-population.json.gz`) harus ikut dalam image backend.

Pilihan Docker Compose memakai `docker compose up --build -d` dan menerbitkan
frontend pada `127.0.0.1:3000` secara bawaan. Untuk akses publik, pasang reverse
proxy HTTPS di depan port tersebut. Docker Compose ini menjalankan FastAPI dan
Next.js dengan data Bandung lokal. Supabase dan Redis bersifat opsional.

Untuk Vercel dan Railway, atur `API_URL` pada lingkungan frontend ke URL publik
Railway. Atur `SITE_URL` ke domain frontend. Workflow GitHub memerlukan secrets
Vercel dan Railway sebelum auto deploy diaktifkan. Verifikasi `/api/health`,
`/api/pois`, dan skor lokasi Bandung setelah layanan tersedia.

Pada backend produksi, `/admin/precompute/{city}` hanya tersedia jika
`ADMIN_API_KEY` diatur dan dikirim dalam header `X-Admin-Key`. Tanpa kunci,
endpoint mengembalikan 404. Endpoint `/debug/score` juga mengembalikan 404.

This guide covers deploying the Spatial Recommender to production using free-tier services.

## Architecture Overview

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Vercel    │────▶│  Railway/   │────▶│  Supabase   │
│  (Frontend) │     │  Render     │     │  (PostGIS)  │
│             │     │  (Backend)  │     │             │
└─────────────┘     └─────────────┘     └─────────────┘
                           │
                    ┌──────┴──────┐
                    │  Upstash    │
                    │   Redis     │
                    └─────────────┘
```

## Prerequisites

- GitHub account
- Vercel account (free)
- Railway or Render account (free)
- Supabase account (free)
- Upstash Redis account (free)
- Node.js 20+ and Python 3.11+ locally

## Step 1: Supabase Setup

### 1.1 Create Project
1. Go to [supabase.com](https://supabase.com) and create a new project
2. Choose a region close to Indonesia (Singapore recommended)
3. Save the project URL and API keys

### 1.2 Run Migrations
In Supabase SQL Editor, run these files in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_h3_grid.sql`
3. `supabase/migrations/003_rls_policies.sql`

### 1.3 Seed Data (Optional)
Run `supabase/seed.sql` to add sample H3 scores and POIs for Bandung.

### 1.4 Get Credentials
From Project Settings → API:
- `SUPABASE_URL` (Project URL)
- `SUPABASE_SERVICE_KEY` (service_role key - **keep secret!**)
- `SUPABASE_ANON_KEY` (anon public key)

## Step 2: Upstash Redis Setup

1. Go to [upstash.com](https://upstash.com) and create a free Redis database
2. Choose region: Asia Pacific (Singapore)
3. Copy the `REDIS_URL` (format: `rediss://:password@host:port`)

## Step 3: Backend Deployment (Railway)

### 3.1 Connect Repository
1. Go to [railway.app](https://railway.app)
2. New Project → Deploy from GitHub repo
3. Select your fork of spatial-recommender

### 3.2 Configure Service
- **Root Directory**: `apps/scoring-api`
- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`

### 3.3 Environment Variables
Add these in Railway Variables tab:

```bash
# App
APP_NAME=Spatial Recommender API
APP_VERSION=1.0.0
DEBUG=false
ENVIRONMENT=production

# Server (Railway sets PORT automatically)
HOST=0.0.0.0

# CORS (add your Vercel domain)
CORS_ORIGINS=https://your-app.vercel.app,https://spatial-recommender.vercel.app

# Overpass
OVERPASS_ENDPOINT=https://overpass-api.de/api/interpreter
OVERPASS_TIMEOUT=30
OVERPASS_MAX_RETRIES=3
OVERPASS_RATE_LIMIT=1.0

# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
SUPABASE_ANON_KEY=your-anon-key

# Redis
REDIS_URL=rediss://:password@host:port

# Scoring
SCORE_CACHE_ENABLED=true
POI_CACHE_ENABLED=true
GRID_PRECOMPUTE_ENABLED=true

# Cities
SUPPORTED_CITIES=bandung,jakarta,surabaya,medan,yogyakarta
DEFAULT_CITY=bandung
DEFAULT_H3_RESOLUTION=8

# Rate Limiting
RATE_LIMIT_REQUESTS=100
RATE_LIMIT_WINDOW=60

# Logging
LOG_LEVEL=INFO
LOG_FORMAT=json
```

### 3.4 Deploy
Railway will automatically build and deploy. Note the generated URL (e.g., `https://spatial-recommender-api.up.railway.app`).

### 3.5 Verify Deployment
```bash
curl https://your-api.up.railway.app/health
curl -X POST https://your-api.up.railway.app/score \
  -H "Content-Type: application/json" \
  -d '{"lat": -6.9175, "lon": 107.6191, "city": "bandung"}'
```

## Step 4: Backend Deployment (Render Alternative)

If you prefer Render over Railway:

### 4.1 Create Web Service
1. Go to [render.com](https://render.com)
2. New → Web Service
3. Connect GitHub repo
4. **Root Directory**: `apps/scoring-api`
5. **Build Command**: `pip install -r requirements.txt`
6. **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`

### 4.2 Environment Variables
Same as Railway above.

### 4.3 Deploy
Render provides a URL like `https://spatial-recommender-api.onrender.com`.

## Step 5: Frontend Deployment (Vercel)

### 5.1 Import Project
1. Go to [vercel.com](https://vercel.com)
2. Add New Project → Import GitHub repo
3. **Framework Preset**: Next.js
4. **Root Directory**: `apps/web`

### 5.2 Configure Build
- **Build Command**: `npm run build`
- **Output Directory**: `.next`
- **Install Command**: `npm ci`

### 5.3 Environment Variables
Add in Vercel Project Settings → Environment Variables:

```bash
# API URL (your Railway/Render backend)
NEXT_PUBLIC_API_URL=https://your-api.up.railway.app

# Supabase (for direct queries if needed)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 5.4 Deploy
Vercel will build and deploy automatically. You'll get a URL like `https://spatial-recommender.vercel.app`.

### 5.5 Custom Domain (Optional)
In Vercel Project Settings → Domains, add your custom domain.

## Step 6: GitHub Actions Setup

### 6.1 Repository Secrets
Go to GitHub repo → Settings → Secrets and variables → Actions. Add:

```
# Vercel
VERCEL_TOKEN=your-vercel-token
VERCEL_ORG_ID=your-org-id
VERCEL_PROJECT_ID=your-project-id

# Railway
RAILWAY_TOKEN=your-railway-token

# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key

# Redis
REDIS_URL=rediss://:password@host:port
```

### 6.2 Get Vercel Tokens
1. `VERCEL_TOKEN`: Vercel Account Settings → Tokens → Create
2. `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`: Run `vercel inspect <deployment-url>` or check `.vercel/project.json` after first deploy

### 6.3 Get Railway Token
Railway Account Settings → Tokens → Create

## Step 7: Schedule Nightly Precomputation

The GitHub Action `.github/workflows/precompute-h3.yml` runs daily at 2 AM UTC.

To trigger manually:
1. Go to Actions tab in GitHub
2. Select "Precompute H3 Grids"
3. Click "Run workflow"
4. Optionally specify cities and resolution

## Step 8: Verify Full Integration

### 8.1 Test Frontend
1. Visit your Vercel URL
2. Click on map in Bandung
3. Verify score panel appears with breakdown

### 8.2 Test API Directly
```bash
# Health
curl https://your-api.up.railway.app/health

# Score
curl -X POST https://your-api.up.railway.app/score \
  -H "Content-Type: application/json" \
  -d '{"lat": -6.9175, "lon": 107.6191}'

# Grid
curl https://your-api.up.railway.app/grid/bandung

# Gaps
curl https://your-api.up.railway.app/gaps/bandung
```

### 8.3 Test Caching
1. Make same score request twice
2. Second response should have `"cached": true`
3. Check Redis/Upstash dashboard for keys

## Step 9: Monitoring & Maintenance

### 9.1 Health Checks
- Vercel: Automatic (check deployment logs)
- Railway/Render: Built-in health checks
- Supabase: Dashboard → Reports

### 9.2 Logs
- Frontend: Vercel Functions logs
- Backend: Railway/Render logs
- Database: Supabase Logs

### 9.3 Cache Cleanup
Run periodically (via cron or manual):
```sql
-- In Supabase SQL Editor
SELECT clean_expired_cache();
```

### 9.4 Update Dependencies
Monthly:
```bash
# Frontend
cd apps/web && npm update

# Backend
cd apps/scoring-api && pip list --outdated && pip install -U -r requirements.txt
```

## Troubleshooting

### Common Issues

**CORS Errors**
- Ensure `CORS_ORIGINS` includes your Vercel domain exactly
- Check for trailing slashes

**Overpass Rate Limits**
- Increase `OVERPASS_RATE_LIMIT` delay
- Add caching for POI queries

**Supabase Connection Timeout**
- Check IP allowlist in Supabase (0.0.0.0/0 for Railway/Render)
- Verify service role key is correct

**Redis Connection Failed**
- Verify `REDIS_URL` format (rediss:// for TLS)
- Check Upstash region matches backend region

**Build Failures**
- Check Node.js version (20+) and Python version (3.11+)
- Clear cache: `npm ci` / `pip install --no-cache-dir`

### Debug Commands
```bash
# Test Overpass directly
curl -X POST https://overpass-api.de/api/interpreter \
  -d 'data=[out:json][timeout:25];node["amenity"="cafe"](-6.93,107.60,-6.90,107.64);out center;'

# Test Supabase connection
curl -H "apikey: YOUR_ANON_KEY" \
  https://your-project.supabase.co/rest/v1/h3_scores?select=count

# Test Redis
redis-cli -u $REDIS_URL ping
```

## Cost Optimization

All services used have generous free tiers:

| Service | Free Tier Limits | Estimated Monthly Cost |
|---------|------------------|------------------------|
| Vercel | 100GB bandwidth, 100GB-hours | $0 |
| Railway | 500 hours, 1GB RAM | $0-5 |
| Render | 750 hours, 512MB RAM | $0 |
| Supabase | 500MB DB, 1GB bandwidth, 2M rows | $0 |
| Upstash Redis | 10k requests/day, 256MB | $0 |
| GitHub Actions | 2000 min/month | $0 |
| Overpass API | Unlimited (rate limited) | $0 |

**Total: $0-5/month** for typical usage.

## Scaling Beyond Free Tier

When you exceed free tiers:

1. **Vercel Pro**: $20/month for more bandwidth
2. **Railway/Render Paid**: $5-20/month for more CPU/RAM
3. **Supabase Pro**: $25/month for 8GB DB, 250GB bandwidth
4. **Upstash Pro**: $10/month for 1M requests/day
5. **Custom Overpass Instance**: Host your own for unlimited queries

## Security Checklist

- [ ] All secrets in environment variables (not in code)
- [ ] Supabase RLS policies enabled
- [ ] CORS restricted to known domains
- [ ] Rate limiting enabled
- [ ] HTTPS everywhere (automatic on Vercel/Railway/Render)
- [ ] Service role key only in backend
- [ ] Anon key only for public reads
- [ ] Regular dependency updates
- [ ] Security headers in Next.js (configured in `next.config.js`)

## Rollback Procedure

If a deployment breaks:

### Frontend (Vercel)
1. Go to Vercel Deployments
2. Click "..." on previous working deployment
3. Select "Promote to Production"

### Backend (Railway/Render)
1. Go to Deployments
2. Click "Rollback" on previous version
3. Or redeploy specific commit: `railway up --commit <sha>`

### Database
- Supabase has point-in-time recovery (Pro plan)
- For free tier: restore from manual backup if needed

## Support

- **Documentation**: This repo's `/docs` folder
- **Issues**: GitHub Issues
- **Discussions**: GitHub Discussions
- **Email**: cahyo.ilahi8854@gmail.com
