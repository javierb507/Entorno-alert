import { test } from "node:test";
import assert from "node:assert/strict";
import { traffic, heat, weather, seismic, data } from "../server/feeds.mjs";
const now = Date.parse("2026-03-10T12:00:00Z");
const iso = (offset) => new Date(now + offset * 3600000).toISOString();
const row = (id, status = "active") => `<sit:situationRecord id="${id}">
 <sit:validity><com:validityStatus>${status}</com:validityStatus>
 <com:validityTimeSpecification><com:overallStartTime>${iso(-1)}</com:overallStartTime></com:validityTimeSpecification></sit:validity>
 <sit:cause><sit:causeType>accident</sit:causeType></sit:cause>
 <sit:locationReference><loc:tpegPointLocation><loc:point><loc:pointCoordinates><loc:latitude>40.48</loc:latitude><loc:longitude>-3.36</loc:longitude></loc:pointCoordinates></loc:point></loc:tpegPointLocation></sit:locationReference>
</sit:situationRecord>`;
function xml(time) {
  return `<d2:payload><com:publicationTime>${time}</com:publicationTime><sit:situation id="1">
 <sit:headerInformation><com:informationStatus>real</com:informationStatus></sit:headerInformation>
 ${row(1)}${row(2)}${row(3, "suspended")}</sit:situation></d2:payload>`;
}
test("DGT mantiene los tramos activos separados y excluye los suspendidos", () => {
  const list = traffic(xml(iso(0)), now);
  assert.equal(list.length, 2);
  assert.notEqual(list[0].id, list[1].id);
  assert.match(list[0].place, /Alcalá de Henares/);
});
test("Una publicación antigua de DGT no se presenta como actual", () =>
  assert.throws(() => traffic(xml(iso(-2)), now)));
test("FIRMS filtra posición, antigüedad y confianza sin afirmar que haya un incendio", () => {
  const header =
    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence";
  const csv = [
    header,
    "40.4,-3.7,1,1,1,2026-03-10,0845,N20,nominal",
    "40.4,-3.7,1,1,1,2026-03-09,1045,N20,nominal",
    "40.4,-3.7,1,1,1,2026-03-10,0845,N20,low",
    "38.72,-9.13,1,1,1,2026-03-10,0845,N20,high",
  ].join("\n");
  const list = heat(csv, now);
  assert.equal(list.length, 1);
  assert.match(list[0].description, /No confirma/);
  assert.equal(list[0].time, Date.parse("2026-03-10T08:45Z"));
});
test("AEMET conserva la zona y descarta avisos caducados, repetidos o lejanos", () => {
  const alarm = (offset) => ({
    onset_local: iso(offset),
    expires_local: iso(offset + 2),
    severity: "Amarillo",
    descripcion: "Visibilidad: 100 m.",
  });
  const geometry = {
    type: "Polygon",
    coordinates: [
      [
        [-4, 40],
        [-3, 40],
        [-3, 41],
        [-4, 41],
        [-4, 40],
      ],
    ],
  };
  const record = {
    geometry,
    properties: {
      COD_Z: "123",
      Nombre_zona: "Zona de prueba",
      Avis_NINI: [-5, -1, 20, 27].map(alarm),
    },
  };
  const list = weather([record, record], now);
  assert.equal(list.length, 2);
  assert.equal(list[0].geometry, geometry);
  assert.equal(list[0].lat, 40.5);
});
test("IGN interpreta la hora UTC y excluye seísmos antiguos", () => {
  const make = (date) =>
    "<tr>" +
    [
      "es2026sample",
      date,
      "11:00:00",
      "12:00:00",
      "40.4",
      "-3.7",
      "5",
      "2.1",
      "mbLg",
      "",
      "Madrid",
    ]
      .map((x) => "<td>" + x + "</td>")
      .join("") +
    "</tr>";
  const list = seismic(make("10/03/2026") + make("09/03/2026"), now);
  assert.equal(list.length, 1);
  assert.equal(list[0].time, now - 3600000);
});
test("El directorio incluye los cuatro tipos y centros de Alcalá", () => {
  const rows = Object.values(data("services"));
  assert.deepEqual(
    new Set(rows.map((r) => r[0])),
    new Set(["civil", "hospital", "fire_station", "police"]),
  );
  assert.ok(
    rows.some((r) =>
      r[1].includes("Hospital Universitario Príncipe de Asturias"),
    ),
  );
  assert.ok(
    rows.every(
      ([, , lat, lng]) => lat > 27 && lat < 44 && lng > -19 && lng < 5,
    ),
  );
});
