# Feature Extraction for Scoring

import math
from typing import List, Dict, Any, Tuple, Optional
from dataclasses import dataclass
import h3
import numpy as np
from shapely.geometry import Point, Polygon, MultiPolygon, shape
from shapely.ops import transform
import pyproj

from overpass import anchor_category

from config import (
    RADII_M,
    NORMALIZATION_BOUNDS,
    AVG_HOUSEHOLD_SIZE,
    POI_CATEGORIES,
)


@dataclass
class ExtractedFeatures:
    competitor_count: int
    competitor_density: float  # per km²
    foot_traffic_count: int
    foot_traffic_density: float
    residential_building_count: int
    residential_population_estimate: int
    residential_density: float
    nearest_road_m: float
    parking_count: int
    anchor_count: int
    raw_features: Dict[str, Any]
    nearest_road_method: str = "unavailable"

    @property
    def mapped_groups(self) -> int:
        return sum((
            self.competitor_count > 0,
            self.foot_traffic_count > 0,
            self.residential_population_estimate > 0,
            self.nearest_road_m <= RADII_M["roads"],
            self.anchor_count > 0,
        ))

    @property
    def has_enough_data(self) -> bool:
        return self.residential_population_estimate > 0 and self.mapped_groups >= 2


def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two points in meters."""
    R = 6371000.0
    lat1_r, lon1_r = math.radians(lat1), math.radians(lon1)
    lat2_r, lon2_r = math.radians(lat2), math.radians(lon2)

    dlat = lat2_r - lat1_r
    dlon = lon2_r - lon1_r

    a = math.sin(dlat / 2) ** 2 + math.cos(lat1_r) * math.cos(lat2_r) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def bbox_from_point(lat: float, lon: float, radius_m: float) -> Tuple[float, float, float, float]:
    """Get bounding box from center point and radius in meters."""
    lat_delta = radius_m / 111320.0
    lon_delta = radius_m / (111320.0 * max(0.01, abs(math.cos(math.radians(lat)))))
    return (lat - lat_delta, lon - lon_delta, lat + lat_delta, lon + lon_delta)


def calculate_density(count: int, radius_m: float) -> float:
    """Calculate density per km² given count and radius in meters."""
    area_km2 = (math.pi * radius_m * radius_m) / 1_000_000
    return count / area_km2 if area_km2 > 0 else 0.0


def normalize_value(value: float, min_val: float, max_val: float, inverse: bool = False) -> float:
    """Normalize value to 0-1 range with optional inverse."""
    if max_val <= min_val:
        return 0.5
    normalized = (value - min_val) / (max_val - min_val)
    normalized = max(0.0, min(1.0, normalized))
    return 1.0 - normalized if inverse else normalized


def extract_features(
    pois: List[Dict[str, Any]],
    center_lat: float,
    center_lon: float,
    population_estimate: Optional[int] = None,
    business_type: Optional[str] = None,
) -> ExtractedFeatures:
    """
    Extract all features needed for scoring from POI list.

    Args:
        pois: List of POI dicts with lat, lon, category, tags
        center_lat, center_lon: Center point for analysis

    Returns:
        ExtractedFeatures with all computed metrics
    """

    # Initialize counters
    competitor_count = 0
    foot_traffic_count = 0
    residential_building_count = 0
    residential_households = 0
    road_distances = []
    projection = None
    parking_count = 0
    anchor_count = 0

    # Category sets for quick lookup
    competitor_cats = {business_type} if business_type else set(POI_CATEGORIES["competitors"].keys())
    foot_traffic_cats = set(POI_CATEGORIES["foot_traffic"].keys())
    residential_cats = set(POI_CATEGORIES["residential"].keys())
    road_cats = set(POI_CATEGORIES["roads"].keys())

    # Process each POI
    for poi in pois:
        cat = poi.get("category", "")
        poi_lat = poi.get("lat", 0)
        poi_lon = poi.get("lon", 0)

        # Calculate distance from center
        dist = haversine(center_lat, center_lon, poi_lat, poi_lon)

        if cat in competitor_cats and dist <= RADII_M["competitors"]:
            competitor_count += 1
        elif cat in foot_traffic_cats and dist <= RADII_M["foot_traffic"]:
            foot_traffic_count += 1
        elif cat in residential_cats and dist <= RADII_M["residential"]:
            tags = poi.get("tags") or {}
            flats = str(tags.get("building:flats", ""))
            if cat == "house" or tags.get("building") in {"house", "detached", "semidetached_house"}:
                residential_building_count += 1
                residential_households += 1
            elif cat == "apartments" and flats.isascii() and flats.isdecimal():
                residential_building_count += 1
                residential_households += int(flats)
        elif cat in road_cats:
            if cat == "parking":
                if dist <= RADII_M["roads"]:
                    parking_count += 1
            else:
                method = "point"
                if poi.get("geometry"):
                    if projection is None:
                        projection = pyproj.Transformer.from_crs(
                            "EPSG:4326",
                            f"+proj=aeqd +lat_0={center_lat} +lon_0={center_lon} +datum=WGS84 +units=m",
                            always_xy=True,
                        )
                    line = transform(projection.transform, shape(poi["geometry"]))
                    dist = Point(0, 0).distance(line)
                    method = "line"
                if dist <= RADII_M["roads"]:
                    road_distances.append((dist, method))
        # A facility can draw foot traffic and independently meet the anchor criteria.
        if dist <= RADII_M["anchors"] and anchor_category(poi):
            anchor_count += 1

    # Calculate densities
    competitor_density = calculate_density(competitor_count, RADII_M["competitors"])
    foot_traffic_density = calculate_density(foot_traffic_count, RADII_M["foot_traffic"])

    residential_population_estimate = (
        population_estimate if population_estimate is not None
        else round(residential_households * AVG_HOUSEHOLD_SIZE)
    )
    residential_density = residential_population_estimate / ((math.pi * RADII_M["residential"] ** 2) / 1_000_000)

    # Nearest road distance
    nearest_road_m, nearest_road_method = min(road_distances) if road_distances else (2000.0, "unavailable")

    raw_features = {
        "competitor_count": competitor_count,
        "competitor_density_km2": round(competitor_density, 2),
        "foot_traffic_count": foot_traffic_count,
        "foot_traffic_density_km2": round(foot_traffic_density, 2),
        "residential_building_count": residential_building_count,
        "residential_population_estimate": residential_population_estimate,
        "residential_density_km2": round(residential_density, 2),
        "nearest_road_m": round(nearest_road_m, 1),
        "parking_count": parking_count,
        "anchor_count": anchor_count,
    }

    return ExtractedFeatures(
        competitor_count=competitor_count,
        competitor_density=competitor_density,
        foot_traffic_count=foot_traffic_count,
        foot_traffic_density=foot_traffic_density,
        residential_building_count=residential_building_count,
        residential_population_estimate=residential_population_estimate,
        residential_density=residential_density,
        nearest_road_m=nearest_road_m,
        nearest_road_method=nearest_road_method,
        parking_count=parking_count,
        anchor_count=anchor_count,
        raw_features=raw_features,
    )


def compute_normalized_features(features: ExtractedFeatures) -> Dict[str, float]:
    """Compute normalized feature values (0-1) for scoring."""

    normalized = {}

    # Competitor density (inverse: lower is better)
    bounds = NORMALIZATION_BOUNDS["competitor_density"]
    normalized["competitor_density"] = normalize_value(
        features.competitor_density, bounds["min"], bounds["max"], bounds["inverse"]
    )

    # Foot traffic density
    bounds = NORMALIZATION_BOUNDS["foot_traffic_density"]
    normalized["foot_traffic_density"] = normalize_value(
        features.foot_traffic_density, bounds["min"], bounds["max"], bounds["inverse"]
    )

    # Residential population
    bounds = NORMALIZATION_BOUNDS["residential_population"]
    normalized["residential_population"] = normalize_value(
        features.residential_population_estimate, bounds["min"], bounds["max"], bounds["inverse"]
    )

    # Road accessibility (inverse: closer is better)
    bounds = NORMALIZATION_BOUNDS["road_distance"]
    normalized["road_accessibility"] = normalize_value(
        features.nearest_road_m, bounds["min"], bounds["max"], bounds["inverse"]
    )

    # Anchor facilities
    bounds = NORMALIZATION_BOUNDS["anchor_count"]
    normalized["anchor_facilities"] = normalize_value(
        features.anchor_count, bounds["min"], bounds["max"], bounds["inverse"]
    )

    return normalized


def get_h3_cells_in_bbox(bbox: Tuple[float, float, float, float], resolution: int) -> List[str]:
    """Get all H3 cell indices within a bounding box."""
    min_lat, min_lon, max_lat, max_lon = bbox

    # Create polygon for the bbox
    poly = Polygon([
        (min_lon, min_lat),
        (max_lon, min_lat),
        (max_lon, max_lat),
        (min_lon, max_lat),
    ])

    # Get H3 cells covering the polygon
    cells = h3.polyfill(poly.__geo_interface__, resolution)
    return list(cells)


def h3_cell_to_latlon(h3_index: str) -> Tuple[float, float]:
    """Convert H3 index to lat/lon centroid."""
    return h3.cell_to_latlng(h3_index)


def get_h3_neighbors(h3_index: str, k: int = 1) -> List[str]:
    """Get k-ring neighbors of an H3 cell."""
    return h3.k_ring(h3_index, k)