import { fetchFeed, readText } from "./http.mjs";
import { XMLParser } from "fast-xml-parser";
import { readFileSync } from "node:fs";
import { createGunzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import tar from "tar-stream";
import inside from "@turf/boolean-point-in-polygon";
import pointOnFeature from "@turf/point-on-feature";

export const data = (file) =>
  JSON.parse(
    readFileSync(new URL("../data/" + file + ".json", import.meta.url)),
  );
const country = data("spain");
const towns = data("towns");
export function nearby(lat, lng) {
  let best = Infinity,
    name = "";
  const scale = Math.cos((lat * Math.PI) / 180);
  for (const [town, province, y, x] of towns) {
    const d = (lat - y) ** 2 + ((lng - x) * scale) ** 2;
    if (d < best) {
      best = d;
      name = town === province ? town : town + ", " + province;
    }
  }
  return name;
}
const hour = 3600000;
const xml = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
  processEntities: false,
});
const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const roads = {
  roadClosed: "Carretera cortada",
  carriagewayClosures: "Calzada cortada",
  laneClosures: "Carril cortado",
  intermittentShortTermClosures: "Cortes intermitentes",
  singleAlternateLineTraffic: "Paso alternativo",
  lanesDeviated: "Desvío de carriles",
  narrowLanes: "Estrechamiento de carriles",
};
const causes = {
  accident: "Accidente",
  vehicleObstruction: "Vehículo en la vía",
  roadMaintenance: "Obras",
  abnormalTraffic: "Retenciones",
  infrastructureDamageObstruction: "Daños en la calzada",
  obstruction: "Obstáculo",
  environmentalObstruction: "Obstáculo natural",
  poorEnvironment: "Meteorología adversa",
};
const hazards = {
  vehicleOnFire: "Vehículo en llamas",
  flooding: "Inundación",
  rockfalls: "Desprendimientos",
  fog: "Niebla",
  frost: "Heladas",
  snowfall: "Nevadas",
  visibilityReduced: "Visibilidad reducida",
  objectOnTheRoad: "Objeto en la vía",
  vehicleStuck: "Vehículo inmovilizado",
};
export function traffic(input, now = Date.now()) {
  const { payload } = xml.parse(input);
  const updated = Date.parse(payload?.publicationTime);
  if (!Number.isFinite(updated) || now - updated > hour)
    throw Error("Publicación DGT sin actualizar");
  const events = [];
  for (const situation of asList(payload.situation)) {
    if (situation.headerInformation?.informationStatus !== "real") continue;
    for (const record of asList(situation.situationRecord)) {
      const valid = record.validity;
      if (valid?.validityStatus !== "active") continue;
      const spec = valid.validityTimeSpecification;
      const time = Date.parse(spec?.overallStartTime);
      const end = Date.parse(spec?.overallEndTime) || updated + hour;
      if (time > now || end < now || !Number.isFinite(time)) continue;
      const ref = record.locationReference;
      const point =
        ref?.tpegLinearLocation?.from ||
        ref?.tpegPointLocation?.point ||
        ref?.pointByCoordinates ||
        ref?.tpegPointLocation;
      const lat = Number(point?.pointCoordinates?.latitude),
        lng = Number(point?.pointCoordinates?.longitude);
      if (!Number.isFinite(lat + lng)) continue;
      const loc =
        point._tpegNonJunctionPointExtension?.extendedTpegNonJunctionPoint;
      const road =
        ref.supplementaryPositionalDescription?.roadInformation?.roadName;
      const cause = record.cause?.causeType;
      const detail = Object.values(record.cause?.detailedCauseType || {})[0];
      const action = record.roadOrCarriagewayOrLaneManagementType;
      const closed = ["roadClosed", "carriagewayClosures"].includes(action);
      const kind =
        detail === "vehicleOnFire"
          ? "fire"
          : detail === "flooding" || cause === "poorEnvironment"
            ? "weather"
            : "traffic";
      const reason = hazards[detail] || causes[cause];
      const title =
        (detail === "vehicleOnFire"
          ? "Incidencia por incendio de vehículo"
          : closed
            ? roads[action]
            : reason || roads[action] || "Incidencia") +
        (road ? " en " + road : "");
      const extra = [
        closed ? reason : roads[action],
        loc?.kilometerPoint && "Punto kilométrico " + loc.kilometerPoint,
      ]
        .filter(Boolean)
        .join(" · ");
      const place =
        [...new Set([loc?.municipality, loc?.province].filter(Boolean))].join(
          ", ",
        ) || nearby(lat, lng);
      events.push({
        id: "dgt-" + situation["@_id"] + "-" + record["@_id"],
        kind,
        lat,
        lng,
        title,
        place,
        time,
        end,
        source: "DGT",
        url: "https://infocar.dgt.es/etraffic/",
        description:
          extra || "Incidencia de circulación registrada por la DGT.",
        icon:
          cause === "roadMaintenance"
            ? "works"
            : cause === "accident"
              ? "accident"
              : undefined,
        priority:
          closed || cause === "accident" || kind === "fire"
            ? 3
            : cause === "roadMaintenance"
              ? 0
              : 1,
      });
    }
  }
  return events;
}

