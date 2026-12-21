# Overpass API Client for querying OpenStreetMap data

import asyncio
import json
import math
import re
import time
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass
import httpx
import structlog

from config import get_settings, POI_CATEGORIES, CITY_BOUNDS

logger = structlog.get_logger()


def matches_osm_filter(tags: Dict[str, str], query_filter: str) -> bool:
    conditions = re.findall(r'\["([^"]+)"\s*([=~])\s*"([^"]+)"\]', query_filter)
    return bool(conditions) and all(
        key in tags and (tags[key] == value if op == "=" else re.search(value, tags[key]))
        for key, op, value in conditions
    )


def anchor_category(poi: Dict[str, Any]) -> Optional[str]:
    anchors = POI_CATEGORIES["anchors"]
    if poi["category"] in anchors:
        return poi["category"]
    tags = poi.get("tags") or {}
    return next((name for name, query in anchors.items() if matches_osm_filter(tags, query)), None)


@dataclass
class OverpassResult:
    elements: List[Dict[str, Any]]
    timestamp: float
    query_time_ms: int


class OverpassClient:
    def __init__(self):
        self.settings = get_settings()
        self.client = httpx.AsyncClient(
            timeout=httpx.Timeout(self.settings.OVERPASS_TIMEOUT),
            limits=httpx.Limits(max_connections=10, max_keepalive_connections=5),
            headers={
                "User-Agent": "SpatialRecommender/1.0 (https://github.com/cahyoilahi31/spatial-recommender)",
                "Accept": "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        self._last_request_time = 0.0
        self._rate_limit_lock = asyncio.Lock()

    async def _rate_limit(self):
        """Enforce rate limiting between requests."""
        async with self._rate_limit_lock:
            elapsed = time.time() - self._last_request_time
            min_interval = 1.0 / self.settings.OVERPASS_RATE_LIMIT
            if elapsed < min_interval:
                await asyncio.sleep(min_interval - elapsed)
            self._last_request_time = time.time()

    def _build_query(self, bbox: Tuple[float, float, float, float], categories: Dict[str, str]) -> str:
        """Build Overpass QL query for multiple categories."""
        min_lat, min_lon, max_lat, max_lon = bbox

        # Build union of all category queries
        subqueries = []
        for cat_name, query_filter in categories.items():
            subqueries.append(
                f'node{query_filter}({min_lat},{min_lon},{max_lat},{max_lon});'
                f'way{query_filter}({min_lat},{min_lon},{max_lat},{max_lon});'
                f'relation{query_filter}({min_lat},{min_lon},{max_lat},{max_lon});'
            )

        union_query = ''.join(subqueries)
        geometry_queries = ''.join(
            f'way{categories[category]}({min_lat},{min_lon},{max_lat},{max_lon});'
            for category in ("primary", "secondary", "tertiary") if category in categories
        )
        geometry_output = f"({geometry_queries});out center geom;" if geometry_queries else ""

        return f"""
        [out:json][timeout:{self.settings.OVERPASS_TIMEOUT}];
        (
          {union_query}
        );
        out center meta;
        {geometry_output}
        """

    async def query_bbox(
        self,
        bbox: Tuple[float, float, float, float],
        category_groups: Optional[List[str]] = None,
        custom_categories: Optional[Dict[str, str]] = None,
    ) -> OverpassResult:
        """
        Query POIs within bounding box.

        Args:
            bbox: (min_lat, min_lon, max_lat, max_lon)
            category_groups: List of category group keys from POI_CATEGORIES
            custom_categories: Optional custom category dict {name: query_filter}
        """
        await self._rate_limit()

        # Build categories dict
        categories = {}
        if custom_categories:
            categories.update(custom_categories)
        else:
            groups = category_groups or list(POI_CATEGORIES.keys())
            for group in groups:
                if group in POI_CATEGORIES:
                    categories.update(POI_CATEGORIES[group])

        if not categories:
            raise ValueError("No categories specified for query")

        query = self._build_query(bbox, categories)

        start_time = time.time()
        last_error = None

        for attempt in range(self.settings.OVERPASS_MAX_RETRIES):
            try:
                logger.debug("Overpass query", attempt=attempt + 1, bbox=bbox, categories=list(categories.keys()))

                response = await self.client.post(
                    self.settings.OVERPASS_ENDPOINT,
                    data={"data": query},
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                )

                response.raise_for_status()
                data = response.json()

                elements = data.get("elements", [])
                query_time = int((time.time() - start_time) * 1000)

                logger.info(
                    "Overpass query success",
                    elements_count=len(elements),
                    query_time_ms=query_time,
                    attempt=attempt + 1,
                )

                return OverpassResult(
                    elements=elements,
                    timestamp=time.time(),
                    query_time_ms=query_time,
                )

            except httpx.TimeoutException as e:
                last_error = f"Timeout: {e}"
                logger.warning("Overpass timeout", attempt=attempt + 1, error=str(e))
            except httpx.HTTPStatusError as e:
                last_error = f"HTTP {e.response.status_code}: {e.response.text}"
                logger.warning("Overpass HTTP error", attempt=attempt + 1, status=e.response.status_code)
            except Exception as e:
                last_error = f"Error: {e}"
                logger.warning("Overpass error", attempt=attempt + 1, error=str(e))

            # Exponential backoff
            if attempt < self.settings.OVERPASS_MAX_RETRIES - 1:
                await asyncio.sleep(2 ** attempt)

        raise RuntimeError(f"Overpass query failed after {self.settings.OVERPASS_MAX_RETRIES} attempts: {last_error}")

    async def query_around_point(
        self,
        lat: float,
        lon: float,
        radius_m: int,
        category_groups: Optional[List[str]] = None,
    ) -> OverpassResult:
        """Query POIs around a point within radius (meters)."""
        # Convert radius to approximate bbox
        lat_delta = radius_m / 111320.0
        lon_delta = radius_m / (111320.0 * abs(__import__('math').cos(__import__('math').radians(lat))))

        bbox = (
            lat - lat_delta,
            lon - lon_delta,
            lat + lat_delta,
            lon + lon_delta,
        )

        return await self.query_bbox(bbox, category_groups)

    def parse_elements(self, elements: List[Dict[str, Any]], category_map: Dict[str, str]) -> List[Dict[str, Any]]:
        """Parse Overpass elements into standardized POI format."""
        pois = {}

        for el in elements:
            try:
                # Get coordinates
                if el["type"] == "node":
                    lat, lon = el["lat"], el["lon"]
                elif "center" in el:
                    lat, lon = el["center"]["lat"], el["center"]["lon"]
                elif "bounds" in el:
                    bounds = el["bounds"]
                    lat = (bounds["minlat"] + bounds["maxlat"]) / 2
                    lon = (bounds["minlon"] + bounds["maxlon"]) / 2
                else:
                    continue  # Skip ways/relations without center or bounds

                tags = el.get("tags", {})
                name = tags.get("name", tags.get("name:id", tags.get("name:en", "Unnamed")))

                # Determine category from tags
                category = self._match_category(tags, category_map)

                poi = {
                    "id": f"{el['type']}{el['id']}",
                    "lat": lat,
                    "lon": lon,
                    "name": name,
                    "category": category,
                    "tags": tags,
                }
                if el["type"] == "way" and category in {"primary", "secondary", "tertiary"}:
                    coordinates = [[point["lon"], point["lat"]] for point in el.get("geometry", [])]
                    if len(coordinates) >= 2 and all(
                        math.isfinite(lon) and math.isfinite(lat) and -180 <= lon <= 180 and -90 <= lat <= 90
                        for lon, lat in coordinates
                    ):
                        poi["geometry"] = {"type": "LineString", "coordinates": coordinates}
                pois[poi["id"]] = poi

            except Exception as e:
                logger.debug("Failed to parse element", element=el, error=str(e))
                continue

        return list(pois.values())

    def _match_category(self, tags: Dict[str, str], category_map: Dict[str, str]) -> str:
        """Match OSM tags to our category system."""
        for cat_name, query_filter in category_map.items():
            if matches_osm_filter(tags, query_filter):
                return cat_name

        # Fallback: try to infer from common tags
        if tags.get("amenity") in ["cafe", "restaurant", "fast_food"]:
            return "cafe"
        if tags.get("shop") in ["convenience", "supermarket"]:
            return "convenience"
        if tags.get("shop") == "laundry":
            return "laundry"

        return "unknown"

    async def close(self):
        await self.client.aclose()


# Singleton instance
_overpass_client: Optional[OverpassClient] = None


def get_overpass_client() -> OverpassClient:
    global _overpass_client
    if _overpass_client is None:
        _overpass_client = OverpassClient()
    return _overpass_client