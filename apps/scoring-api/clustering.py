# Clustering for Competitor Gap Analysis

from typing import List, Tuple, Dict, Any, Optional
from dataclasses import dataclass
import numpy as np
import h3
from sklearn.cluster import DBSCAN
from sklearn.preprocessing import StandardScaler
import structlog

from config import CITY_BOUNDS
from features import haversine, get_h3_cells_in_bbox, h3_cell_to_latlon

logger = structlog.get_logger()


@dataclass
class ClusterResult:
    labels: Dict[str, str]  # h3_index -> label
    cluster_centers: List[Tuple[float, float]]
    n_clusters: int
    noise_points: int


@dataclass
class GapArea:
    h3_index: str
    lat: float
    lon: float
    label: str  # "OPPORTUNITY", "LOW_COMPETITION", "SATURATED"
    nearest_competitor_m: float
    competitor_count_nearby: int


def cluster_competitors(
    competitor_points: List[Tuple[float, float]],
    eps_m: float = 300,
    min_samples: int = 3,
) -> ClusterResult:
    """
    Cluster competitor locations using DBSCAN.

    Args:
        competitor_points: List of (lat, lon) tuples
        eps_m: Maximum distance between points in cluster (meters)
        min_samples: Minimum points to form a cluster

    Returns:
        ClusterResult with labels and metadata
    """
    if len(competitor_points) < min_samples:
        return ClusterResult(
            labels={},
            cluster_centers=[],
            n_clusters=0,
            noise_points=len(competitor_points),
        )

    # Convert to UTM-like coordinates for DBSCAN (meters)
    # Use simple equirectangular projection centered on mean
    mean_lat = np.mean([p[0] for p in competitor_points])
    mean_lon = np.mean([p[1] for p in competitor_points])

    coords = []
    for lat, lon in competitor_points:
        x = (lon - mean_lon) * 111320 * math.cos(math.radians(mean_lat))
        y = (lat - mean_lat) * 111320
        coords.append([x, y])

    coords = np.array(coords)

    # Run DBSCAN
    clustering = DBSCAN(eps=eps_m, min_samples=min_samples, metric="euclidean").fit(coords)
    labels = clustering.labels_

    # Compute cluster centers (in original lat/lon)
    cluster_centers = []
    unique_labels = set(labels)
    for label in unique_labels:
        if label == -1:
            continue
        mask = labels == label
        cluster_points = np.array(competitor_points)[mask]
        center_lat = np.mean(cluster_points[:, 0])
        center_lon = np.mean(cluster_points[:, 1])
        cluster_centers.append((center_lat, center_lon))

    # Map to H3 cells (resolution 8)
    h3_labels = {}
    for i, (lat, lon) in enumerate(competitor_points):
        h3_idx = h3.latlng_to_cell(lat, lon, 8)
        label = labels[i]
        if label == -1:
            h3_labels[h3_idx] = "noise"
        else:
            h3_labels[h3_idx] = f"cluster_{label}"

    return ClusterResult(
        labels=h3_labels,
        cluster_centers=cluster_centers,
        n_clusters=len(cluster_centers),
        noise_points=np.sum(labels == -1),
    )