export function weather(features, now = Date.now()) {
  const events = new Map();
  for (const { properties: p, geometry } of features) {
    for (const key of Object.keys(p).filter((k) => k.startsWith("Avis_"))) {
      for (const a of asList(p[key])) {
        const time = Date.parse(a.onset_local),
          end = Date.parse(a.expires_local);
        if (
          !Number.isFinite(time + end) ||
          time > now + 24 * hour ||
          end <= now
        )
          continue;
        const id = "aemet-" + p.COD_Z + "-" + key + "-" + time;
        if (events.has(id)) continue;
        const [lng, lat] = pointOnFeature({
          type: "Feature",
          properties: {},
          geometry,
        }).geometry.coordinates;
        const name =
          key === "Avis_NINI"
            ? "Niebla"
            : a.descripcion.split(":")[0].replace(/\.$/, "");
        const title = "Aviso " + a.severity.toLowerCase() + " · " + name;
        events.set(id, {
          id,
          kind: "weather",
          lat,
          lng,
          geometry,
          title,
          place: p.Nombre_zona,
          time,
          end,
          source: "AEMET",
          url: "https://www.aemet.es/es/eltiempo/prediccion/avisos",
          description: [a.descripcion, a.prob && "Probabilidad del " + a.prob]
            .filter(Boolean)
            .join(" "),
          priority: { Rojo: 6, Naranja: 5, Amarillo: 3 }[a.severity] || 2,
        });
      }
    }
  }
  return [...events.values()];
}

