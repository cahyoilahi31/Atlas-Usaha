# Scoring Engine - Core Business Logic

import math
from typing import Dict, List, Tuple, Optional, Any
from datetime import datetime
import structlog

from config import (
    get_settings,
    SCORING_WEIGHTS,
    SCORE_LEVELS,
    RADII_M,
    POI_CATEGORIES,
    CITY_BOUNDS,
)
from bandung_data import SOURCE as BANDUNG_SOURCE, load_snapshot, query_bandung, poi_in_bbox
from bandung_population import POPULATION_SOURCE, estimate_population, load_population
from models import ScoreResponse, ScoreBreakdown, ScoreDetails, ScoreLevel
from features import (
    extract_features,
    compute_normalized_features,
    haversine,
    bbox_from_point,
)
from overpass import get_overpass_client, OverpassClient
from cache import get_cache
from clustering import find_competitor_gaps, analyze_market_saturation

logger = structlog.get_logger()


def score_points(normalized: Dict[str, float]) -> Dict[str, float]:
    # All normalized features already point in the favorable direction.
    return {name: normalized[name] * abs(weight) * 100 for name, weight in SCORING_WEIGHTS.items()}


def weighted_score(points: Dict[str, float]) -> int:
    return max(0, min(100, round(sum(points.values()))))


class InsufficientLocationData(Exception):
    def __init__(self, data_source: str, mapped_groups: int, data_as_of: Optional[str] = None):
        self.data_source = data_source
        self.mapped_groups = mapped_groups
        self.data_as_of = data_as_of


