import { parseOmie, omieURL } from "./energy.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseDocument } from "htmlparser2";
import { selectOne, selectAll } from "css-select";
import { textContent } from "domutils";
import { createHash } from "node:crypto";
import { data } from "./feeds.mjs";

const origin = {
  omie: omieURL,
  csn: "https://www.csn.es/",
  ree: "https://www.ree.es/es/sala-de-prensa/actualidad",
  aesan: "https://www.aesan.gob.es/alertas/alertas-alimentarias",
  incibe: "https://www.incibe.es/ciudadania/avisos/feed",
  nacional: "https://www.policia.es/_es/comunicacion_salaprensa.php",
  guardia: "https://web.guardiacivil.es/es/destacados/noticias/index.html",
  ertzaintza:
    "https://www.ertzaintza.euskadi.eus/lfr/web/ertzaintza/ultimas-noticias",
  proteccion: "https://www.proteccioncivil.es/sala-de-prensa/notas-prensa",
  canarias112: "https://www.112canarias.com/112/feed/",
  alcala:
    "https://www.ayto-alcaladehenares.es/wp-json/wp/v2/posts?per_page=100&_fields=id,date_gmt,link,title",
};
const names = {
  omie: "OMIE",
  csn: "Consejo de Seguridad Nuclear",
  ree: "Red Eléctrica",
  incibe: "INCIBE",
  aesan: "AESAN",
  nacional: "Policía Nacional",
  guardia: "Guardia Civil",
  ertzaintza: "Ertzaintza",
  proteccion: "Protección Civil",
  canarias112: "112 Canarias",
  alcala: "Ayto. de Alcalá de Henares",
};
const clean = (s) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .trim();
const fold = (s) =>
  clean(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const months =
  "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(
    " ",
  );
const day = 86400000;
const madridDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Madrid",
});
function publication(s) {
  const parts = fold(s).match(
    /^(\d{1,2})[ /-](\d{1,2}|[a-z]+)[ /-](\d{2}|\d{4})$/,
  );
  if (!parts) return NaN;
  const [, d, m, y] = parts;
  const month = Number(m) || months.indexOf(m) + 1;
  const year = y.length === 2 ? 2000 + Number(y) : Number(y);
  // The publishers give a calendar day only. Noon UTC preserves the date in Spain.
  const date = new Date(Date.UTC(year, month - 1, Number(d), 12));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === Number(d)
    ? date.getTime()
    : NaN;
}
const index = new Map(),
  provinces = new Set();