export async function aemet() {
  const page = await download(
    "https://www.aemet.es/es/eltiempo/prediccion/avisos",
  );
  const path = (await readText(page)).match(
    /\/es\/geojson\/download\/avisos\/geojson_\d+\.tar\.gz/,
  )?.[0];
  if (!path) throw Error("Archivo AEMET no disponible");
  const response = await download("https://www.aemet.es" + path);
  const archive = tar.extract(),
    features = [];
  let files = 0,
    bytes = 0;
  archive.on("entry", (header, stream, next) => {
    const collect = /^r_D\+\d_.*\.geojson$/.test(header.name);
    const chunks = [];
    stream.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > 250_000_000)
        archive.destroy(new Error("Archivo demasiado grande"));
      if (collect) chunks.push(chunk);
    });
    stream.on("end", () => {
      try {
        if (collect) {
          const json = JSON.parse(Buffer.concat(chunks).toString());
          features.push(...json.features);
          files++;
        }
        next();
      } catch (err) {
        archive.destroy(err);
      }
    });
  });
  await pipeline(response.body, createGunzip(), archive);
  if (!files) throw Error("Sin resúmenes meteorológicos");
  return weather(features);
}
export function heat(input, now = Date.now()) {
  if (!input.startsWith("latitude,longitude,")) throw Error("Formato FIRMS");
  const events = [];
  for (const row of input.trim().split("\n").slice(1)) {
    const [y, x, , , , date, hhmm, sat, confidence] = row.split(",");
    const lat = Number(y),
      lng = Number(x);
    if (lat < 27 || lat > 44 || lng < -19 || lng > 5 || (lat < 35 && lng > -13))
      continue;
    const time = Date.parse(
      date + "T" + hhmm?.slice(0, 2) + ":" + hhmm?.slice(2) + "Z",
    );
    if (
      !Number.isFinite(time + lat + lng) ||
      time > now ||
      time <= now - 24 * hour ||
      confidence === "low" ||
      !inside([lng, lat], country)
    )
      continue;
    events.push({
      id: ["firms", lat, lng, time, sat].join("-"),
      kind: "fire",
      lat,
      lng,
      title: "Foco de calor detectado",
      place: nearby(lat, lng),
      time,
      end: time + 24 * hour,
      source: "NASA FIRMS",
      url:
        "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@" +
        lng +
        "," +
        lat +
        ",11z",
      description:
        "Anomalía térmica detectada por VIIRS (" +
        sat +
        "). Puede tener origen industrial o agrícola. No confirma un incendio. Municipio más próximo como referencia.",
      priority: 2,
    });
  }
  return events;
}
export function seismic(html, now = Date.now()) {
  const events = [];
  let parsed = 0;
  for (const row of html.split(/<tr\b/i)) {
    const [id, date, utc, , y, x, depth, mag, , , name] = [
      ...row.matchAll(/<td[^>]*>\s*([^<>]*?)\s*<\/td>/gi),
    ].map((m) => m[1]);
    if (!/^es\d{4}\w+$/.test(id)) continue;
    parsed++;
    const lat = Number(y),
      lng = Number(x);
    const time = Date.parse(
      date.split("/").reverse().join("-") + "T" + utc + "Z",
    );
    if (
      !Number.isFinite(lat + lng + time) ||
      time > now ||
      time < now - 24 * hour ||
      !inside([lng, lat], country)
    )
      continue;
    events.push({
      id,
      lat,
      lng,
      kind: "quake",
      title: "Seísmo de magnitud " + mag.replace(".", ","),
      place: nearby(lat, lng),
      time,
      end: time + 24 * hour,
      source: "IGN",
      url:
        "https://www.ign.es/web/ign/portal/sis-catalogo-terremotos/-/catalogo-terremotos/detailTerremoto?evid=" +
        id,
      description: [
        name,
        depth && "Profundidad de " + depth + " km",
        "Información provisional del IGN",
      ]
        .filter(Boolean)
        .join(" · "),
      priority: Number(mag) >= 4 ? 5 : 1,
    });
  }
  if (!parsed) throw Error("Formato IGN");
  return events;
}
async function download(url) {
  const r = await fetchFeed(url, { signal: AbortSignal.timeout(20000) });
  return r;
}
const parseUrl = (url, parse) => async () =>
  parse(await readText(await download(url), 64 * 1024 * 1024));
export const feeds = {
  dgt: parseUrl(
    "https://nap.dgt.es/datex2/v3/dgt/SituationPublication/datex2_v37.xml",
    traffic,
  ),
  aemet,
  ign: parseUrl(
    "https://www.ign.es/web/ultimos-terremotos/-/ultimos-terremotos/index.html",
    seismic,
  ),
  ...Object.fromEntries(
    [1, 2].flatMap((n) => {
      const base =
        "https://firms.modaps.eosdis.nasa.gov/data/active_fire/viirs-noaa2" +
        (n - 1) +
        "/csv/J" +
        n +
        "_VIIRS_C2_";
      return [
        ["viirs" + n, parseUrl(base + "Europe_24h.csv", heat)],
        [
          "canarias" + n,
          parseUrl(base + "Northern_and_Central_Africa_24h.csv", (csv) =>
            heat(csv).filter((e) => e.lat < 30),
          ),
        ],
      ];
    }),
  ),
};
