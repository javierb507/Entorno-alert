import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = new URL("http://127.0.0.1:5190/Entorno-alert/");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 840 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      url.origin === base.origin &&
      (!url.pathname.startsWith(base.pathname) ||
        url.pathname.includes("/api/"))
    )
      errors.push(url.pathname);
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base.href);
  await page.waitForFunction(
    () => !document.querySelector(".refresh").disabled,
  );
  assert.doesNotMatch(await page.locator(".status").innerText(), /En directo/);
  assert.ok(
    await page.locator(".logo img").evaluate((e) => e.naturalWidth > 0),
  );
  const manifestUrl = await page
    .locator("link[rel=manifest]")
    .evaluate((e) => e.href);
  const manifest = await (await page.request.get(manifestUrl)).json();
  assert.equal(new URL(manifest.start_url, manifestUrl).href, base.href);
  for (const icon of manifest.icons)
    assert.ok(
      (await page.request.get(new URL(icon.src, manifestUrl).href)).ok(),
    );
  await page.getByRole("textbox").fill("Alcalá de Henares");
  await page.keyboard.press("Enter");
  await page.getByLabel("Radio de búsqueda").selectOption("10");
  await button("Servicios").click();
  await page.locator(".entry").first().waitFor();
  await page.route("**/data/snapshot.json", (r) =>
    r.fulfill({
      json: {
        dgt: {
          checked: Date.now() - 660000,
          events: [
            {
              kind: "traffic",
              id: "stale",
              title: "Dato antiguo",
              end: Date.now() + 600000,
              lat: 40.48,
              lng: -3.36,
            },
          ],
        },
      },
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator(".snapshot-warning").waitFor();
  assert.match(await page.locator(".snapshot-warning").innerText(), /caducada/);
  await page.locator(".status").click();
  await page
    .locator('[data-source="dgt"]')
    .getByText("Datos caducados")
    .waitFor();
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await button("Cerrar").click();
  assert.equal(await page.locator(".pin").count(), 0);
  await button("Servicios").click();
  await page.locator(".pin").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Pages · Rutas, manifiesto, radio, directorio y caducidad correctos",
  );
} finally {
  await browser.close();
}