class ScoringEngine:
    def __init__(self):
        self.settings = get_settings()
        self.cache = get_cache()
        self.overpass: OverpassClient = get_overpass_client()
        self._supabase_client = None
    
    def _get_supabase_client(self):
        if self._supabase_client is None:
            from supabase import create_client
            self._supabase_client = create_client(
                self.settings.SUPABASE_URL, 
                self.settings.SUPABASE_SERVICE_KEY
            )
        return self._supabase_client

    async def score_location(
        self,
        lat: float,
        lon: float,
        city: Optional[str] = None,
        business_type: Optional[str] = None,
    ) -> ScoreResponse:
        """
        Compute feasibility score for a location.

        Args:
            lat, lon: Location coordinates
            city: City context for bounds/cache
            business_type: Type of business (cafe, restaurant, etc.)

        Returns:
            ScoreResponse with score, breakdown, and recommendation
        """
        city = city or self.settings.DEFAULT_CITY
        snapshot = load_snapshot() if city == "bandung" else None
        snapshot_date = snapshot["osm_updated_at"] if snapshot else None
        population_data = load_population() if city == "bandung" else None
        population_period = population_data[0] if population_data else None
        cache_key_parts = ["v8", city, snapshot_date, snapshot.get("roads_updated_at") if snapshot else None, population_period, f"{lat:.6f}", f"{lon:.6f}"]
        if business_type:
            cache_key_parts.append(business_type)

        # Check cache
        cached = await self.cache.get("score", *cache_key_parts)
        if cached:
            logger.info("Score cache hit", lat=lat, lon=lon, city=city)
            cached["cached"] = True
            return ScoreResponse(**cached)

        logger.info("Computing score", lat=lat, lon=lon, city=city)

        try:
            # 1. Fetch POIs from Overpass
            pois, data_source, data_as_of = await self._fetch_pois_for_scoring(lat, lon, city)

            # 2. Extract features
            population = estimate_population(lat, lon, RADII_M["residential"]) if population_data else None
            features = extract_features(pois, lat, lon, population[0] if population else None, business_type)

            if not features.has_enough_data:
                raise InsufficientLocationData(data_source, features.mapped_groups, data_as_of)

            # 3. Normalize features
            normalized = compute_normalized_features(features)

            # 4. Calculate weighted score
            points = score_points(normalized)
            final_score = weighted_score(points)

            # 5. Determine level
            level = self._get_score_level(final_score)

            # 6. Generate recommendation
            recommendation = self._generate_recommendation(
                final_score, normalized, features, business_type
            )

            # 7. Build response
            breakdown = ScoreBreakdown(
                competitor_density=normalized["competitor_density"],
                foot_traffic_density=normalized["foot_traffic_density"],
                residential_population=normalized["residential_population"],
                road_accessibility=normalized["road_accessibility"],
                anchor_facilities=normalized["anchor_facilities"],
            )

            details = ScoreDetails(
                competitor_count=features.competitor_count,
                foot_traffic_count=features.foot_traffic_count,
                residential_estimate=features.residential_population_estimate,
                population_source=POPULATION_SOURCE if population else "Hunian OpenStreetMap",
                population_period=population[1] if population else None,
                nearest_road_m=features.nearest_road_m,
                nearest_road_method=features.nearest_road_method,
                roads_as_of=snapshot.get("roads_updated_at") if snapshot and data_source == BANDUNG_SOURCE else None,
                anchor_count=features.anchor_count,
                radii_m=RADII_M,
            )

            response = ScoreResponse(
                business_type=business_type,
                score=final_score,
                breakdown=breakdown,
                points=points,
                max_points={name: abs(weight) * 100 for name, weight in SCORING_WEIGHTS.items()},
                recommendation=recommendation,
                level=level,
                details=details,
                location={"lat": lat, "lon": lon},
                computed_at=datetime.now(),
                cached=False,
                data_source=data_source,
                data_as_of=data_as_of,
                mapped_groups=features.mapped_groups,
            )

            # Cache the result
            await self.cache.set("score", response.model_dump(), self.settings.REDIS_TTL_SCORE, *cache_key_parts)

            logger.info("Score computed", score=final_score, level=level, lat=lat, lon=lon)
            return response

        except InsufficientLocationData:
            raise
        except Exception as e:
            logger.error("Scoring failed", lat=lat, lon=lon, error=str(e))
            raise

    async def _fetch_pois_for_scoring(
        self,
        lat: float,
        lon: float,
        city: str,
    ) -> Tuple[List[Dict[str, Any]], str, Optional[str]]:
        """Fetch mapped features for the analysis and retain their source."""
        bbox = bbox_from_point(lat, lon, max(RADII_M.values()))
        categories = {
            category: query
            for group in POI_CATEGORIES.values()
            for category, query in group.items()
        }
        if city == "bandung":
            local = query_bandung(bbox, categories, require_full_coverage=True)
            if local is not None:
                pois, osm_updated_at = local
                return pois, BANDUNG_SOURCE, osm_updated_at

        cache_key = f"score-pois-v4:{city}:{lat:.6f}:{lon:.6f}"
        cached = await self.cache.get("pois", cache_key)
        if cached is not None:
            return cached["pois"], cached["source"], None

        if not self.settings.SKIP_OVERPASS:
            try:
                result = await self.overpass.query_bbox(bbox, custom_categories=categories)
                pois = self.overpass.parse_elements(result.elements, categories)
                source = "OpenStreetMap via Overpass"
            except Exception as exc:
                logger.warning("Overpass query failed, falling back to Supabase", error=str(exc))
                pois = await self.fetch_pois_from_supabase(city, bbox, categories)
                source = "Data OpenStreetMap di Supabase"
        else:
            pois = await self.fetch_pois_from_supabase(city, bbox, categories)
            source = "Data OpenStreetMap di Supabase"

        if pois:
            await self.cache.set("pois", {"pois": pois, "source": source}, self.settings.REDIS_TTL_POI, cache_key)
        return pois, source, None

    async def fetch_pois_from_supabase(
        self,
        city: Optional[str],
        bbox: Tuple[float, float, float, float],
        categories: Dict[str, str],
    ) -> List[Dict[str, Any]]:
        """Fetch POIs from Supabase as fallback when Overpass is unavailable."""
        try:
            client = self._get_supabase_client()
            
            # Query POIs within bbox
            min_lat, min_lon, max_lat, max_lon = bbox
            
            # Query pois table with spatial filter
            query = client.table("pois").select("id,lat,lon,name,category,tags")
            if city:
                query = query.eq("city", city)
            result = query.gte("lat", min_lat).lte("lat", max_lat).gte("lon", min_lon).lte("lon", max_lon).execute()
            
            if not result.data:
                logger.warning("No POIs found in Supabase for bbox", bbox=bbox)
                return []
            
            # Convert to same format as Overpass
            pois = []
            category_map = {}
            for group, cats in POI_CATEGORIES.items():
                for cat_id, query in cats.items():
                    category_map[cat_id] = query
            
            for row in result.data:
                # Determine category from tags
                cat_id = "unknown"
                if row.get("category"):
                    cat_id = row["category"]
                
                # Check if category is in our categories of interest
                if cat_id in categories or not categories:
                    pois.append({
                        "id": row["id"],
                        "lat": row["lat"],
                        "lon": row["lon"],
                        "name": row.get("name", "Unknown"),
                        "category": cat_id,
                        "tags": row.get("tags", {}),
                    })
            
            return pois
            
        except Exception as e:
            logger.error("Supabase fallback also failed", error=str(e))
            raise RuntimeError("Data lokasi tidak tersedia") from e

    def _get_score_level(self, score: int) -> ScoreLevel:
        for level_info in SCORE_LEVELS:
            if level_info["min"] <= score <= level_info["max"]:
                return ScoreLevel(level_info["label"])
        return ScoreLevel.KURANG_LAYAK

    def _generate_recommendation(
        self,
        score: int,
        normalized: Dict[str, float],
        features: Any,
        business_type: Optional[str] = None,
    ) -> str:
        """Generate human-readable recommendation in Indonesian."""

        # Find strongest and weakest factors
        factor_labels = {
            "competitor_density": "Kompetitor",
            "foot_traffic_density": "Akses Pelanggan",
            "residential_population": "Tangkap Area",
            "road_accessibility": "Akses Jalan",
            "anchor_facilities": "Fasilitas Pendukung",
        }

        # Convert normalized to percentages for display
        percentages = {k: round(v * 100) for k, v in normalized.items()}

        # Strongest (highest normalized value, but for competitor it's inverse)
        strongest_key = max(normalized, key=normalized.get)
        weakest_key = min(normalized, key=normalized.get)

        strongest = factor_labels.get(strongest_key, strongest_key)
        weakest = factor_labels.get(weakest_key, weakest_key)

        # Level description
        if score >= 80:
            level_desc = "Sangat Layak"
            base_msg = "Lokasi ini sangat potensial untuk dibuka usaha."
        elif score >= 60:
            level_desc = "Layak"
            base_msg = "Lokasi ini layak dengan pertimbangan minor."
        elif score >= 40:
            level_desc = "Perlu Pertimbangan"
            base_msg = "Lokasi ini memerlukan analisis lebih mendalam sebelum memutuskan."
        else:
            level_desc = "Kurang Layak"
            base_msg = "Lokasi ini tidak direkomendasikan untuk usaha jenis ini."

        # Business-specific advice
        specific_advice = self._get_business_advice(business_type, normalized, features)

        return f"""{level_desc} ({score}/100).
{base_msg}
Kelebihan: {strongest} ({percentages[strongest_key]}/100).
Risiko: {weakest} ({percentages[weakest_key]}/100).
{specific_advice}"""

    def _get_business_advice(
        self,
        business_type: Optional[str],
        normalized: Dict[str, float],
        features: Any,
    ) -> str:
        """Generate business-specific advice."""
        if not business_type:
            return "Saran: Lakukan survei lapangan untuk validasi lebih lanjut."

        advice_map = {
            "cafe": self._advice_cafe,
            "restaurant": self._advice_restaurant,
            "convenience": self._advice_convenience,
            "laundry": self._advice_laundry,
            "beauty": self._advice_beauty,
        }

        advice_fn = advice_map.get(business_type)
        if advice_fn:
            return advice_fn(normalized, features)
        return "Saran: Sesuaikan konsep usaha dengan karakteristik lokasi."

    def _advice_cafe(self, normalized: Dict, features: Any) -> str:
        tips = []
        if normalized["foot_traffic_density"] > 0.7:
            tips.append("Cocok untuk kafe malam dengan target pelajar/pekerja.")
        if normalized["competitor_density"] < 0.4:
            tips.append("Banyak kompetitor - diferensiasi dengan konsep unik/produk signature.")
        if features.parking_count == 0:
            tips.append("Parkir terbatas - pertimbangkan layanan antar/ambil atau kolaborasi parkir tetangga.")
        return "Saran: " + " ".join(tips) if tips else "Saran: Lokasi umum cocok untuk kafe."

    def _advice_restaurant(self, normalized: Dict, features: Any) -> str:
        tips = []
        if normalized["residential_population"] > 0.6:
            tips.append("Area residensial padat - cocok untuk keluarga/makan siang.")
        if normalized["road_accessibility"] < 0.4:
            tips.append("Akses jalan terbatas - pastikan parkir memadai.")
        if normalized["anchor_facilities"] > 0.5:
            tips.append("Dekat fasilitas besar - potensi tangkap pelanggan transit.")
        return "Saran: " + " ".join(tips) if tips else "Saran: Evaluasi konsep menu vs demografi sekitar."

    def _advice_convenience(self, normalized: Dict, features: Any) -> str:
        tips = []
        if normalized["residential_population"] > 0.7:
            tips.append("Sangat cocok - kebutuhan harian warga sekitar tinggi.")
        if normalized["competitor_density"] < 0.5:
            tips.append("Kompetitor minimarket banyak - fokus pada produk lokal/unik.")
        if normalized["road_accessibility"] > 0.7:
            tips.append("Akses baik - cocok untuk format drive-thru/parkir mudah.")
        return "Saran: " + " ".join(tips) if tips else "Saran: Format minimarket standar cocok."

    def _advice_laundry(self, normalized: Dict, features: Any) -> str:
        tips = []
        if normalized["residential_population"] > 0.6:
            tips.append("Area padat - target mahasiswa/kost/pekerja tanpa fasilitas cuci.")
        if normalized["competitor_density"] < 0.5:
            tips.append("Banyak laundry - diferensiasi dengan kilat/express atau layanan antar.")
        return "Saran: " + " ".join(tips) if tips else "Saran: Fokus kecepatan & harga bersaing."

    def _advice_beauty(self, normalized: Dict, features: Any) -> str:
        tips = []
        if normalized["foot_traffic_density"] > 0.6:
            tips.append("Lalu lintas tinggi - cocok untuk walk-in & impulse visit.")
        if normalized["competitor_density"] < 0.5:
            tips.append("Kompetitor banyak - spesialisasi treatment atau brand exclusive.")
        return "Saran: " + " ".join(tips) if tips else "Saran: Branding visual & lokasi strategis kunci."


