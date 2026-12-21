import asyncio
from datetime import datetime
import gzip
import json
from pathlib import Path

import httpx

from bandung_data import SNAPSHOT_PATH, load_snapshot
from config import POI_CATEGORIES
from overpass import get_overpass_client

ENDPOINT = "https://overpass.openstreetmap.fr/api/interpreter"
# Includes the city and its immediate surroundings, with margin for 1 km analyses.
LATITUDES = (-7.00, -6.95, -6.90, -6.85, -6.82)
LONGITUDES = (107.50, 107.56, 107.62, 107.68, 107.74, 107.78)


async def download():
    parser = get_overpass_client()
    categories = {key: query for group in POI_CATEGORIES.values() for key, query in group.items()}
    filters = [query for query in categories.values()]
    pois = {}
    timestamps = []
    try:
        async with httpx.AsyncClient(timeout=65) as client:
            for south, north in zip(LATITUDES, LATITUDES[1:]):
                for west, east in zip(LONGITUDES, LONGITUDES[1:]):
                    bounds = f"({south},{west},{north},{east})"
                    query = "[out:json][timeout:45];(" + "".join(f"nwr{f}{bounds};" for f in filters) + ");out center;"
                    for attempt in range(3):
                        try:
                            response = await client.get(ENDPOINT, params={"data": query})
                            response.raise_for_status()
                            data = response.json()
                            if data.get("remark"):
                                raise RuntimeError(data["remark"])
                            fetched = parser.parse_elements(data["elements"], categories)
                            timestamps.append(datetime.fromisoformat(data["osm3s"]["timestamp_osm_base"]))
                            break
                        except (httpx.HTTPError, ValueError, KeyError, RuntimeError):
                            if attempt == 2:
                                raise
                            await asyncio.sleep(4 * (attempt + 1))
                    for poi in fetched:
                        if poi["category"] in categories:
                            pois[poi["id"]] = poi
                    print(f"{bounds}: {len(fetched)} records, {len(pois)} unique", flush=True)
                    await asyncio.sleep(1)
    finally:
        await parser.close()

    snapshot = {
        "bounds": [LATITUDES[0], LONGITUDES[0], LATITUDES[-1], LONGITUDES[-1]],
        "osm_updated_at": min(timestamps).isoformat(),
        "pois": list(pois.values()),
    }
    SNAPSHOT_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporary = SNAPSHOT_PATH.with_suffix(".tmp")
    with gzip.open(temporary, "wt", encoding="utf-8") as stream:
        json.dump(snapshot, stream, ensure_ascii=False, separators=(",", ":"))
    temporary.replace(SNAPSHOT_PATH)
    load_snapshot.cache_clear()
    from download_bandung_roads import download as download_roads
    await download_roads()


if __name__ == "__main__":
    asyncio.run(download())
