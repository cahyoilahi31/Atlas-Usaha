import asyncio
from datetime import datetime
import gzip
import json

import httpx

from bandung_data import ROADS_PATH, load_snapshot
from config import POI_CATEGORIES
from download_bandung_data import ENDPOINT, LATITUDES, LONGITUDES
from overpass import get_overpass_client


async def download():
    snapshot = load_snapshot()
    if snapshot is None:
        raise RuntimeError("Download the Bandung POI snapshot first")
    parser = get_overpass_client()
    roads = {}
    timestamps = []
    categories = {key: value for key, value in POI_CATEGORIES["roads"].items() if key != "parking"}
    try:
        async with httpx.AsyncClient(timeout=65) as client:
            for south, north in zip(LATITUDES, LATITUDES[1:]):
                bounds = f"({south},{LONGITUDES[0]},{north},{LONGITUDES[-1]})"
                query = f'[out:json][timeout:45];way["highway"~"^(primary|secondary|tertiary)$"]{bounds};out center geom;'
                for attempt in range(3):
                    try:
                        response = await client.get(ENDPOINT, params={"data": query})
                        response.raise_for_status()
                        data = response.json()
                        if data.get("remark"):
                            raise RuntimeError(data["remark"])
                        parsed = parser.parse_elements(data["elements"], categories)
                        if len(parsed) != len(data["elements"]) or any(not road.get("geometry") for road in parsed):
                            raise ValueError("Road geometry response is incomplete")
                        timestamps.append(datetime.fromisoformat(data["osm3s"]["timestamp_osm_base"]))
                        roads.update({road["id"]: road for road in parsed})
                        print(bounds, len(parsed), "roads", flush=True)
                        break
                    except (httpx.HTTPError, KeyError, ValueError, RuntimeError):
                        if attempt == 2:
                            raise
                        await asyncio.sleep(4 * (attempt + 1))
                await asyncio.sleep(1)
    finally:
        await parser.close()

    if not roads:
        raise ValueError("No Bandung roads were returned")
    result = {"bounds": snapshot["bounds"], "osm_updated_at": min(timestamps).isoformat(), "pois": list(roads.values())}
    temporary = ROADS_PATH.with_suffix(".tmp")
    with gzip.open(temporary, "wt", encoding="utf-8") as stream:
        json.dump(result, stream, ensure_ascii=False, separators=(",", ":"))
    temporary.replace(ROADS_PATH)
    print("Saved", len(roads), "unique road geometries", result["osm_updated_at"], flush=True)


if __name__ == "__main__":
    asyncio.run(download())
