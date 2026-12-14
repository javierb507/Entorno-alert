# uv run --with remotezip --with pyshp scripts/services.py
import json, io, re, shapefile
from pathlib import Path
from remotezip import RemoteZip

from concurrent.futures import ThreadPoolExecutor

cache = Path(".services-cache")
cache.mkdir(exist_ok=True)


def extract(url):
    path = cache / (url.split("/")[-2] + ".json")
    if path.exists():
        return json.loads(path.read_text())
    rows = {}
    print(url, flush=True)
    with RemoteZip(url.replace(".osm.pbf", "-free.shp.zip"), timeout=60) as z:
        for name in ["gis_osm_pois_free_1", "gis_osm_pois_a_free_1"]:
            data = {
                ext: io.BytesIO(z.read(name + "." + ext))
                for ext in ["shp", "dbf", "shx"]
            }
            sf = shapefile.Reader(**data, encodingErrors="replace")
            for item in sf.iterRecords():
                kind = item.fclass
                title = item.name or ""
                if re.search("protecci[oó]n? civil", title, re.I) and kind not in [
                    "bus_stop",
                    "restaurant",
                    "cafe",
                ]:
                    kind = "civil"
                if kind not in ["hospital", "police", "fire_station", "civil"]:
                    continue
                shape = sf.shape(item.oid)
                if shape.shapeType == 1:
                    lng, lat = shape.points[0]
                    osm = "node/"
                else:
                    west, south, east, north = shape.bbox
                    lng, lat = (west + east) / 2, (south + north) / 2
                    osm = "way/"
                rows[osm + str(item.osm_id)] = [
                    kind,
                    title,
                    round(lat, 6),
                    round(lng, 6),
                ]
    print(len(rows), flush=True)
    path.write_text(json.dumps(rows, ensure_ascii=False))
    return rows


with ThreadPoolExecutor(max_workers=3) as pool:
    rows = {}
    for result in pool.map(
        extract, Path("scripts/regions.txt").read_text().splitlines()
    ):
        rows.update(result)

# Complemento de equipos de emergencias en la Comunidad de Madrid.
rows.update(json.loads(Path("data/civil-madrid.json").read_text()))
filtered = {}
for key, (kind, title, lat, lng) in sorted(
    rows.items(), key=lambda entry: -len(entry[1][1])
):
    if re.search(
        "^(Jardín|Escuela Nacional|Instituto Superior de FP|Torre de observación|Antigu[oa] |Antic |Antiga |Hospital Veterinari|Hospital de Animales)",
        title,
        re.I,
    ):
        continue
    if not title or kind == "civil":
        if any(
            other == kind and (lat - y) ** 2 + ((lng - x) * 0.77) ** 2 < 0.00055**2
            for other, _, y, x in filtered.values()
        ):
            continue
    filtered[key] = (kind, title, lat, lng)
Path("data/services.json").write_text(
    json.dumps(filtered, ensure_ascii=False, separators=(",", ":"))
)
print(len(filtered))
