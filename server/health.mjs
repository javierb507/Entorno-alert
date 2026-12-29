// Expose only fixed categories. Provider errors can contain URLs or credentials.
export function classify(error) {
  const code = String(error?.cause?.code ?? error?.code ?? "");
  const message = error?.message ?? "";
  if (/CERT|TLS|SSL|VERIFY_LEAF/.test(code) || error?.code === 60) return "tls";
  if (
    error?.name === "TimeoutError" ||
    /TIMEOUT|ETIMEDOUT/.test(code) ||
    error?.code === 28
  )
    return "timeout";
  if (/^HTTP (401|403)$/.test(message)) return "access";
  if (/^HTTP 429$/.test(message)) return "rate";
  if (/^HTTP /.test(message)) return "http";
  if (/desactualizada|sin actualizar/.test(message)) return "stale";
  if (
    error instanceof SyntaxError ||
    /formato|GTFS|OMIE|AEMET|resúmenes|datos no válidos/i.test(message)
  )
    return "format";
  if (
    /fetch failed/i.test(message) ||
    /^E(NOTFOUND|CONN|AI_|HOST|NET)/.test(code)
  )
    return "network";
  return "unknown";
}

export async function inspectSource(read, lastSuccess) {
  try {
    const events = await read();
    if (!Array.isArray(events)) throw Error("Formato inesperado");
    const checked = Date.now();
    return { checked, attempted: checked, lastSuccess: checked, events };
  } catch (error) {
    return {
      error: true,
      reason: classify(error),
      attempted: Date.now(),
      lastSuccess,
      events: [],
    };
  }
}
