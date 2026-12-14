// Feed URLs are set by the adapters. Keep redirects on the original HTTPS origin.
export async function fetchFeed(url, options) {
  const origin = new URL(url).origin;
  for (let n = 0; n <= 3; n++) {
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      target.origin !== origin ||
      target.username ||
      target.password
    )
      throw Error("Destino de fuente no permitido");
    const response = await fetch(target, { ...options, redirect: "manual" });
    if (response.ok) return response;
    await response.body?.cancel();
    const location = response.headers.get("location");
    if (
      options.method === "POST" ||
      ![301, 302, 303, 307, 308].includes(response.status) ||
      !location
    )
      throw Error("HTTP " + response.status);
    url = new URL(location, target);
  }
  throw Error("Demasiadas redirecciones");
}

// Count bytes after HTTP decompression, including responses without Content-Length.
export async function readText(response, limit = 4 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > limit) throw Error("Respuesta demasiado grande");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks)
    .toString("utf8")
    .replace(/^\uFEFF/, "");
}
