import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBulletins } from "../server/bulletins.mjs";
import { parseRenfe, parseCrtm } from "../server/transport.mjs";
import { parseOmie, omieURL } from "../server/energy.mjs";
const now = Date.parse("2026-12-14T08:30:00Z");
const sec = now / 1000;
const gtfs = (entries) =>
  JSON.stringify({ header: { timestamp: String(sec) }, entity: entries });
const service = (id, targets, periods = []) => ({
  id,
  alert: {
    informedEntity: targets,
    activePeriod: periods,
    descriptionText: {
      translation: [
        { language: "en", text: "Lift" },
        { language: "es", text: "Ascensor fuera de servicio" },
      ],
    },
  },
});
test("Renfe sitúa una estación única y respeta los intervalos activos", () => {
  const stops = [{ stopId: "60100" }];
  const events = parseRenfe(
    gtfs([
      service("a", stops, [
        { end: sec - 1 },
        { start: sec - 120, end: sec + 20 },
      ]),
      service("b", [{ routeId: "10T0001C1" }]),
      service("c", [...stops, { stopId: "04040" }]),
      service("d", stops, [{ end: sec }]),
      service("e", stops, [{ start: sec + 1 }]),
      { id: "f", isDeleted: true },
    ]),
    now,
  );
  assert.equal(events.length, 3);
  assert.equal(events[0].kind, "access");
  assert.match(events[0].place, /Villaverde Bajo/);
  assert.ok(Number.isFinite(events[0].lat));
  assert.equal(events[0].end, now + 20000);
  assert.match(events[1].place, /C1/);
  assert.equal(events[1].lat, undefined);
  assert.equal(events[2].lat, undefined);
});
test("Un feed antiguo o incompleto no equivale a un servicio sin incidencias", () => {
  assert.deepEqual(parseRenfe(gtfs([]), now), []);
  assert.throws(() => parseRenfe(gtfs([]), now + 600000));
  assert.throws(() => parseRenfe("{}", now));
  assert.throws(() => parseCrtm("metro", "<html/>", now));
});
test("CRTM conserva los avisos incluso con nivel verde y caduca por hora de Madrid", () => {
  const page =
    '<b>Estado del sistema de transporte</b> 14/12/26 09:29 h <a><img class="imgContInfo" src="/Estado_EMT_Verde.png"></a><div class="contAvisosInfo"><h3>Desvío de autobús</h3></div>';
  const [event] = parseCrtm("emt", page, now);
  assert.equal(event.level, "Verde");
  assert.equal(event.updated, now - 60000);
  assert.equal(event.kind, "bus");
  assert.match(event.description, /Desvío/);
  assert.throws(() => parseCrtm("emt", page, now + 600000));
  assert.throws(() => parseCrtm("metro", page, now));
});
function message(
  id,
  {
    status = "Active",
    fuel = "Hydro Water Reservoir",
    zone = "10YES-REE------0",
    start = now - 1,
    end = now + 120000,
  } = {},
) {
  const fields = {
    messageId: id,
    eventStatus: status,
    biddingZone: zone,
    eventType: "Production unavailability",
    fuelType: fuel,
    unavailabilityType: "Planned",
    publicationDateTime: new Date(now - 300000).toISOString(),
    eventStart: new Date(start).toISOString(),
    eventStop: new Date(end).toISOString(),
  };
  const xml = Object.entries(fields)
    .map(([k, v]) => "<umm:" + k + ">" + v + "</umm:" + k + ">")
    .join("");
  return (
    '<entry><link href="' +
    omieURL +
    '/1"/><summary>&lt;![CDATA[' +
    xml.replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
    "]]&gt;</summary></entry>"
  );
}
test("OMIE descarta revisiones anuladas, eventos ajenos a España y periodos no vigentes", () => {
  const entries = [
    message("A_002", { status: "Dismissed" }),
    message("A_001"),
    message("B_001", { zone: "10YPT-REN------W" }),
    message("C_001", { end: now }),
    message("D_001", { start: now + 86400001, end: now + 90000000 }),
    message("E_001"),
    message("F_001", { fuel: "Nuclear" }),
  ];
  const events = parseOmie(
    "<feed><id>" + omieURL + "</id>" + entries.join("") + "</feed>",
    now,
  );
  assert.deepEqual(
    events.map((i) => i.kind),
    ["hydro", "nuclear"],
  );
  assert.match(events[0].title, /programada/);
  assert.equal(events[0].lat, undefined);
  assert.throws(() => parseOmie("<html/>", now));
});
test("CSN usa el día publicado y solo asigna el municipio de referencia", () => {
  const [entry] = parseBulletins(
    "csn",
    '<div class="sucesos-cont"><a href="/documents/prueba.pdf" class="sucesos-link">31.11.2026 - Información sobre la central nuclear Cofrentes (Valencia)</a><time>lunes 30 noviembre 2026</time></div>',
    now,
  );
  assert.equal(entry.kind, "nuclear");
  assert.match(entry.place, /Cofrentes/);
  assert.equal(new Date(entry.time).getUTCDate(), 30);
  assert.ok(Number.isFinite(entry.lat));
});
test("Red Eléctrica excluye noticias rutinarias y conserva avisos de suministro", () => {
  const article = (title) =>
    '<article about="/es/prensa"><div class="field--name-field-pub-date">12/12/2026</div><div class="field--name-field-listing-title">' +
    title +
    "</div></article>";
  assert.deepEqual(
    parseBulletins("ree", article("La demanda mensual baja"), now),
    [],
  );
  assert.equal(
    parseBulletins(
      "ree",
      article("Interrupción temporal del suministro"),
      now,
    )[0].kind,
    "power",
  );
});
test("AESAN e INCIBE se clasifican como seguridad sin inventar un punto geográfico", () => {
  const aesan =
    '<a href="/alertas/ejemplo" class="seeMoreCardSlide" title="Aviso alimentario"><span class="seeMoreCard-heading__value">12 Diciembre 2026</span></a>';
  const incibe =
    "<rss><channel><item><title>Campaña de mensajes falsos</title><link>https://www.incibe.es/ciudadania/avisos/prueba</link><pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>";
  for (const [key, input] of [
    ["aesan", aesan],
    ["incibe", incibe],
  ]) {
    const [item] = parseBulletins(key, input, now);
    assert.equal(item.kind, "security");
    assert.equal(item.lat, undefined);
  }
});
