import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent } from "domutils";

export const omieURL = "https://umm.omie.es/feeds/electricity";
const options = { xmlMode: true };
const read = (root, tag) => {
  const el = selectOne(tag, root, options);
  return el ? textContent(el).trim() : "";
};
export function parseOmie(input, now = Date.now()) {
  const feed = parseDocument(input, options);
  const latest = new Map();
  if (read(feed, "id") !== omieURL) throw Error("Canal OMIE no reconocido");
  for (const entry of selectAll("entry", feed, options)) {
    // OMIE embeds a second XML document in the Atom summary.
    const xml = read(entry, "summary").replace(/^<!\[CDATA\[|\]\]>$/g, "");
    const doc = parseDocument(xml, options);
    const get = (tag) => read(doc, "umm\\:" + tag);
    const id = get("messageId");
    const match = id.match(/^([A-Z0-9_-]+)_(\d+)$/i);
    const href = selectOne("link", entry, options)?.attribs.href;
    if (!match || !href?.startsWith(omieURL + "/") || !get("eventStatus"))
      throw Error("Mensaje OMIE incompleto");
    const [, base, version] = match;
    if (latest.get(base)?.version >= Number(version)) continue;
    latest.set(base, { version: Number(version), get, doc, href, id });
  }
  const events = [];
  for (const { get, doc, href, id } of latest.values()) {
    if (
      get("eventStatus") !== "Active" ||
      get("biddingZone") !== "10YES-REE------0" ||
      get("eventType") !== "Production unavailability"
    )
      continue;
    const start = Date.parse(get("eventStart")),
      end = Date.parse(get("eventStop"));
    const time = Date.parse(get("publicationDateTime"));
    if (![start, end, time].every(Number.isFinite))
      throw Error("Fechas OMIE no válidas");
    if (end <= now || start > now + 86400000 || time > now + 120000) continue;
    const fuel = get("fuelType");
    const kind = fuel.startsWith("Hydro ")
      ? "hydro"
      : fuel === "Nuclear"
        ? "nuclear"
        : "power";
    const type =
      { Planned: "programada", Unplanned: "imprevista" }[
        get("unavailabilityType")
      ] || "notificada";
    const asset = read(doc, "umm\\:affectedAsset cm\\:name");
    const operator = read(doc, "umm\\:marketParticipant cm\\:name");
    events.push({
      id: "omie-" + id,
      kind,
      source: "OMIE",
      url: href,
      title: "Indisponibilidad " + type + (asset ? " · " + asset : ""),
      place: operator || "Sistema eléctrico español",
      time,
      start,
      end,
      description:
        "Aviso de generación eléctrica en España. Puede ser una reducción parcial de capacidad. Por sí solo no indica una emergencia ni un corte de suministro local.",
    });
  }
  return events;
}
