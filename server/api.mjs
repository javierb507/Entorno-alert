import { inspectSource } from "./health.mjs";
import { transport } from "./transport.mjs";
import { bulletins } from "./bulletins.mjs";
import { feeds, data, nearby } from "./feeds.mjs";
import { gzipSync } from "node:zlib";
const cache = new Map();
export const requests = {
  ...feeds,
  ...transport,
  ...bulletins,
  services: async () =>
    Object.entries(data("services")).map(([id, [kind, title, lat, lng]]) => ({
      id,
      kind,
      title,
      lat,
      lng,
      place: nearby(lat, lng),
      source: "OpenStreetMap",
      url:
        "https://www.openstreetmap.org/?mlat=" +
        lat +
        "&mlon=" +
        lng +
        "#map=17/" +
        lat +
        "/" +
        lng,
    })),
};
function cached(key) {
  const item = cache.get(key);
  if (item && Date.now() < item.until) return item.result;
  const ttl = Object.hasOwn(bulletins, key)
    ? 170000
    : key === "services"
      ? 300000
      : key.startsWith("canarias")
        ? 480000
        : 90000;
  const entry = { until: Date.now() + ttl };
  entry.result = inspectSource(requests[key], item?.lastSuccess).then(
    (state) => {
      entry.lastSuccess = state.lastSuccess;
      if (state.error) {
        console.warn("Fuente no disponible", key, state.reason);
        entry.until = Date.now() + 15000;
      }
      const raw = JSON.stringify(state);
      return { raw, gzip: gzipSync(raw), error: state.error };
    },
  );
  cache.set(key, entry);
  return entry.result;
}
export async function api(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end();
    return;
  }
  const key = req.url.slice(1).split("?")[0];
  if (!Object.hasOwn(requests, key)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const item = await cached(key);
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  if (item.error) res.statusCode = 503;
  if (req.headers["accept-encoding"]?.includes("gzip")) {
    res.setHeader("content-encoding", "gzip");
    res.end(item.gzip);
  } else res.end(item.raw);
}
