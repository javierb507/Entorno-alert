import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = process.env.TEST_URL || "http://127.0.0.1:5173/";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const errors = [];
async function page(width) {
  const p = await browser.newPage({
    viewport: { width, height: 840 },
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    permissions: ["geolocation"],
    geolocation: { latitude: 40.482, longitude: -3.36, accuracy: 18 },
    hasTouch: width < 761,
    isMobile: width < 761,
  });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const btn = (p, name) => p.getByRole("button", { name, exact: true });
async function checkBulletins() {
  const p = await page(1280);
  let additions = [];
  let level = "Verde";
  await p.route("**/api/metro", (r) =>
    r.fulfill({
      json: {
        checked: Date.now(),
        events: [
          {
            id: "crtm-metro",
            source: "CRTM",
            level,
            title: "Metro · Nivel " + level.toLowerCase(),
            kind: "metro",
            place: "Madrid",
            time: Date.now(),
            end: Date.now() + 600000,
            url: "https://www.crtm.es/",
          },
        ],
      },
    }),
  );
  await p.route("**/api/omie", (r) =>
    r.fulfill({
      json: {
        checked: Date.now(),
        events: [
          {
            id: "omie-test",
            source: "OMIE",
            title: "Unidad de prueba",
            kind: "hydro",
            place: "España",
            start: Date.now() - 1,
            time: Date.now(),
            end: Date.now() + 600000,
            url: "https://umm.omie.es/",
          },
        ],
      },
    }),
  );
  const theft = {
    id: "test-1",
    source: "Guardia Civil",
    bulletin: true,
    title: "Prueba de robo",
    place: "Alcalá de Henares, Madrid",
    lat: 40.48,
    lng: -3.36,
    kind: "theft",
    time: Date.now(),
    end: Date.now() + 86400000,
    url: "https://web.guardiacivil.es/",
  };
  const unknown = {
    ...theft,
    id: "test-2",
    title: "Prueba sin municipio",
    lat: undefined,
    lng: undefined,
    place: "Sin municipio identificado",
  };
  await p.addInitScript(() => {
    window.notices = [];
    window.Notification = class {
      static permission = "granted";
      constructor(title, options) {
        window.notices.push(options.body);
      }
    };
  });
  await p.route("**/api/guardia", (r) =>
    r.fulfill({
      json: { events: [theft, unknown, ...additions], checked: Date.now() },
    }),
  );
  await p.goto(base);
  const refreshed = async () => {
    await btn(p, "Actualizar datos").click();
    await p.waitForFunction(() => !document.querySelector(".refresh").disabled);
  };
  await p.getByText("En directo", { exact: true }).waitFor();
  await btn(p, "Seísmos").click();
  await btn(p, "Comunicados").click();
  await p.getByLabel("Organismo emisor").selectOption("guardia");
  await btn(p, "Robos y hurtos").click();
  assert.equal(await p.locator(".entry").count(), 2);
  await p.getByText("Prueba sin municipio", { exact: true }).click();
  assert.equal(await p.locator(".detail a").count(), 1);
  await btn(p, "Cerrar ficha").click();
  await btn(p, "Mi ubicación").click();
  await p.getByLabel("Radio de búsqueda").selectOption("10");
  assert.equal(await p.locator(".entry").count(), 1);
  await p.getByText("Prueba de robo", { exact: true }).click();
  await p.getByText("Ver municipio").waitFor();
  await btn(p, "Cerrar ficha").click();
  await btn(p, "Avisarme").click();
  await btn(p, "Avisos activos").waitFor();
  assert.deepEqual(await p.evaluate(() => window.notices), []);
  additions = [
    { ...theft, id: "test-3", title: "Nueva nota local" },
    { ...theft, id: "test-4", lat: 43, title: "Fuera del radio" },
    { ...unknown, id: "test-5" },
  ];
  await refreshed();
  await p.getByText("Nuevo", { exact: true }).waitFor();
  await refreshed();
  assert.deepEqual(await p.evaluate(() => window.notices), [
    "Guardia Civil · Nueva nota local",
  ]);
  await btn(p, "Avisos activos").click();
  additions.push({
    ...theft,
    id: "test-6",
    title: "Nota sin notificación de sistema",
  });
  await refreshed();
  assert.equal(await p.evaluate(() => window.notices.length), 1);
  await btn(p, "Transporte").click();
  await p.getByLabel("Organismo emisor").selectOption("metro");
  assert.equal(await p.locator(".entry").count(), 0);
  await p.getByLabel(/Incluir avisos sin ubicación/).check();
  await p.getByText("Metro · Nivel verde", { exact: true }).waitFor();
  await btn(p, "Avisarme").click();
  level = "Amarillo";
  await refreshed();
  await refreshed();
  assert.equal(
    await p.evaluate(() => window.notices.at(-1)),
    "Sin ubicación · CRTM · Metro · Nivel amarillo",
  );
  assert.equal(await p.evaluate(() => window.notices.length), 2);
  await btn(p, "Energía").click();
  await p.getByLabel("Organismo emisor").selectOption("omie");
  assert.equal(await p.locator(".entry").count(), 0);
  await p.getByLabel(/Incluir avisos sin ubicación/).check();
  await btn(p, "Hidroeléctrica").click();
  await p.getByText("Unidad de prueba", { exact: true }).click();
  assert.equal(await p.locator(".detail a").count(), 1);
  await btn(p, "Modo claro").click();
  await p.reload();
  await btn(p, "Modo oscuro").waitFor();
  console.log(
    "Comunicados, transporte, energía, temas y notificaciones simuladas correctos",
  );
  await p.close();
}

async function checkHealth() {
  const p = await page(1280);
  let failed = false;
  await p.route("**/api/*", (r) => {
    const error = failed && r.request().url().endsWith("/aemet");
    return r.fulfill({
      status: error ? 503 : 200,
      json: error
        ? {
            events: [],
            error: true,
            reason: "format",
            attempted: Date.now(),
            detail: "NO_MOSTRAR",
          }
        : { events: [], checked: Date.now() },
    });
  });
  await p.goto(base);
  await p.getByText("En directo", { exact: true }).waitFor();
  await p.locator(".status").click();
  const panel = p.locator('[data-source="aemet"]');
  await panel.getByText("Sin registros").waitFor();
  failed = true;
  await btn(p, "Actualizar").click();
  await panel.getByText("Formato inesperado").waitFor();
  assert.doesNotMatch(await panel.innerText(), /Sin constancia|NO_MOSTRAR/);
  await p.locator('[data-source="dgt"]').getByText("Sin registros").waitFor();
  const toggle = p.getByRole("checkbox", { name: /Solo problemas/ });
  await toggle.check();
  assert.equal(await p.locator(".health-row").count(), 1);
  failed = false;
  await btn(p, "Actualizar").click();
  await p.getByText("Sin errores detectados.", { exact: true }).waitFor();
  await toggle.uncheck();
  await panel.getByText("Sin registros").waitFor();
  await p.close();
}

async function run() {
  await checkHealth();
  await checkBulletins();
  const p = await page(1280);
  await p.goto(base);
  await p.locator(".map-host .leaflet-tile-loaded").first().waitFor();
  await p.locator(".pin").first().waitFor();
  await btn(p, "En directo")
    .or(p.getByText("En directo", { exact: true }))
    .first()
    .waitFor();
  await p.locator(".pin").first().click();
  await btn(p, "Buscar en esta zona").waitFor();
  await btn(p, "Mi ubicación").click();
  await p.locator("select").selectOption("10");
  await btn(p, "Servicios").click();
  await btn(p, "Hospitales").click();
  await p
    .locator(".entry")
    .filter({ hasText: "Hospital Universitario Príncipe de Asturias" })
    .first()
    .click();
  assert.match(
    await p.getByText("Cómo llegar").getAttribute("href"),
    /google.com\/maps\/dir/,
  );
  await btn(p, "Guardar ficha").click();
  await btn(p, "Cerrar ficha").click();
  await btn(p, "Solo guardados").click();
  assert.equal(await p.locator(".entry").count(), 1);
  await btn(p, "Solo guardados").click();
  await btn(p, "Bomberos").click();
  await p
    .locator(".entry")
    .filter({ hasText: "Alcalá de Henares" })
    .first()
    .waitFor();
  await btn(p, "Borrar ubicación").click();
  await btn(p, "Protección Civil").click();
  await p.locator(".entry").first().waitFor();
  await btn(p, "Alertas").click();
  await btn(p, "Meteorología").click();
  await p.locator(".entry").filter({ hasText: "AEMET" }).first().click();
  await p.locator(".map-host .leaflet-overlay-pane path").first().waitFor();
  await btn(p, "Cerrar ficha").click();
  await btn(p, "Incendios").click();
  await p.locator(".entry").filter({ hasText: "NASA FIRMS" }).first().click();
  await p.getByText(/No confirma un incendio/).waitFor();
  await btn(p, "Cerrar ficha").click();
  await btn(p, "Capas del mapa").click();
  await btn(p, "Satélite").click();
  await p
    .locator('img.leaflet-tile-loaded[src*="World_Imagery"]')
    .first()
    .waitFor();
  await btn(p, "112").click();
  assert.equal(
    await p.getByText("Llamar al 112").getAttribute("href"),
    "tel:112",
  );
  await btn(p, "Cerrar").click();
  console.log(
    "Escritorio, radio, servicios, guardados, avisos y satélite correctos",
  );
  const mobile = await page(390);
  await mobile.goto(base);
  await btn(mobile, "Mi ubicación").tap();
  await mobile.getByText("Precisión estimada de la ubicación · 18 m").waitFor();
  await mobile.getByLabel("Radio de búsqueda").selectOption("0.5");
  await mobile.locator(".leaflet-overlay-pane path").first().waitFor();
  assert.equal(await mobile.locator(".mobile-nav .near-count").count(), 4);
  await btn(mobile, "Servicios").tap();
  assert.equal(
    await mobile.getByLabel("Radio de búsqueda").inputValue(),
    "0.5",
  );
  await mobile.getByLabel("Radio de búsqueda").selectOption("25");
  await btn(mobile, "Borrar ubicación").tap();
  assert.equal(await mobile.locator(".mobile-nav .near-count").count(), 0);
  await btn(mobile, "Alertas").tap();
  await mobile.getByRole("textbox").fill("alcala de henares");
  await mobile.keyboard.press("Enter");
  await btn(mobile, "Servicios").click();
  await btn(mobile, "Hospitales").click();
  await mobile.getByRole("button", { name: /Lista ·/ }).click();
  const tabTotal = await btn(mobile, "Servicios")
    .locator(".near-count")
    .textContent();
  assert.ok(Number(tabTotal) >= (await mobile.locator(".entry").count()));
  await mobile.locator(".entry").first().click();
  await mobile.getByText("Cómo llegar").waitFor();
  assert.equal(
    await mobile.locator("body").evaluate((el) => el.scrollWidth),
    390,
  );
  await btn(mobile, "Cerrar ficha").click();
  await btn(mobile, "Comunicados").click();
  await mobile.getByLabel("Tipo de comunicado").selectOption("theft");
  assert.equal(
    await mobile.locator("body").evaluate((el) => el.scrollWidth),
    390,
  );
  console.log("Búsqueda, lista, comunicados y ficha móviles correctos");
  const manual = await page(320);
  await manual.addInitScript(() =>
    Object.defineProperty(navigator, "geolocation", { value: undefined }),
  );
  await manual.goto(base);
  await btn(manual, "Elegir zona en el mapa").tap();
  await btn(manual, "Buscar en esta zona").tap();
  await manual.getByLabel("Radio de búsqueda").selectOption("5");
  assert.equal(
    await manual.getByRole("textbox").inputValue(),
    "Centro del mapa",
  );
  await btn(manual, "Toda España").tap();
  await btn(manual, "Elegir zona en el mapa").waitFor();
  console.log("Ubicación manual móvil sin GPS correcta");
  await manual.close();
  const fail = await page(1060);
  await fail.route("**/api/aemet", (r) =>
    r.fulfill({ status: 503, body: "{}" }),
  );
  await fail.route("https://maps.googleapis.com/**", (r) => r.abort());
  await fail.goto(base);
  await fail.getByText("Datos parciales").waitFor();
  await fail.locator(".warn").waitFor();
  await btn(fail, "Capas del mapa").click();
  await btn(fail, "Google Maps").click();
  await fail
    .getByLabel("Clave de navegador")
    .fill("clave-simulada-solo-para-prueba");
  await Promise.all([
    fail.waitForEvent("load"),
    btn(fail, "Activar Google Maps").click(),
  ]);
  await fail.getByText(/Google Maps no está disponible/).waitFor();
  await fail.locator(".map-host .leaflet-tile-loaded").first().waitFor();
  await fail.locator(".pin").first().waitFor();
  console.log("Fallos simulados de Google Maps y AEMET gestionados");
  assert.deepEqual(errors, []);
}
try {
  await run();
} finally {
  await browser.close();
}
