# FastAPI Application Entry Point

import asyncio
import hmac
from contextlib import asynccontextmanager
from typing import Optional, List
from datetime import datetime
import structlog

from fastapi import FastAPI, HTTPException, Query, Depends, Request, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from bandung_data import query_bandung
from config import get_settings
from models import (
    ScoreRequest,
    BusinessType,
    ScoreResponse,
    POIRequest,
    POIResponse,
    GridResponse,
    CityConfig,
    HealthResponse,
    ErrorResponse,
    ScoreLevel,
)
from config import (
    SCORE_LEVELS,
    POI_CATEGORIES,
    INDONESIAN_CITIES,
    CITY_BOUNDS,
)
from scorer import InsufficientLocationData, ScoringEngine, precompute_city_grid
from overpass import get_overpass_client
from cache import get_cache
from features import extract_features, compute_normalized_features

# Structlog configuration
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer(),
    ],
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    wrapper_class=structlog.stdlib.BoundLogger,
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger()

# Global instances
scoring_engine: Optional[ScoringEngine] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global scoring_engine
    settings = get_settings()

    logger.info("Starting Spatial Recommender API", version=settings.APP_VERSION)

    # Initialize scoring engine
    scoring_engine = ScoringEngine()

    # Warm up connections
    try:
        overpass = get_overpass_client()
        cache = get_cache()
        logger.info("Services initialized")
    except Exception as e:
        logger.warning("Service initialization warning", error=str(e))

    yield

    # Cleanup
    logger.info("Shutting down API")
    try:
        overpass = get_overpass_client()
        await overpass.close()
        cache = get_cache()
        await cache.close()
    except Exception as e:
        logger.warning("Shutdown cleanup error", error=str(e))


app = FastAPI(
    title="AI Spatial Recommender API",
    description="Spatial analysis API for retail/F&B location feasibility scoring in Indonesia",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
    allow_methods=settings.CORS_ALLOW_METHODS,
    allow_headers=settings.CORS_ALLOW_HEADERS,
)


@app.exception_handler(InsufficientLocationData)
async def insufficient_data_handler(request: Request, exc: InsufficientLocationData):
    return JSONResponse(status_code=422, content={
        "code": "INSUFFICIENT_LOCATION_DATA",
        "detail": "Data belum cukup untuk menilai lokasi ini",
        "data_source": exc.data_source,
        "data_as_of": exc.data_as_of,
        "mapped_groups": exc.mapped_groups,
    })


# Exception handlers
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content=ErrorResponse(
            detail=exc.detail,
            code=f"HTTP_{exc.status_code}",
            status=exc.status_code,
        ).model_dump(),
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled exception", path=request.url.path, error=str(exc), exc_info=True)
    return JSONResponse(
        status_code=500,
        content=ErrorResponse(
            detail="Internal server error",
            code="INTERNAL_ERROR",
            status=500,
        ).model_dump(),
    )


# Dependency
def get_engine() -> ScoringEngine:
    if scoring_engine is None:
        raise HTTPException(status_code=503, detail="Scoring engine not initialized")
    return scoring_engine


# Health Check
@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check():
    """Health check endpoint."""
    services = {}

    # Check Overpass
    try:
        overpass = get_overpass_client()
        services["overpass"] = True
    except Exception:
        services["overpass"] = False

    # Check Cache
    try:
        cache = get_cache()
        services["cache"] = True
    except Exception:
        services["cache"] = False

    # Check Supabase
    try:
        settings = get_settings()
        services["supabase"] = bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_KEY)
    except Exception:
        services["supabase"] = False

    all_healthy = services["overpass"] and services["cache"]

    return HealthResponse(
        status="healthy" if all_healthy else "degraded",
        version=settings.APP_VERSION,
        timestamp=datetime.now(),
        services=services,
    )


# Supported Cities
@app.get("/cities", response_model=List[CityConfig], tags=["Reference"])
async def get_cities():
    """Get list of supported cities with configuration."""
    return INDONESIAN_CITIES


