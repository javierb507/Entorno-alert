"""Extract stop positions and line names from Renfe's public Cercanías GTFS."""
import csv
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

URL = "https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip"
archive = zipfile.ZipFile(sys.argv[1] if len(sys.argv) > 1 else io.BytesIO(
    urllib.request.urlopen(URL, timeout=60).read()
))


def rows(filename):
    with archive.open(filename) as file:
        for row in csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig")):
            yield {k.strip(): v.strip() for k, v in row.items()}


stops = {r["stop_id"]: [r["stop_name"], float(r["stop_lat"]), float(r["stop_lon"])]
         for r in rows("stops.txt")}
routes = {r["route_id"]: r["route_short_name"] + " · " + " ".join(r["route_long_name"].split())
          for r in rows("routes.txt")}
if not stops or not routes:
    raise ValueError("GTFS sin paradas o líneas")
Path("data/renfe.json").write_text(json.dumps(dict(stops=stops, routes=routes),
                                              ensure_ascii=False) + "\n")