def find_competitor_gaps(
    city: str,
    competitor_points: List[Tuple[float, float]],
    resolution: int = 8,
    opportunity_threshold_m: float = 500,
    low_comp_threshold_m: float = 200,
) -> List[Dict[str, Any]]:
    """
    Find underserved areas (gaps) in a city based on competitor locations.

    Args:
        city: City key from CITY_BOUNDS
        competitor_points: List of (lat, lon) competitor locations
        resolution: H3 resolution for grid
        opportunity_threshold_m: Distance for "opportunity" label
        low_comp_threshold_m: Distance for "low_competition" label

    Returns:
        List of gap areas with labels and metadata
    """
    if city not in CITY_BOUNDS:
        raise ValueError(f"Unknown city: {city}")

    bounds = CITY_BOUNDS[city]
    bbox = (bounds["minLat"], bounds["minLon"], bounds["maxLat"], bounds["maxLon"])

    # Get all H3 cells in city
    city_cells = get_h3_cells_in_bbox(bbox, resolution)

    if not competitor_points:
        # No competitors - all cells are opportunities
        gaps = []
        for h3_idx in city_cells:
            lat, lon = h3_cell_to_latlon(h3_idx)
            gaps.append({
                "h3_index": h3_idx,
                "lat": lat,
                "lon": lon,
                "label": "OPPORTUNITY",
                "nearest_competitor_m": float("inf"),
                "competitor_count_nearby": 0,
            })
        return gaps

    # For each cell, find distance to nearest competitor
    gaps = []
    for h3_idx in city_cells:
        lat, lon = h3_cell_to_latlon(h3_idx)

        # Find nearest competitor
        min_dist = float("inf")
        nearby_count = 0
        for comp_lat, comp_lon in competitor_points:
            dist = haversine(lat, lon, comp_lat, comp_lon)
            if dist < min_dist:
                min_dist = dist
            if dist < 1000:  # Count competitors within 1km
                nearby_count += 1

        # Label based on distance
        if min_dist > opportunity_threshold_m:
            label = "OPPORTUNITY"
        elif min_dist > low_comp_threshold_m:
            label = "LOW_COMPETITION"
        else:
            label = "SATURATED"

        gaps.append({
            "h3_index": h3_idx,
            "lat": lat,
            "lon": lon,
            "label": label,
            "nearest_competitor_m": round(min_dist, 1),
            "competitor_count_nearby": nearby_count,
        })

    return gaps


def analyze_market_saturation(
    city: str,
    competitor_points: List[Tuple[float, float]],
    resolution: int = 8,
) -> Dict[str, Any]:
    """
    Analyze overall market saturation for a city.

    Returns:
        Dict with saturation metrics
    """
    bounds = CITY_BOUNDS[city]
    bbox = (bounds["minLat"], bounds["minLon"], bounds["maxLat"], bounds["maxLon"])
    city_cells = get_h3_cells_in_bbox(bbox, resolution)

    total_cells = len(city_cells)
    if total_cells == 0:
        return {"error": "No cells in city bounds"}

    gaps = find_competitor_gaps(city, competitor_points, resolution)

    # Count by label
    label_counts = {}
    for gap in gaps:
        label = gap["label"]
        label_counts[label] = label_counts.get(label, 0) + 1

    # Calculate saturation index
    saturated = label_counts.get("SATURATED", 0)
    low_comp = label_counts.get("LOW_COMPETITION", 0)
    opportunity = label_counts.get("OPPORTUNITY", 0)

    saturation_index = saturated / total_cells if total_cells > 0 else 0

    return {
        "city": city,
        "total_hex_cells": total_cells,
        "competitor_count": len(competitor_points),
        "saturation_index": round(saturation_index, 3),
        "label_distribution": label_counts,
        "opportunity_percentage": round(opportunity / total_cells * 100, 1),
        "low_competition_percentage": round(low_comp / total_cells * 100, 1),
        "saturated_percentage": round(saturated / total_cells * 100, 1),
        "avg_competitors_per_cell": round(len(competitor_points) / total_cells, 2) if total_cells > 0 else 0,
    }


def get_cluster_based_recommendations(
    city: str,
    competitor_points: List[Tuple[float, float]],
    resolution: int = 8,
    top_n: int = 10,
) -> List[Dict[str, Any]]:
    """
    Get top recommended locations based on gap analysis.

    Returns:
        List of recommended locations with scores
    """
    gaps = find_competitor_gaps(city, competitor_points, resolution)

    # Filter to opportunities and low competition
    candidates = [g for g in gaps if g["label"] in ["OPPORTUNITY", "LOW_COMPETITION"]]

    # Sort by distance to nearest competitor (descending = better)
    candidates.sort(key=lambda x: x["nearest_competitor_m"], reverse=True)

    # Add some diversity - don't recommend adjacent cells
    recommended = []
    used_cells = set()

    for cand in candidates:
        h3_idx = cand["h3_index"]
        if h3_idx in used_cells:
            continue

        # Mark this cell and its neighbors as used
        neighbors = h3.k_ring(h3_idx, 1)
        used_cells.update(neighbors)

        recommended.append({
            "h3_index": h3_idx,
            "lat": cand["lat"],
            "lon": cand["lon"],
            "label": cand["label"],
            "nearest_competitor_m": cand["nearest_competitor_m"],
            "recommendation_score": min(100, int(cand["nearest_competitor_m"] / 10)),
        })

        if len(recommended) >= top_n:
            break

    return recommended


# Need math import
import math