# Score Endpoint
@app.post("/score", response_model=ScoreResponse, tags=["Scoring"])
async def score_location(request: ScoreRequest, engine: ScoringEngine = Depends(get_engine)):
    """
    Get feasibility score for a location.

    Analyzes:
    - Competitor density (300m radius)
    - Foot traffic proxies (500m radius)
    - Residential catchment (500m radius)
    - Road accessibility (500m radius)
    - Anchor facilities (1km radius)

    Returns score 0-100 with detailed breakdown and Indonesian recommendation.
    """
    try:
        logger.info("Score endpoint called", lat=request.lat, lon=request.lon, city=request.city)
        result = await engine.score_location(
            lat=request.lat,
            lon=request.lon,
            city=request.city.value if request.city else None,
            business_type=request.business_type,
        )
        logger.info("Score endpoint completed", score=result.score)
        return result
    except InsufficientLocationData:
        raise
    except Exception as e:
        logger.error("Score endpoint error", lat=request.lat, lon=request.lon, error=str(e))
        raise HTTPException(status_code=500, detail=f"Scoring failed: {str(e)}")


# Debug endpoint
@app.get("/debug/score", tags=["Debug"])
async def debug_score(lat: float, lon: float, city: str = "bandung"):
    """Direct debug endpoint for testing scoring engine."""
    if settings.ENVIRONMENT == "production":
        raise HTTPException(status_code=404, detail="Not found")
    engine = get_engine()
    result = await engine.score_location(lat=lat, lon=lon, city=city)
    return result


# POI Endpoint
@app.get("/pois", response_model=POIResponse, tags=["Data"])
async def get_pois(
    minLat: float = Query(..., ge=-90, le=90),
    minLon: float = Query(..., ge=-180, le=180),
    maxLat: float = Query(..., ge=-90, le=90),
    maxLon: float = Query(..., ge=-180, le=180),
    categories: Optional[str] = Query(None, description="Comma-separated category IDs"),
    business_type: Optional[BusinessType] = None,
):
    """
    Fetch POIs within bounding box for map display.

    Returns categorized POIs with metadata for map layers.
    """
    # Validate bbox
    if minLat >= maxLat or minLon >= maxLon:
        raise HTTPException(status_code=400, detail="Invalid bounding box")

    # Limit bbox size
    if (maxLat - minLat) > 1.0 or (maxLon - minLon) > 1.0:
        raise HTTPException(status_code=400, detail="Bounding box too large (max 1° x 1°)")

    bbox = (minLat, minLon, maxLat, maxLon)

    # Parse category filter
    category_filter = None
    if categories:
        category_filter = [c.strip() for c in categories.split(",")]

    try:
        overpass = get_overpass_client()

        categories_by_id = {
            category_id: query
            for group_name, group in POI_CATEGORIES.items()
            for category_id, query in group.items()
            if (not category_filter or category_id in category_filter)
            and (not business_type or group_name != "competitors" or category_id == business_type)
        }
        pois = []
        timestamp = datetime.now()
        local = query_bandung(bbox, categories_by_id, limit=750)
        if local is not None:
            pois, osm_updated_at = local
            timestamp = datetime.fromisoformat(osm_updated_at)
        elif categories_by_id and get_settings().SKIP_OVERPASS:
            pois = await get_engine().fetch_pois_from_supabase(None, bbox, categories_by_id)
        elif categories_by_id:
            result = await overpass.query_bbox(bbox, custom_categories=categories_by_id)
            pois = overpass.parse_elements(result.elements, categories_by_id)

        # Build category list for response
        cat_list = []
        for group, cats in POI_CATEGORIES.items():
            for cat_id, query in cats.items():
                # Find matching POIs to get color/icon
                matching = [p for p in pois if p["category"] == cat_id]
                if matching or not category_filter:
                    # Default colors/icons (could be from config)
                    cat_list.append({
                        "id": cat_id,
                        "name": cat_id.replace("_", " ").title(),
                        "query": query,
                        "color": "#2563eb",
                        "icon": "📍",
                        "group": group,
                    })

        return POIResponse(
            pois=pois,
            categories=cat_list,
            bbox={"minLat": minLat, "minLon": minLon, "maxLat": maxLat, "maxLon": maxLon},
            timestamp=timestamp,
        )

    except Exception as e:
        logger.error("POI endpoint error", bbox=bbox, error=str(e))
        raise HTTPException(status_code=500, detail=f"POI fetch failed: {str(e)}")


# Grid Endpoint (Pre-computed H3 scores)
@app.get("/grid/{city}", response_model=GridResponse, tags=["Data"])
async def get_grid(
    city: str,
    resolution: Optional[int] = Query(None, ge=7, le=10),
):
    """
    Get pre-computed H3 grid scores for a city.

    Used for heatmap visualization.
    """
    settings = get_settings()

    if city not in CITY_BOUNDS:
        raise HTTPException(status_code=404, detail=f"City not supported: {city}")

    resolution = resolution or CITY_BOUNDS[city]["h3_resolution"]
    cache = get_cache()

    # Try cache
    cached = await cache.get("grid", "v6", city, resolution)
    if cached:
        logger.info("Grid cache hit", city=city, resolution=resolution)
        return GridResponse(**cached)

    # If not cached, compute on-demand (with warning)
    logger.warning("Grid not cached, computing on-demand", city=city)
    try:
        grid_data = await precompute_city_grid(city, resolution)
        return GridResponse(**grid_data)
    except Exception as e:
        logger.error("Grid computation failed", city=city, error=str(e))
        raise HTTPException(status_code=500, detail=f"Grid computation failed: {str(e)}")


