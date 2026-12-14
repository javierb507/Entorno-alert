import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";

const dir = "public/brand/";
const mark = readFileSync(dir + "mark.svg", "utf8");
const icon = (size, padding) =>
  mark.replace(
    "<svg ",
    '<svg x="' +
      padding +
      '" y="' +
      padding +
      '" width="' +
      size +
      '" height="' +
      size +
      '" ',
  );
const svg = (width, height, content) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  width +
  '" height="' +
  height +
  '" viewBox="0 0 ' +
  width +
  " " +
  height +
  '">' +
  content +
  "</svg>";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage();
  const png = async (path, width, height, content) => {
    await page.setViewportSize({ width, height });
    await page.setContent(
      "<style>body{margin:0}</style>" + svg(width, height, content),
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path });
  };
  for (const size of [180, 192, 512]) {
    const inset = Math.round(size * 0.115);
    await png(
      dir + "icon-" + size + ".png",
      size,
      size,
      '<rect width="100%" height="100%" fill="#0b1424"/>' +
        icon(size - 2 * inset, inset),
    );
  }
  const font = readFileSync(
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  ).toString("base64");
  const circles = [68, 121, 174, 227, 280]
    .map((r) => '<circle r="' + r + '"/>')
    .join("");
  const lines = Array.from(
    { length: 10 },
    (_, i) =>
      '<path transform="translate(' +
      i * 12 +
      " " +
      i * 9 +
      ')" d="M700 -40C840 90 660 170 810 213S828 332 942 361"/>',
  ).join("");
  await png(
    "docs/entorno-alert.png",
    1280,
    340,
    `
    <defs>
      <style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font})}text{font-family:Inter}</style>
      <radialGradient id="bg" cx=".8" cy=".5" r=".7"><stop stop-color="#12415a"/><stop offset="1" stop-color="#0b1424"/></radialGradient>
      <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#6bd9f4" opacity=".14"/></pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <rect x="689" width="591" height="340" fill="url(#grid)"/>
    <g fill="none" stroke="#85cce0" opacity=".13">${lines}</g>
    <g transform="translate(1030 170)" fill="none" stroke="#49d6e8">
      <g opacity=".36">${circles}<path d="M-300 0H300M0 -170V170"/></g>
      <path d="M0 0L-150 -88A174 174 0 0 1 -21 -173Z" fill="#1ee7ff" opacity=".16" stroke="none"/>
      <circle r="121" stroke-width="2"/><circle r="68" stroke="#ff912e" stroke-width="2"/>
      <g fill="#ff791e" stroke="#ffb562"><circle cx="-108" cy="-55" r="6"/><circle cx="133" cy="112" r="7"/><circle cx="152" cy="-85" r="4"/></g>
      <ellipse rx="23" ry="7" cy="20" stroke-width="3"/>
      <path fill="#ff791e" stroke="#101c33" stroke-width="4" d="M0 20Q-29 -11 -29 -26A29 29 0 1 1 29 -26Q29 -11 0 20Z"/><circle fill="#101c33" stroke="none" cy="-26" r="11"/>
    </g>
    <g transform="translate(52 92)">${icon(127, 0)}</g>
    <text x="202" y="168" fill="white" font-size="75" letter-spacing="-3" font-weight="790">Entorno<tspan fill="#ff791e">-</tspan><tspan fill="#3fdcf5">alert</tspan></text>
    <text x="206" y="218" fill="#c3d6e8" font-size="30" font-weight="490">Mapa de incidentes y alertas</text>`,
  );
} finally {
  await browser.close();
}
