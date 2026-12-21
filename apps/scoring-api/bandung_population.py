from functools import lru_cache
import gzip
import json
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.ops import unary_union

SNAPSHOT_PATH = Path(__file__).with_name("data") / "bandung-population.json.gz"
POPULATION_SOURCE = "Disdukcapil Kota Bandung"
TO_METERS = Transformer.from_crs("EPSG:4326", "EPSG:32748", always_xy=True)


@lru_cache(maxsize=1)
def load_population():
    if not SNAPSHOT_PATH.is_file():
        return None
    with gzip.open(SNAPSHOT_PATH, "rt", encoding="utf-8") as stream:
        snapshot = json.load(stream)
    districts = [(shape(item["geometry"]), item["population"]) for item in snapshot["districts"]]
    return snapshot["period"], districts


def estimate_population(lat: float, lon: float, radius_m: int):
    data = load_population()
    if data is None:
        return None

    period, districts = data
    circle = Point(*TO_METERS.transform(lon, lat)).buffer(radius_m)
    overlaps = []
    population = 0.0
    for district, total in districts:
        if district.intersects(circle):
            overlap = district.intersection(circle)
            overlaps.append(overlap)
            population += total * overlap.area / district.area

    # Allow tiny boundary gaps from the underlying administrative polygons.
    if unary_union(overlaps).area < circle.area * 0.995:
        return None
    return round(population), period
