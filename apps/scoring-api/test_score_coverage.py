import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

import main

LOCATION = {"lat": -6.9175, "lon": 107.6191, "city": "bandung"}


def node(osm_id, tags, lat_offset=0):
    return {
        "id": osm_id, "type": "node",
        "lat": LOCATION["lat"] + lat_offset, "lon": LOCATION["lon"],
        "tags": tags,
    }


class ScoreCoverageTest(unittest.TestCase):
    def score(self, elements):
        with TestClient(main.app) as client:
            engine = main.get_engine()
            cache = SimpleNamespace(get=AsyncMock(return_value=None), set=AsyncMock())
            with (
                patch.object(engine, "settings", SimpleNamespace(
                    DEFAULT_CITY="bandung", SKIP_OVERPASS=False,
                    REDIS_TTL_POI=60, REDIS_TTL_SCORE=60,
                )),
                patch.object(engine, "cache", cache),
                patch("scorer.query_bandung", return_value=None),
                patch("scorer.load_population", return_value=None),
                patch.object(engine.overpass, "query_bbox", AsyncMock(
                    return_value=SimpleNamespace(elements=elements),
                )),
            ):
                return client.post("/score", json=LOCATION)

    def test_unmapped_housing_never_produces_a_score(self):
        response = self.score([
            node(1, {"landuse": "residential"}),
            node(2, {"building": "apartments"}),
            node(3, {"building": "house"}, lat_offset=0.007),
            node(4, {"amenity": "cafe"}),
        ])
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["code"], "INSUFFICIENT_LOCATION_DATA")
        self.assertEqual(response.json()["mapped_groups"], 1)
        self.assertNotIn("score", response.json())

    def test_score_uses_observed_homes_and_reports_coverage(self):
        response = self.score([
            node(1, {"building": "house"}),
            node(2, {"building": "apartments", "building:flats": "4"}),
            node(3, {"highway": "primary"}),
        ])
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["details"]["residential_estimate"], 19)
        self.assertEqual(data["mapped_groups"], 2)
        self.assertEqual(data["data_source"], "OpenStreetMap via Overpass")


    def test_anchor_tags_count_in_both_supported_factors(self):
        response = self.score([
            node(1, {"building": "house"}),
            node(2, {"amenity": "hospital", "emergency": "yes"}),
        ])
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["details"]["anchor_count"], 1)
        self.assertEqual(data["details"]["foot_traffic_count"], 1)
        self.assertAlmostEqual(data["points"]["anchor_facilities"], 1)
        self.assertEqual(sum(data["max_points"].values()), 100)
        self.assertEqual(round(sum(data["points"].values())), data["score"])

    def test_bundled_bandung_data_is_used_by_score_and_map(self):
        with TestClient(main.app) as client:
            score = client.post("/score", json=LOCATION)
            places = client.get("/pois", params={
                "minLat": -6.928, "minLon": 107.609, "maxLat": -6.906, "maxLon": 107.630,
                "categories": "house",
            })
        self.assertEqual(score.status_code, 200)
        self.assertEqual(score.json()["data_source"], "OpenStreetMap Bandung")
        self.assertTrue(score.json()["data_as_of"])
        self.assertEqual(places.status_code, 200)
        self.assertTrue(places.json()["pois"])
        self.assertTrue(all(poi["category"] == "house" for poi in places.json()["pois"]))


    def test_official_population_recovers_score_when_osm_housing_is_missing(self):
        location = {"lat": -6.927, "lon": 107.631, "city": "bandung"}
        with TestClient(main.app) as client:
            response = client.post("/score", json=location)
        self.assertEqual(response.status_code, 200)
        result = response.json()
        with TestClient(main.app) as client, patch("scorer.load_population", return_value=None):
            without_population = client.post("/score", json=location)
        self.assertEqual(without_population.status_code, 422)
        self.assertEqual(without_population.json()["mapped_groups"], 4)
        self.assertEqual(result["mapped_groups"], 5)
        self.assertEqual(result["details"]["population_source"], "Disdukcapil Kota Bandung")
        self.assertEqual(result["details"]["population_period"], "Semester 1 2026")
        self.assertGreater(result["details"]["residential_estimate"], 0)


    def test_business_selection_changes_only_competitors_and_isolates_cache(self):
        with TestClient(main.app) as client:
            general = client.post("/score", json=LOCATION).json()
            cafe = client.post("/score", json={**LOCATION, "business_type": "cafe"}).json()
            laundry = client.post("/score", json={**LOCATION, "business_type": "laundry"}).json()
            cafe_again = client.post("/score", json={**LOCATION, "business_type": "cafe"}).json()
            places = client.get("/pois", params={
                "minLat": -6.928, "minLon": 107.609, "maxLat": -6.906, "maxLon": 107.630,
                "business_type": "laundry",
            })
            invalid = client.post("/score", json={**LOCATION, "business_type": "unknown"})

        self.assertIsNone(general["business_type"])
        self.assertEqual(cafe["business_type"], "cafe")
        self.assertEqual(laundry["business_type"], "laundry")
        self.assertGreater(general["details"]["competitor_count"], cafe["details"]["competitor_count"])
        self.assertGreater(cafe["details"]["competitor_count"], laundry["details"]["competitor_count"])
        self.assertEqual(cafe_again["details"], cafe["details"])
        self.assertEqual(cafe_again["score"], cafe["score"])
        for key in cafe["points"]:
            if key != "competitor_density":
                self.assertEqual(cafe["points"][key], laundry["points"][key])
        self.assertGreater(laundry["points"]["competitor_density"], cafe["points"]["competitor_density"])
        self.assertEqual(invalid.status_code, 422)
        self.assertEqual(places.status_code, 200)
        competitor_categories = set(main.POI_CATEGORIES["competitors"])
        visible_competitors = [
            poi for poi in places.json()["pois"] if poi["category"] in competitor_categories
        ]
        self.assertTrue(visible_competitors)
        self.assertTrue(all(poi["category"] == "laundry" for poi in visible_competitors))


    def test_long_road_uses_nearest_line_in_normal_score_endpoint(self):
        from pyproj import Transformer
        inverse = Transformer.from_crs(
            f"+proj=aeqd +lat_0={LOCATION['lat']} +lon_0={LOCATION['lon']} +datum=WGS84 +units=m",
            "EPSG:4326", always_xy=True,
        )
        coordinates = [inverse.transform(100, -2000), inverse.transform(100, 4000)]
        center_lon, center_lat = inverse.transform(100, 1000)
        road = {
            "id": 100, "type": "way",
            "center": {"lat": center_lat, "lon": center_lon},
            "tags": {"highway": "primary"},
            "geometry": [{"lat": lat, "lon": lon} for lon, lat in coordinates],
        }
        response = self.score([node(1, {"building": "house"}), road])
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["details"]["nearest_road_method"], "line")
        self.assertAlmostEqual(result["details"]["nearest_road_m"], 100, places=2)
        self.assertAlmostEqual(result["points"]["road_accessibility"], 14.25, places=2)


if __name__ == "__main__":
    unittest.main()
