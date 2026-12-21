# Configuration for Scoring API

import os
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional, List, Union
from pydantic import field_validator


class Settings(BaseSettings):
    # App
    APP_NAME: str = "Spatial Recommender API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "development"
    ADMIN_API_KEY: str = ""

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    WORKERS: int = 1

    # CORS - accept both string (from env) and list (default)
    CORS_ORIGINS: Union[List[str], str] = "http://localhost:3000,http://localhost:3001"
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: Union[List[str], str] = "*"
    CORS_ALLOW_HEADERS: Union[List[str], str] = "*"

    # Overpass API
    OVERPASS_ENDPOINT: str = "https://overpass-api.de/api/interpreter"
    OVERPASS_TIMEOUT: int = 10
    OVERPASS_MAX_RETRIES: int = 1
    OVERPASS_RATE_LIMIT: float = 1.0
    SKIP_OVERPASS: bool = False  # Use Supabase as primary data source

    # Supabase (PostgreSQL + PostGIS)
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""
    SUPABASE_ANON_KEY: str = ""
    DATABASE_POOL_SIZE: int = 10
    DATABASE_MAX_OVERFLOW: int = 20

    # Redis (Upstash or local)
    REDIS_URL: Optional[str] = None
    REDIS_TTL_DEFAULT: int = 3600  # 1 hour
    REDIS_TTL_SCORE: int = 604800  # 7 days
    REDIS_TTL_POI: int = 86400  # 24 hours
    REDIS_TTL_GRID: int = 2592000  # 30 days

    # Scoring
    SCORE_CACHE_ENABLED: bool = True
    POI_CACHE_ENABLED: bool = True
    GRID_PRECOMPUTE_ENABLED: bool = True

    # Cities Configuration
    SUPPORTED_CITIES: Union[List[str], str] = "bandung,jakarta,surabaya,medan,yogyakarta"
    DEFAULT_CITY: str = "bandung"
    DEFAULT_H3_RESOLUTION: int = 8

    # Rate Limiting
    RATE_LIMIT_REQUESTS: int = 100
    RATE_LIMIT_WINDOW: int = 60  # seconds

    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"

    model_config = SettingsConfigDict(
        env_file = ".env",
        env_file_encoding = "utf-8",
        case_sensitive = True,
    )

    @field_validator("CORS_ORIGINS", "SUPPORTED_CITIES", mode="before")
    @classmethod
    def parse_comma_separated(cls, v):
        if isinstance(v, str):
            return [item.strip() for item in v.split(",") if item.strip()]
        return v

    @field_validator("CORS_ALLOW_METHODS", "CORS_ALLOW_HEADERS", mode="before")
    @classmethod
    def parse_list_fields(cls, v):
        if isinstance(v, str) and v != "*":
            return [item.strip() for item in v.split(",")]
        return v


@lru_cache()
def get_settings() -> Settings:
    return Settings()


# Scoring constants (mirrored from frontend)
SCORING_WEIGHTS = {
    "competitor_density": -0.25,
    "foot_traffic_density": 0.30,
    "residential_population": 0.20,
    "road_accessibility": 0.15,
    "anchor_facilities": 0.10,
}

NORMALIZATION_BOUNDS = {
    "competitor_density": {"min": 0, "max": 50, "inverse": True},
    "foot_traffic_density": {"min": 0, "max": 200, "inverse": False},
    "residential_population": {"min": 0, "max": 10000, "inverse": False},
    "road_distance": {"min": 0, "max": 2000, "inverse": True},
    "anchor_count": {"min": 0, "max": 10, "inverse": False},
}

RADII_M = {
    "competitors": 300,
    "foot_traffic": 500,
    "residential": 500,
    "roads": 500,
    "anchors": 1000,
}

AVG_HOUSEHOLD_SIZE = 3.8
BUILDING_DENSITY_PER_HA = 25

# Score levels
SCORE_LEVELS = [
    {"min": 80, "max": 100, "label": "Sangat Layak", "color": "#22c55e"},
    {"min": 60, "max": 79, "label": "Layak", "color": "#84cc16"},
    {"min": 40, "max": 59, "label": "Perlu Pertimbangan", "color": "#f97316"},
    {"min": 0, "max": 39, "label": "Kurang Layak", "color": "#ef4444"},
]

