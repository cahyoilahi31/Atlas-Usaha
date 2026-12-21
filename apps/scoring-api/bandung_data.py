from functools import lru_cache
import gzip
import json
from pathlib import Path

from shapely.geometry import box, shape

from overpass import anchor_category

SNAPSHOT_PATH = Path(__file__).with_name("data") / "bandung-osm.json.gz"
ROADS_PATH = SNAPSHOT_PATH.with_name("bandung-roads.json.gz")
SOURCE = "OpenStreetMap Bandung"


@lru_cache(maxsize=1)
def load_snapshot():
    if not SNAPSHOT_PATH.is_file():
        return None
    with gzip.open(SNAPSHOT_PATH, "rt", encoding="utf-8") as stream:
        snapshot = json.load(stream)
    if ROADS_PATH.is_file():
        with gzip.open(ROADS_PATH, "rt", encoding="utf-8") as stream:
            roads = json.load(stream)
        by_id = {poi["id"]: poi for poi in snapshot["pois"] if poi["category"] not in {"primary", "secondary", "tertiary"}}
        by_id.update({poi["id"]: poi for poi in roads["pois"]})
        snapshot["pois"] = list(by_id.values())
        snapshot["roads_updated_at"] = roads["osm_updated_at"]
    return snapshot


def poi_in_bbox(poi, bbox):
    south, west, north, east = bbox
    if poi.get("geometry"):
        return shape(poi["geometry"]).intersects(box(west, south, east, north))
    return south <= poi["lat"] <= north and west <= poi["lon"] <= east


def query_bandung(bbox, categories, *, require_full_coverage=False, limit=None):
    snapshot = load_snapshot()
    if snapshot is None:
        return None

    south, west, north, east = bbox
    min_lat, min_lon, max_lat, max_lon = snapshot["bounds"]
    if south >= max_lat or north <= min_lat or west >= max_lon or east <= min_lon:
        return None
    if require_full_coverage and not (
        min_lat <= south <= north <= max_lat and min_lon <= west <= east <= max_lon
    ):
        return None

    in_view = (
        poi for poi in snapshot["pois"]
        if poi_in_bbox(poi, bbox)
    )
    if limit is None:
        pois = [poi for poi in in_view if poi["category"] in categories]
    else:
        candidates = []
        for poi in in_view:
            anchor = anchor_category(poi)
            if anchor in categories and anchor != poi["category"]:
                candidates.append({**poi, "category": anchor})
            elif poi["category"] in categories:
                candidates.append(poi)

        # Spread the sample across the viewport before adding denser pockets.
        rows = {}
        for poi in candidates:
            cell = (int((poi["lat"] - south) / (north - south) * 12),
                    int((poi["lon"] - west) / (east - west) * 12))
            rows.setdefault(cell, []).append(poi)
        ranked = []
        for cell_pois in rows.values():
            cell_pois.sort(key=lambda poi: poi["category"] == "house")
            ranked.extend(enumerate(cell_pois))
        ranked.sort(key=lambda entry: entry[0])
        pois = [poi for _, poi in ranked[:limit]]

    return pois, snapshot["osm_updated_at"]