for (const [town, province, lat, lng] of data("towns")) {
  for (const p of province.split("/")) provinces.add(fold(p));
  for (const alias of town.split("/")) {
    const term = fold(alias);
    if (!index.has(term)) index.set(term, []);
    index.get(term).push({ place: town + ", " + province, province, lat, lng });
  }
}
function location(key, title, areas) {
  if (key === "csn") {
    const site = fold(title).match(
      /\b(almaraz|asco|cofrentes|trillo|vandellos)\b/,
    )?.[1];
    if (!site) return null;
    const name =
      site === "vandellos" ? "vandellos i l'hospitalet de l'infant" : site;
    return index.get(name)?.[0];
  }
  if (key === "aesan" || key === "incibe") return null;
  if (key === "alcala") return index.get("alcala de henares")[0];
  if (key === "canarias112" || key === "proteccion") return null;
  // Require a single explicit municipality. Province tags alone are not points.
  const text = clean(title);
  const matches = [];
  // A city followed by its province in parentheses is also a strong reference.
  const explicit = text.match(/\bde ([\p{Lu}][\p{L}' -]+?) \(([\p{L} /-]+)\)/u);
  if (explicit && areas.length === 0) {
    const candidates = index
      .get(fold(explicit[1]))
      ?.filter((t) =>
        t.province.split("/").map(fold).includes(fold(explicit[2])),
      );
    if (candidates?.length === 1) matches.push(candidates[0]);
  }
  for (const m of text.matchAll(
    /\b[Ee]n (?=(?:el municipio de |la localidad de |la ciudad de |el |la )?([\p{Lu}][\p{L}' -]+))/gu,
  )) {
    const words = fold(m[1]).split(" ");
    for (let n = words.length; n > 0; n--) {
      const name = words.slice(0, n).join(" ");
      if (!index.has(name)) continue;
      if (
        provinces.has(name) ||
        ["de", "del", "y", "o", "e"].includes(words[n])
      )
        return null;
      let candidates = index.get(name);
      if (areas.length)
        candidates = candidates.filter((t) =>
          areas.some((p) => t.province.split("/").map(fold).includes(fold(p))),
        );
      if (key === "ertzaintza")
        candidates = candidates.filter((t) =>
          /bizkaia|araba|gipuzkoa/i.test(t.province),
        );
      if (candidates.length !== 1) return null;
      matches.push(candidates[0]);
      break;
    }
  }
  return matches.length === 1 ? matches[0] : null;
}
function topic(title) {
  const text = fold(title);
  if (/\b(homenaje|condecoraci\w*|aniversario|graduacion)\b/.test(text))
    return null;
  if (
    /\b(robos?|robar\w*|atrac(?:os?|ar|aron|ad[oa]s?|adores?|adoras?)|hurtos?|sustracci\w*|asalt\w*|carteristas?)\b/.test(
      text,
    )
  )
    return "theft";
  if (
    /\b(cortes?|cierres?|cortad[ao]s?|trafico rodado|reabre|desvios?|restricciones|cortes? de movilidad|interrupci\w*|huelga|cancelaci\w*|suspensi\w*|suspend\w*|prohibicion de estacionamiento)\b/.test(
      text,
    )
  )
    return "disruption";
  if (
    /\b(prealerta\w*|alerta\w*|incendio\w*|evacua\w*|inundaci\w*|accidente\w*|avisos?|temporal|emergencias? de proteccion civil|emergencias? por|desaparecid\w*|rescat\w*|confinamiento|apagones?|lluvias?)\b/.test(
      text,
    )
  )
    return "publicNotice";
  if (
    /\b(deten\w*|detien\w*|desarticul\w*|investig\w*|interveni\w*|incauta\w*|desmantel\w*|fraude\w*|estafa\w*|agresi\w*|vandalismo|delitos?|denunci\w*|suplantaci\w*|narcotrafico|criminal\w*|busca\w*|violencia|abusos?|amenaza\w*|fallec\w*|herid\w*|altercado\w*|agred\w*|secuest\w*|asesinat\w*|tiroteo\w*|homicidi\w*|extorsi\w*|sucesos?|desaloj\w*|disturbios?|sabotaj\w*|phishing|incidentes?|arrest\w*|desaparici\w*|apunal\w*)\b/.test(
      text,
    )
  )
    return "security";
  return null;
}
function extract(key, input) {
  if (key === "alcala") {
    const posts = JSON.parse(input);
    return posts.map((p) => ({
      title: textContent(parseDocument(p.title.rendered)),
      href: p.link,
      time: Date.parse(p.date_gmt + "Z"),
    }));
  }
  if (key === "nacional") input = JSON.parse(input).contenido;
  const rss = key === "canarias112" || key === "incibe";
  const doc = parseDocument(input, { xmlMode: rss });
  const read = (node) => (node ? textContent(node) : "");
  const rows = [];
  if (key === "nacional")
    for (const el of selectAll("li.list-group-item", doc)) {
      const a = selectOne('a[href*="comunicacion_prensa_detalle"]', el);
      rows.push({
        title: read(a),
        href: a?.attribs.href,
        time: publication(read(selectAll("p", el).at(-1))),
      });
    }
  if (key === "guardia")
    for (const el of selectAll(
      'li.elementoListado[data-tipo="Noticia"]',
      doc,
    )) {
      const a = selectOne(".titulo_elemento a", el);
      const areas = selectAll('[data-padre="Provincias"]', el).map((p) =>
        clean(read(p)),
      );
      rows.push({
        title: a?.attribs.title,
        href: a?.attribs.href,
        time: publication(read(selectOne(".fecha_elemento", el))),
        areas,
      });
    }
  if (key === "ertzaintza")
    for (const el of selectAll("a.titular-noticia", doc)) {
      const p = selectOne("p", el);
      const date = read(p?.parent).match(/\d{2}-\d{2}-\d{4}/)?.[0];
      rows.push({
        title: read(p),
        href: el.attribs.href,
        time: publication(date),
      });
    }
  if (key === "proteccion")
    for (const el of selectAll(".list-cont-noti", doc)) {
      const a = selectOne(".list-titulo-noti a", el);
      rows.push({
        title: read(a),
        href: a?.attribs.href,
        time: publication(read(selectOne(".list-fecha-noti", el))),
      });
    }
  if (key === "aesan")
    for (const a of selectAll("a.seeMoreCardSlide", doc)) {
      rows.push({
        title: a.attribs.title,
        href: a.attribs.href,
        time: publication(read(selectOne(".seeMoreCard-heading__value", a))),
      });
    }
  if (key === "csn")
    for (const el of selectAll(".sucesos-cont", doc)) {
      const a = selectOne("a.sucesos-link", el);
      const date = clean(read(selectOne("time", el)))
        .split(" ")
        .slice(-3)
        .join(" ");
      rows.push({
        title: clean(read(a)).replace(/^[\d./]+\s*[-–]\s*/, ""),
        href: a?.attribs.href,
        time: publication(date),
      });
    }
  if (key === "ree")
    for (const el of selectAll("article[about]", doc)) {
      rows.push({
        href: el.attribs.about,
        title: read(selectOne(".field--name-field-listing-title", el)),
        time: publication(read(selectOne(".field--name-field-pub-date", el))),
      });
    }
  if (rss)
    for (const el of selectAll("item", doc)) {
      const text = (field) => read(selectOne(field, el, { xmlMode: true }));
      rows.push({
        title: text("title"),
        href: text("link"),
        time: Date.parse(text("pubDate")),
      });
    }
  return rows;
}
export function parseBulletins(key, input, now = Date.now()) {
  if (key === "omie") return parseOmie(input, now);
  const base = new URL(origin[key]),
    events = new Map();
  let parsed = 0;
  for (const row of extract(key, input)) {
    const title = clean(row.title);
    if (!row.href || !title || !Number.isFinite(row.time)) continue;
    let url;
    try {
      url = new URL(row.href, base);
    } catch {
      continue;
    }
    if (url.origin !== base.origin || url.username || url.password) continue;
    parsed++;
    if (
      madridDate.format(row.time) > madridDate.format(now) ||
      row.time + 30 * day <= now
    )
      continue;
    const kind =
      key === "csn"
        ? "nuclear"
        : key === "ree"
          ? /apagon|averia|interrup|incidencia|restablec|reestablec|emergencia|corte|reposicion|sin suministro|alerta|desconexion|fallo|incendio/.test(
              fold(title),
            )
            ? "power"
            : null
          : key === "incibe" || key === "aesan"
            ? "security"
            : topic(title);
    if (!kind) continue;
    const areas = row.areas || [];
    const point = location(key, title, areas);
    const area =
      areas.join(", ") ||
      {
        canarias112: "Canarias",
        ertzaintza: "País Vasco",
        aesan: "Seguridad alimentaria · España",
        incibe: "Ciberseguridad · España",
        ree: "Sistema eléctrico español",
      }[key] ||
      "Sin municipio identificado";
    const identity =
      key === "nacional" || key === "alcala" ? url.href : url.pathname;
    const id =
      key +
      "-" +
      createHash("sha256").update(identity).digest("hex").slice(0, 20);
    events.set(id, {
      id,
      kind,
      title,
      source: names[key],
      url: url.href,
      time: row.time,
      end: row.time + 30 * day,
      place: point?.place || area,
      ...(point ? { lat: point.lat, lng: point.lng } : {}),
      bulletin: true,
      description: point
        ? "El marcador representa el municipio mencionado, no el lugar exacto de los hechos."
        : "La publicación no permite identificar un municipio único con suficiente precisión.",
    });
  }
  if (!parsed) throw Error("Formato de comunicados no reconocido");
  return [...events.values()];
}
// The press room returns three headlines at a time. Stop on reaching a
// previously fetched page so most refreshes require a single request.
let previousHeadlines = [];
async function policeNews(signal) {
  const url = "https://www.policia.es/js/ajax_cargar_noticias.php";
  let desde = "",
    hasta = "";
  const events = new Map(),
    now = Date.now();
  const cached = previousHeadlines.filter((e) => e.end > now);
  for (let page = 0; page < 5; page++) {
    const body = new URLSearchParams({
      cargar_mas: "si",
      desde,
      hasta,
      anyo: "0",
      mes: "0",
      lang: "es",
    });
    const r = await fetch(url, { method: "POST", body, signal });
    if (!r.ok) throw Error("HTTP " + r.status);
    const text = await r.text();
    const result = JSON.parse(text);
    if (page && !result.contador) break;
    const rows = parseBulletins("nacional", text, now);
    for (const row of rows) events.set(row.id, row);
    if (rows.some((row) => cached.some((e) => e.id === row.id))) {
      for (const e of cached) if (!events.has(e.id)) events.set(e.id, e);
      break;
    }
    if (result.contador < 3 || result.hasta === hasta) break;
    desde = result.desde;
    hasta = result.hasta;
  }
  previousHeadlines = [...events.values()].slice(0, 15);
  return previousHeadlines;
}
async function request(key) {
  const options = { signal: AbortSignal.timeout(12000) };
  const url = origin[key];
  if (key === "nacional") return policeNews(options.signal);
  let r;
  try {
    r = await fetch(url, options);
  } catch (error) {
    // Some hosts omit an intermediate certificate. macOS curl can resolve it
    // using the system trust store. Keep HTTPS verification enabled.
    if (
      !["alcala", "omie"].includes(key) ||
      error.cause?.code !== "UNABLE_TO_VERIFY_LEAF_SIGNATURE"
    )
      throw error;
    const { stdout } = await promisify(execFile)(
      "curl",
      ["-q", "-fsS", "--proto", "=https", "--max-time", "12", url],
      { timeout: 14000 },
    );
    return parseBulletins(key, stdout);
  }
  if (!r.ok) throw Error("HTTP " + r.status);
  return parseBulletins(key, await r.text());
}
export const bulletins = Object.fromEntries(
  Object.keys(names).map((key) => [key, () => request(key)]),
);