# POI Categories (same as frontend)
POI_CATEGORIES = {
    "competitors": {
        "cafe": '["amenity"="cafe"]',
        "restaurant": '["amenity"="restaurant"]',
        "convenience": '["shop"="convenience"]',
        "laundry": '["shop"="laundry"]',
        "bakery": '["shop"="bakery"]',
        "beauty": '["shop"="beauty"]',
    },
    "foot_traffic": {
        "bus_stop": '["highway"="bus_stop"]',
        "train_station": '["railway"="station"]',
        "mall": '["shop"="mall"]',
        "office": '["office"="company"]',
        "university": '["amenity"="university"]',
        "school": '["amenity"="school"]',
        "hospital": '["amenity"="hospital"]',
        "market": '["amenity"="marketplace"]',
        "clinic": '["amenity"="clinic"]',
        "pharmacy": '["amenity"="pharmacy"]',
    },
    "residential": {
        "residential": '["landuse"="residential"]',
        "house": '["building"~"^(house|detached|semidetached_house)$"]',
        "apartments": '["building"="apartments"]',
    },
    "roads": {
        "primary": '["highway"="primary"]',
        "secondary": '["highway"="secondary"]',
        "tertiary": '["highway"="tertiary"]',
        "parking": '["amenity"="parking"]',
    },
    "anchors": {
        "university_large": '["amenity"="university"]["name"~".*"]',
        "hospital_large": '["amenity"="hospital"]["emergency"="yes"]',
        "market_large": '["amenity"="marketplace"]["building"="yes"]',
        "mall_large": '["shop"="mall"]["building"="yes"]',
    },
}

# City boundaries (approximate bbox for H3 grid generation)
CITY_BOUNDS = {
    "bandung": {"minLat": -7.1, "minLon": 107.4, "maxLat": -6.7, "maxLon": 107.85, "center": [-6.9175, 107.6191], "h3_resolution": 8},
    "jakarta": {"minLat": -6.5, "minLon": 106.6, "maxLat": -5.9, "maxLon": 107.1, "center": [-6.2088, 106.8456], "h3_resolution": 8},
    "surabaya": {"minLat": -7.45, "minLon": 112.55, "maxLat": -7.05, "maxLon": 112.95, "center": [-7.2575, 112.7521], "h3_resolution": 8},
    "medan": {"minLat": 3.4, "minLon": 98.45, "maxLat": 3.8, "maxLon": 98.9, "center": [3.5952, 98.6722], "h3_resolution": 8},
    "yogyakarta": {"minLat": -7.95, "minLon": 110.2, "maxLat": -7.6, "maxLon": 110.55, "center": [-7.7956, 110.3695], "h3_resolution": 8},
}

# Indonesian Cities Configuration (for /cities endpoint)
INDONESIAN_CITIES = [
    {
        "id": "bandung",
        "name": "Bandung",
        "center": {"lat": -6.9175, "lon": 107.6191},
        "zoom": 12,
        "bbox": {"minLat": -7.1, "minLon": 107.4, "maxLat": -6.7, "maxLon": 107.85},
        "h3_resolution": 8,
    },
    {
        "id": "jakarta",
        "name": "Jakarta",
        "center": {"lat": -6.2088, "lon": 106.8456},
        "zoom": 11,
        "bbox": {"minLat": -6.5, "minLon": 106.6, "maxLat": -5.9, "maxLon": 107.1},
        "h3_resolution": 8,
    },
    {
        "id": "surabaya",
        "name": "Surabaya",
        "center": {"lat": -7.2575, "lon": 112.7521},
        "zoom": 12,
        "bbox": {"minLat": -7.45, "minLon": 112.55, "maxLat": -7.05, "maxLon": 112.95},
        "h3_resolution": 8,
    },
    {
        "id": "medan",
        "name": "Medan",
        "center": {"lat": 3.5952, "lon": 98.6722},
        "zoom": 12,
        "bbox": {"minLat": 3.4, "minLon": 98.45, "maxLat": 3.8, "maxLon": 98.9},
        "h3_resolution": 8,
    },
    {
        "id": "yogyakarta",
        "name": "Yogyakarta",
        "center": {"lat": -7.7956, "lon": 110.3695},
        "zoom": 12,
        "bbox": {"minLat": -7.95, "minLon": 110.2, "maxLat": -7.6, "maxLon": 110.55},
        "h3_resolution": 8,
    },
]
