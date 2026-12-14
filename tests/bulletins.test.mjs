import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBulletins } from "../server/bulletins.mjs";
const now = Date.parse("2026-12-14T08:30:00Z");
const post = (title, id, date = "2026-12-12T10:00:00") => ({
  title: { rendered: title },
  date_gmt: date,
  link: "https://www.ayto-alcaladehenares.es/" + id,
});
const police = (
  title,
  date = "14/12/26",
  url = "./comunicacion_prensa_detalle.php?ID=42",
) =>
  `<li class="list-group-item"><p><a href="${url}">${title}</a></p><p>${date}</p></li>`;
test("Avisos locales de movilidad sin falsos positivos turísticos o actos públicos", () => {
  const rows = parseBulletins(
    "alcala",
    JSON.stringify([
      post("Corte de tráfico por obras", 1),
      post("Nuevo atractivo turístico", 2),
      post("Homenaje contra la violencia", 3),
      post("Aviso de cortes", 4, "2026-10-10T00:00:00"),
    ]),
    now,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "disruption");
  assert.equal(rows[0].place, "Alcalá de Henares, Madrid");
  assert.ok(Number.isFinite(rows[0].lng));
});
test("Policía Nacional conserva la fecha de publicación, deduplica y filtra enlaces ajenos y eventos institucionales", () => {
  const entry = police("Investigación de un robo en Madrid");
  const contenido =
    entry +
    entry +
    police(
      "Premio de novela",
      "12/12/26",
      "./comunicacion_prensa_detalle.php?ID=13",
    ) +
    police(
      "Aviso por hurtos",
      "14/12/26",
      "https://invalid.example/comunicacion_prensa_detalle.php",
    ) +
    police(
      "Detenidos por un robo",
      "15/12/26",
      "./comunicacion_prensa_detalle.php?ID=43",
    );
  const rows = parseBulletins("nacional", JSON.stringify({ contenido }), now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "theft");
  assert.equal(rows[0].bulletin, true);
  assert.equal(rows[0].lat, undefined);
  assert.equal(new Date(rows[0].time).toISOString().slice(0, 10), "2026-12-14");
  assert.equal(
    rows[0].url,
    "https://www.policia.es/_es/comunicacion_prensa_detalle.php?ID=42",
  );
});
test("Guardia Civil sitúa referencias municipales únicas y evita mezclar municipios", () => {
  const render = (title, province = "Madrid") =>
    `<li class="elementoListado" data-tipo="Noticia"><div class="fecha_elemento">12 diciembre 2026</div><div data-padre="Provincias">${province}</div><h3 class="titulo_elemento"><a href="/es/ejemplo/" title="${title}">Ir al detalle</a></h3></li>`;
  const [a] = parseBulletins(
    "guardia",
    render(
      "Detenidos por atracar un comercio en Camarma de Esteruelas (Madrid)",
    ),
    now,
  );
  assert.equal(a.kind, "theft");
  assert.equal(a.place, "Camarma de Esteruelas, Madrid");
  assert.ok(Number.isFinite(a.lat));
  for (const row of [
    render("Robos en Getafe y en Móstoles"),
    render("Robos en Getafe", "Toledo"),
    render("Robos en varias provincias"),
  ]) {
    assert.equal(parseBulletins("guardia", row, now)[0].lat, undefined);
  }
});
test("Ertzaintza exige un municipio compatible con su ámbito", () => {
  const render = (name) =>
    `<a class="titular-noticia" href="/nota"><div><p>Detenidos por hurto en ${name}</p> 12-12-2026</div></a>`;
  assert.match(
    parseBulletins("ertzaintza", render("Irun"), now)[0].place,
    /Irun/,
  );
  assert.equal(
    parseBulletins("ertzaintza", render("Alcalá de Henares"), now)[0].lat,
    undefined,
  );
});
test("Las notas territoriales y de fin de alerta se mantienen fuera del mapa", () => {
  const rss =
    "<rss><channel><item><title>Finaliza la prealerta por lluvia</title><link>https://www.112canarias.com/112/aviso/</link><pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>";
  const pc =
    '<div class="list-cont-noti"><div class="list-fecha-noti">10 diciembre 2026</div><div class="list-titulo-noti"><a href="/aviso">Alerta por inundaciones</a></div></div>';
  for (const [key, input] of [
    ["canarias112", rss],
    ["proteccion", pc],
  ]) {
    const [row] = parseBulletins(key, input, now);
    assert.equal(row.kind, "publicNotice");
    assert.equal(row.lat, undefined);
    assert.ok(row.bulletin);
  }
});
test("Un cambio de formato no aparece como ausencia de incidentes", () => {
  assert.throws(() => parseBulletins("guardia", "<html>Error</html>", now));
});
