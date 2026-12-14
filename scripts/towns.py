# uv run --with shapely scripts/towns.py
import io, json, zipfile, urllib.request
from pathlib import Path
from shapely.geometry import shape, mapping, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree


def fetch(url):
    return urllib.request.urlopen(url).read()


provinces = json.loads(
    fetch(
        "https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/spain-provinces.geojson"
    )
)["features"]
areas = [shape(f["geometry"]).buffer(0) for f in provinces]
index = STRtree(areas)
border = unary_union(areas).simplify(0.0005)
Path("data/spain.json").write_text(json.dumps(mapping(border), separators=(",", ":")))
towns = {}
archive = zipfile.ZipFile(
    io.BytesIO(fetch("https://download.geonames.org/export/dump/ES.zip"))
)
for line in archive.read("ES.txt").decode().splitlines():
    f = line.split("\t")
    if f[7] not in ("PPLA3", "PPLA2", "PPLA", "PPLC", "ADM3", "PPL"):
        continue
    if f[7] == "PPL" and int(f[14]) < 500:
        continue
    key = f[12] or f[1]
    if key in towns and (
        f[7] == "ADM3" or int(f[14]) < towns[key][4] and towns[key][5] != "ADM3"
    ):
        continue
    lat, lng = float(f[4]), float(f[5])
    province = provinces[index.nearest(Point(lng, lat))]["properties"]["name"]
    towns[key] = (f[1], province, lat, lng, int(f[14]), f[7])
out = [row[:4] for row in sorted(towns.values(), key=lambda row: -row[4])]
Path("data/towns.json").write_text(
    json.dumps(out, ensure_ascii=False, separators=(",", ":"))
)
print(len(out), out[:10])
