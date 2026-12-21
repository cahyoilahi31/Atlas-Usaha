import unittest
from unittest.mock import patch

from pyproj import Transformer

from bandung_data import query_bandung
from features import extract_features
from overpass import OverpassClient

LAT, LON = -6.9175, 107.6191
INVERSE = Transformer.from_crs(
    f"+proj=aeqd +lat_0={LAT} +lon_0={LON} +datum=WGS84 +units=m",
    "EPSG:4326", always_xy=True,
)


def road(distance, category="primary"):
    coordinates = [list(INVERSE.transform(distance, -2000)), list(INVERSE.transform(distance, 4000))]
    lon, lat = INVERSE.transform(distance, 1000)
    return {
        "id": f"way{distance}", "category": category, "lat": lat, "lon": lon, "tags": {},
        "geometry": {"type": "LineString", "coordinates": coordinates},
    }


class RoadDistanceTest(unittest.TestCase):
    def test_crossing_road_is_loaded_when_center_is_outside_bbox(self):
        crossing = road(100)
        snapshot = {
            "bounds": [-7.0, 107.5, -6.82, 107.78],
            "osm_updated_at": "2026-12-20T00:00:00Z", "pois": [crossing],
        }
        with patch("bandung_data.load_snapshot", return_value=snapshot):
            pois, _ = query_bandung(
                (LAT - .004, LON - .004, LAT + .004, LON + .004), {"primary"}
            )
        self.assertEqual(pois, [crossing])

    def test_nearest_segment_and_search_radius(self):
        features = extract_features([road(100), road(40)], LAT, LON)
        self.assertAlmostEqual(features.nearest_road_m, 40, places=2)
        self.assertEqual(features.nearest_road_method, "line")
        self.assertAlmostEqual(extract_features([road(0)], LAT, LON).nearest_road_m, 0, places=2)
        outside = extract_features([road(501)], LAT, LON)
        self.assertEqual(outside.nearest_road_method, "unavailable")
        self.assertEqual(outside.nearest_road_m, 2000)

    def test_old_point_data_and_parking_keep_their_behavior(self):
        legacy = {"id": "node1", "lat": LAT, "lon": LON, "category": "primary", "tags": {}}
        features = extract_features([legacy], LAT, LON)
        self.assertEqual(features.nearest_road_m, 0)
        self.assertEqual(features.nearest_road_method, "point")
        features = extract_features([{**legacy, "category": "parking"}], LAT, LON)
        self.assertEqual(features.nearest_road_method, "unavailable")
        self.assertEqual(features.parking_count, 1)

    def test_overpass_geometry_replaces_center_only_duplicate(self):
        poi = road(100)
        source = {
            "id": 1, "type": "way", "center": {"lat": poi["lat"], "lon": poi["lon"]},
            "tags": {"highway": "primary"},
        }
        full = {**source, "geometry": [{"lon": lon, "lat": lat} for lon, lat in poi["geometry"]["coordinates"]]}
        del full["center"]
        coordinates = poi["geometry"]["coordinates"]
        full["bounds"] = {
            "minlat": min(p[1] for p in coordinates), "maxlat": max(p[1] for p in coordinates),
            "minlon": min(p[0] for p in coordinates), "maxlon": max(p[0] for p in coordinates),
        }
        parser = object.__new__(OverpassClient)
        parsed = parser.parse_elements([source, full], {"primary": '["highway"="primary"]'})
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0]["geometry"], poi["geometry"])


if __name__ == "__main__":
    unittest.main()
