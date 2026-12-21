# Pydantic Models for API

from pydantic import BaseModel, Field, field_validator
from typing import Optional, List, Dict, Any, Literal
from datetime import datetime
from enum import Enum


class CityEnum(str, Enum):
    BANDUNG = "bandung"
    JAKARTA = "jakarta"
    SURABAYA = "surabaya"
    MEDAN = "medan"
    YOGYAKARTA = "yogyakarta"


class POICategoryGroup(str, Enum):
    COMPETITORS = "competitors"
    FOOT_TRAFFIC = "foot_traffic"
    RESIDENTIAL = "residential"
    ROADS = "roads"
    ANCHORS = "anchors"


class POICategory(BaseModel):
    id: str
    name: str
    query: str
    color: str
    icon: str
    group: POICategoryGroup


class POI(BaseModel):
    id: str
    lat: float
    lon: float
    name: str
    category: str
    tags: Dict[str, str] = {}
    distance: Optional[float] = None


class BoundingBox(BaseModel):
    minLat: float
    minLon: float
    maxLat: float
    maxLon: float

    @field_validator('minLat', 'maxLat')
    @classmethod
    def validate_lat(cls, v):
        if not -90 <= v <= 90:
            raise ValueError('Latitude must be between -90 and 90')
        return v

    @field_validator('minLon', 'maxLon')
    @classmethod
    def validate_lon(cls, v):
        if not -180 <= v <= 180:
            raise ValueError('Longitude must be between -180 and 180')
        return v


BusinessType = Literal["cafe", "restaurant", "convenience", "laundry", "bakery", "beauty"]


class ScoreRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90, description="Latitude")
    lon: float = Field(..., ge=-180, le=180, description="Longitude")
    city: Optional[CityEnum] = Field(None, description="City for context")
    business_type: Optional[BusinessType] = None

    @field_validator('lat', 'lon')
    @classmethod
    def validate_not_nan(cls, v):
        if v != v:  # NaN check
            raise ValueError('Coordinate cannot be NaN')
        return v


class ScoreBreakdown(BaseModel):
    competitor_density: float = Field(..., ge=0, le=1)
    foot_traffic_density: float = Field(..., ge=0, le=1)
    residential_population: float = Field(..., ge=0, le=1)
    road_accessibility: float = Field(..., ge=0, le=1)
    anchor_facilities: float = Field(..., ge=0, le=1)


class ScoreDetails(BaseModel):
    competitor_count: int
    foot_traffic_count: int
    residential_estimate: int
    population_source: str
    population_period: Optional[str] = None
    nearest_road_m: float
    nearest_road_method: Literal["line", "point", "unavailable"] = "point"
    roads_as_of: Optional[str] = None
    anchor_count: int
    radii_m: Dict[str, int]


class ScoreLevel(str, Enum):
    SANGAT_LAYAK = "Sangat Layak"
    LAYAK = "Layak"
    PERLU_PERTIMBANGAN = "Perlu Pertimbangan"
    KURANG_LAYAK = "Kurang Layak"


class ScoreResponse(BaseModel):
    business_type: Optional[BusinessType] = None
    score: int = Field(..., ge=0, le=100)
    breakdown: ScoreBreakdown
    points: Dict[str, float]
    max_points: Dict[str, float]
    recommendation: str
    level: ScoreLevel
    details: ScoreDetails
    location: Dict[str, float]
    computed_at: datetime
    cached: bool = False
    data_source: Literal["OpenStreetMap via Overpass", "Data OpenStreetMap di Supabase", "OpenStreetMap Bandung"]
    data_as_of: Optional[datetime] = None
    mapped_groups: int = Field(..., ge=2, le=5)


class POIRequest(BaseModel):
    minLat: float
    minLon: float
    maxLat: float
    maxLon: float
    categories: Optional[List[str]] = None


class POIResponse(BaseModel):
    pois: List[POI]
    categories: List[POICategory]
    bbox: BoundingBox
    timestamp: datetime


class H3CellScore(BaseModel):
    h3_index: str
    lat: float
    lon: float
    score: int
    breakdown: ScoreBreakdown
    resolution: int


class GridResponse(BaseModel):
    city: str
    resolution: int
    cells: List[H3CellScore]
    bbox: BoundingBox
    computed_at: datetime


class CityConfig(BaseModel):
    id: str
    name: str
    center: Dict[str, float]
    zoom: int
    bbox: BoundingBox
    h3_resolution: int


class HealthResponse(BaseModel):
    status: Literal["healthy", "degraded"]
    version: str
    timestamp: datetime
    services: Dict[str, bool]


class ErrorResponse(BaseModel):
    detail: str
    code: Optional[str] = None
    status: int