# Gap Analysis Endpoint
@app.get("/gaps/{city}", tags=["Analysis"])
async def get_gaps(
    city: str,
    resolution: int = Query(8, ge=7, le=10),
    opportunity_threshold: int = Query(500, ge=100, le=2000),
):
    """
    Find competitor gaps (underserved areas) in a city.

    Returns H3 cells labeled as OPPORTUNITY, LOW_COMPETITION, or SATURATED.
    """
    from clustering import find_competitor_gaps, analyze_market_saturation
    from overpass import get_overpass_client

    if city not in CITY_BOUNDS:
        raise HTTPException(status_code=404, detail=f"City not supported: {city}")

    try:
        bounds = CITY_BOUNDS[city]
        bbox = (bounds["minLat"], bounds["minLon"], bounds["maxLat"], bounds["maxLon"])

        # Fetch competitors
        overpass = get_overpass_client()
        competitor_cats = POI_CATEGORIES["competitors"]
        result = await overpass.query_bbox(bbox, custom_categories=competitor_cats)
        competitors = overpass.parse_elements(result.elements, competitor_cats)

        competitor_points = [(p["lat"], p["lon"]) for p in competitors]

        # Find gaps
        gaps = find_competitor_gaps(
            city,
            competitor_points,
            resolution=resolution,
            opportunity_threshold_m=opportunity_threshold,
            low_comp_threshold_m=opportunity_threshold // 2,
        )

        # Analyze saturation
        saturation = analyze_market_saturation(city, competitor_points, resolution)

        return {
            "city": city,
            "resolution": resolution,
            "competitor_count": len(competitor_points),
            "saturation_analysis": saturation,
            "gaps": gaps,
            "computed_at": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error("Gap analysis failed", city=city, error=str(e))
        raise HTTPException(status_code=500, detail=f"Gap analysis failed: {str(e)}")


# Admin: Trigger Precompute
@app.post("/admin/precompute/{city}", tags=["Admin"])
async def trigger_precompute(
    city: str,
    resolution: int = Query(8, ge=7, le=10),
    x_admin_key: Optional[str] = Header(None),
):
    """Trigger grid precomputation for a city (admin)."""
    if settings.ENVIRONMENT == "production" and (
        not settings.ADMIN_API_KEY
        or not x_admin_key
        or not hmac.compare_digest(x_admin_key, settings.ADMIN_API_KEY)
    ):
        raise HTTPException(status_code=404, detail="Not found")
    if city not in CITY_BOUNDS:
        raise HTTPException(status_code=404, detail=f"City not supported: {city}")

    # Run in background
    asyncio.create_task(precompute_city_grid(city, resolution))

    return {
        "message": f"Precomputation started for {city} at resolution {resolution}",
        "city": city,
        "resolution": resolution,
        "started_at": datetime.now().isoformat(),
    }


# Scoring Algorithm Info
@app.get("/algorithm", tags=["Reference"])
async def get_algorithm_info():
    """Get scoring algorithm configuration and weights."""
    return {
        "weights": SCORING_WEIGHTS,
        "normalization_bounds": {
            "competitor_density": {"min": 0, "max": 50, "inverse": True},
            "foot_traffic_density": {"min": 0, "max": 200, "inverse": False},
            "residential_population": {"min": 0, "max": 10000, "inverse": False},
            "road_distance": {"min": 0, "max": 2000, "inverse": True},
            "anchor_count": {"min": 0, "max": 10, "inverse": False},
        },
        "radii_meters": RADII_M,
        "score_levels": [
            {"label": l["label"], "min": l["min"], "max": l["max"], "color": l["color"]}
            for l in SCORE_LEVELS
        ],
        "poi_categories": {
            group: list(cats.keys()) for group, cats in POI_CATEGORIES.items()
        },
        "constants": {
            "avg_household_size": 3.8,
            "building_density_per_ha": 25,
        },
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        workers=settings.WORKERS,
        reload=settings.DEBUG,
    )
