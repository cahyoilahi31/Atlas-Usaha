from collections import defaultdict
import gzip
import json

import httpx
from shapely import make_valid
from shapely.geometry import mapping, shape
from shapely.ops import transform, unary_union

from bandung_population import SNAPSHOT_PATH, TO_METERS

POPULATION_URL = (
    "https://opendata.bandung.go.id/api/bigdata/dinas_kependudukan_dan_pencatatan_sipil/"
    "jumlah_penduduk_kota_bandung_berdasarkan_kecamatan_3"
)
BOUNDARY_URL = "https://geodata.bandung.go.id/geoserver/ows"


def get_json(client, url, params):
    response = client.get(url, params=params)
    response.raise_for_status()
    return response.json()


def build_snapshot(rows, kelurahan):
    year, semester = max((row["tahun"], row["semester"]) for row in rows)
    latest = [row for row in rows if (row["tahun"], row["semester"]) == (year, semester)]
    population = {row["kemendagri_kode_kecamatan"]: row for row in latest}

    geometries = defaultdict(list)
    for feature in kelurahan:
        properties = feature["properties"]
        if properties["kdpkab"] != "32.73":
            raise ValueError("Expected only Kota Bandung boundaries")
        geometry = make_valid(shape(feature["geometry"]))
        geometries[properties["kdcpum"]].append(transform(TO_METERS.transform, geometry))

    if len(latest) != 30 or len(population) != 30 or len(kelurahan) != 151 or population.keys() != geometries.keys():
        raise ValueError("Expected 30 matched Kota Bandung districts and 151 kelurahan")

    districts = []
    for code, row in sorted(population.items()):
        district = unary_union(geometries[code])
        total = row["jumlah_penduduk"]
        if district.area <= 0 or row["satuan"] != "ORANG" or total <= 0:
            raise ValueError(f"Invalid population or district area for {code}")
        districts.append({
            "code": code,
            "name": row["kemendagri_nama_kecamatan"],
            "population": total,
            "geometry": mapping(district),
        })

    return {
        "period": f"Semester {semester} {year}",
        "crs": "EPSG:32748",
        "population_url": POPULATION_URL,
        "boundary_url": BOUNDARY_URL,
        "boundary_layer": "geonode:administrasi_ar_5k",
        "districts": districts,
    }


if __name__ == "__main__":
    with httpx.Client(timeout=45) as client:
        population = get_json(client, POPULATION_URL, {"per_page": 1000})
        if population["pagination"]["has_next"]:
            raise ValueError("Population response is truncated")
        boundaries = get_json(client, BOUNDARY_URL, {
            "service": "WFS",
            "version": "2.0.0",
            "request": "GetFeature",
            "typeNames": "geonode:administrasi_ar_5k",
            "outputFormat": "application/json",
            "srsName": "EPSG:4326",
        })
    snapshot = build_snapshot(population["data"], boundaries["features"])
    temporary = SNAPSHOT_PATH.with_suffix(".tmp")
    with gzip.open(temporary, "wt", encoding="utf-8") as stream:
        json.dump(snapshot, stream, ensure_ascii=False, separators=(",", ":"))
    temporary.replace(SNAPSHOT_PATH)
    print(snapshot["period"], len(snapshot["districts"]), "matched districts")
