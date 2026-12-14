import { fetchFeed, readText } from "./http.mjs";
import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent } from "domutils";
import { data, nearby } from "./feeds.mjs";

const { stops, routes } = data("renfe");
const renfeUrl = "https://gtfsrt.renfe.com/alerts.json";
const crtm = {
  metro: ["Metro", "metro", "Metro"],
  ligero: ["metro-ligero", "metro", "Metro Ligero"],
  emt: ["EMT", "bus", "Autobuses EMT"],
  interurbanos: ["Interurbano", "bus", "Autobuses interurbanos"],
  cercanias: ["Cercanias", "rail", "Cercanías"],
};
const urlFor = (key) =>
  "https://www.crtm.es/comunicacion/actualidad-del-servicio/avisos/avisos-" +
  (key === "ligero" ? "metro-ligero" : key) +
  "/";
const clean = (s) => s.replace(/\s+/g, " ").trim();
const ttl = 600000;
function validateTime(time, now) {
  if (!Number.isFinite(time) || time > now + 120000 || time + ttl <= now)
    throw Error("Fecha de transporte no válida o desactualizada");
}
export function parseRenfe(input, now = Date.now()) {
  const { header, entity } = JSON.parse(input);
  const updated = Number(header?.timestamp) * 1000;
  validateTime(updated, now);
  if (!Array.isArray(entity)) throw Error("Formato GTFS no reconocido");
  return entity.flatMap(({ id, alert, isDeleted }) => {
    if (isDeleted) return [];
    const translations = alert?.descriptionText?.translation;
    const message =
      translations?.find((t) => t.language === "es") || translations?.[0];
    if (!id || !message?.text) throw Error("Aviso GTFS incompleto");
    const periods = alert.activePeriod?.length ? alert.activePeriod : [{}];
    const current = periods.find(
      (p) =>
        (p.start == null || +p.start * 1000 <= now) &&
        (p.end == null || +p.end * 1000 > now),
    );
    if (!current) return [];
    const targets = alert.informedEntity || [];
    const ids = [...new Set(targets.map((e) => e.stopId).filter(Boolean))];
    const stop =
      ids.length === 1 && Object.hasOwn(stops, ids[0]) ? stops[ids[0]] : null;
    const lines = [
      ...new Set(
        targets
          .map((e) => e.routeId)
          .filter((id) => id && Object.hasOwn(routes, id))
          .map((id) => routes[id]),
      ),
    ];
    const description = clean(message.text);
    const kind = /ascensor|escalera mecánica|accesibilidad|elevador/i.test(
      description,
    )
      ? "access"
      : "rail";
    return [
      {
        id: "renfe-" + id,
        kind,
        source: "Renfe",
        url: renfeUrl,
        title:
          description.length > 110
            ? description.slice(0, 107).replace(/\s+\S*$/, "") + "…"
            : description,
        description,
        ...(stop ? { lat: stop[1], lng: stop[2] } : {}),
        place: stop
          ? stop[0] + " · " + nearby(stop[1], stop[2])
          : lines.slice(0, 2).join(" / ") || "Red de Cercanías",
        time: current.start ? +current.start * 1000 : updated,
        end: Math.min(
          updated + ttl,
          current.end == null ? Infinity : +current.end * 1000,
        ),
        updated,
      },
    ];
  });
}
const madridClock = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  year: "2-digit",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function parseCrtm(key, input, now = Date.now()) {
  const doc = parseDocument(input);
  const [logo, kind, mode] = crtm[key];
  const pattern = logo === "metro-ligero" ? "ML" : logo;
  const src = selectOne(
    'a img.imgContInfo[src*="Estado_' + pattern + '_"]',
    doc,
  )?.attribs.src;
  const level = src?.match(/_(Verde|Amarillo|Naranja|Rojo|Negro)\.png/i)?.[1];
  const box = selectOne(".contAvisosInfo", doc);
  const timeStr = clean(textContent(doc)).match(
    /Estado del sistema de transporte (\d\d\/\d\d\/\d\d \d\d:\d\d)/,
  )?.[1];
  if (!level || !box || !timeStr) throw Error("Formato CRTM no reconocido");
  // Match Madrid civil time across both summer and winter offsets.
  let updated = Math.floor((now + 120000) / 60000) * 60000;
  while (
    updated > now - ttl &&
    madridClock.format(updated).replace(",", "") !== timeStr
  )
    updated -= 60000;
  validateTime(updated, now);
  const headlines = selectAll("h3", box)
    .map((h) => clean(textContent(h)))
    .filter(Boolean);
  return [
    {
      id: "crtm-" + key,
      kind,
      source: "CRTM",
      url: urlFor(key),
      level,
      place: "Comunidad de Madrid",
      title: mode + " · Nivel " + level.toLowerCase(),
      description: headlines.length
        ? headlines.join(" · ")
        : "Sin avisos adicionales publicados en esta ficha.",
      time: updated,
      updated,
      end: updated + ttl,
    },
  ];
}
async function load(key) {
  const res = await fetchFeed(key === "renfe" ? renfeUrl : urlFor(key), {
    signal: AbortSignal.timeout(12000),
  });
  const text = await readText(res);
  return key === "renfe" ? parseRenfe(text) : parseCrtm(key, text);
}
export const transport = Object.fromEntries(
  ["renfe", ...Object.keys(crtm)].map((key) => [key, () => load(key)]),
);