async def precompute_city_grid(city: str, resolution: int = 8) -> Dict[str, Any]:
    """
    Pre-compute scores for all H3 cells in a city.
    Used by nightly GitHub Action.
    """
    settings = get_settings()
    cache = get_cache()
    overpass = get_overpass_client()
    engine = ScoringEngine()

    if city not in CITY_BOUNDS:
        raise ValueError(f"Unknown city: {city}")

    bounds = CITY_BOUNDS[city]
    bbox = (bounds["minLat"], bounds["minLon"], bounds["maxLat"], bounds["maxLon"])

    # Get all H3 cells
    import h3
    from shapely.geometry import Polygon

    # Create H3 LatLngPoly from bounds (note: h3 uses lat,lon order)
    # Bounds are minLat, minLon, maxLat, maxLon
    # LatLngPoly expects [(lat, lon), ...] in counter-clockwise order
    latlng_poly = h3.LatLngPoly([
        (bounds["minLat"], bounds["minLon"]),
        (bounds["minLat"], bounds["maxLon"]),
        (bounds["maxLat"], bounds["maxLon"]),
        (bounds["maxLat"], bounds["minLon"]),
    ])

    cells = h3.polygon_to_cells(latlng_poly, resolution)
    logger.info("Precomputing grid", city=city, cells=len(cells), resolution=resolution)

    # Fetch all POIs for city once
    all_categories = {}
    for group, cats in POI_CATEGORIES.items():
        all_categories.update(cats)

    result = await overpass.query_bbox(bbox, custom_categories=all_categories)
    all_pois = overpass.parse_elements(result.elements, all_categories)

    # Group POIs by category for faster lookup
    from features import haversine
    pois_by_cat = {}
    for poi in all_pois:
        cat = poi.get("category", "unknown")
        if cat not in pois_by_cat:
            pois_by_cat[cat] = []
        pois_by_cat[cat].append(poi)

    # Score each cell
    scored_cells = []
    for i, h3_idx in enumerate(cells):
        lat, lon = h3.cell_to_latlng(h3_idx)

        # Filter POIs within max radius for this cell
        cell_pois = []
        max_r = max(RADII_M.values())
        for cat, cat_pois in pois_by_cat.items():
            for poi in cat_pois:
                dist = haversine(lat, lon, poi["lat"], poi["lon"])
                if dist <= max_r or (poi.get("geometry") and poi_in_bbox(poi, bbox_from_point(lat, lon, max_r))):
                    poi_with_dist = poi.copy()
                    poi_with_dist["distance"] = dist
                    cell_pois.append(poi_with_dist)

        # Extract features and score
        population = estimate_population(lat, lon, RADII_M["residential"]) if city == "bandung" else None
        features = extract_features(cell_pois, lat, lon, population[0] if population else None)
        if not features.has_enough_data:
            continue
        normalized = compute_normalized_features(features)

        final_score = weighted_score(score_points(normalized))

        breakdown = ScoreBreakdown(
            competitor_density=normalized["competitor_density"],
            foot_traffic_density=normalized["foot_traffic_density"],
            residential_population=normalized["residential_population"],
            road_accessibility=normalized["road_accessibility"],
            anchor_facilities=normalized["anchor_facilities"],
        )

        scored_cells.append({
            "h3_index": h3_idx,
            "lat": lat,
            "lon": lon,
            "score": final_score,
            "breakdown": breakdown.model_dump(),
            "resolution": resolution,
        })

        # Progress log
        if (i + 1) % 100 == 0:
            logger.info("Grid progress", city=city, done=i + 1, total=len(cells))

    # Store in cache
    grid_data = {
        "city": city,
        "resolution": resolution,
        "cells": scored_cells,
        "bbox": {
            "minLat": bounds["minLat"],
            "minLon": bounds["minLon"],
            "maxLat": bounds["maxLat"],
            "maxLon": bounds["maxLon"],
        },
        "computed_at": datetime.now().isoformat(),
    }

    await cache.set("grid", grid_data, settings.REDIS_TTL_GRID, "v6", city, resolution)

    logger.info("Grid precompute complete", city=city, cells=len(scored_cells))
    return grid_data