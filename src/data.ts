import { useEffect, useRef, useState } from "react";
import { type Entry } from "./model";
export const publishers = {
  incibe: "INCIBE",
  aesan: "AESAN",
  nacional: "Policía Nacional",
  guardia: "Guardia Civil",
  ertzaintza: "Ertzaintza",
  proteccion: "Protección Civil",
  canarias112: "112 Canarias",
  alcala: "Ayto. de Alcalá de Henares",
};
export const channels = {
  news: publishers,
  energy: {
    csn: "Consejo de Seguridad Nuclear",
    ree: "Red Eléctrica",
    omie: "OMIE",
  },
  transport: {
    renfe: "Renfe Cercanías",
    metro: "CRTM · Metro",
    ligero: "CRTM · Metro Ligero",
    emt: "CRTM · EMT",
    interurbanos: "CRTM · Interurbanos",
    cercanias: "CRTM · Cercanías",
  },
};
export function modeFor(key: string) {
  if (key === "services") return "services";
  for (const name of ["news", "transport", "energy"] as const)
    if (Object.hasOwn(channels[name], key)) return name;
  return "alerts";
}
export const endpoints = {
  ...channels.energy,
  ...channels.transport,
  ...publishers,
  aemet: "AEMET",
  dgt: "DGT",
  ign: "IGN",
  viirs1: "NASA FIRMS · NOAA-20",
  viirs2: "NASA FIRMS · NOAA-21",
  canarias1: "FIRMS · Canarias N20",
  canarias2: "FIRMS · Canarias N21",
  services: "OpenStreetMap",
};
export const reasons = {
  tls: "Certificado TLS",
  timeout: "Tiempo agotado",
  access: "Acceso denegado",
  rate: "Límite de consultas",
  http: "Error HTTP",
  network: "Sin conexión",
  format: "Formato inesperado",
  stale: "Datos caducados",
  unknown: "No disponible",
};
export type Status = {
  attempted?: number;
  lastSuccess?: number;
  reason?: keyof typeof reasons;
  events: Entry[];
  checked?: number;
  error?: boolean;
};
export const isSnapshot = import.meta.env.MODE === "pages";
export const maxAge = 600000;

export function expiredSource(key: string, state: Status, now: number) {
  if (key === "services") return false;
  const updated =
    modeFor(key) === "transport" ? state.events[0]?.updated : undefined;
  return (
    !!state.checked &&
    now - Math.min(state.checked, updated ?? state.checked) >= maxAge
  );
}

function failure(reason: keyof typeof reasons): Status {
  return { events: [], error: true, reason, attempted: Date.now() };
}
async function readJson(path: string) {
  const r = await fetch(import.meta.env.BASE_URL + path, {
    cache: "no-cache",
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) {
    if (r.status === 503) {
      const state = await r.json().catch(() => null);
      if (state?.error) return state;
    }
    throw failure("http");
  }
  return r.json();
}

function requestError(error: unknown): Status {
  if (error instanceof SyntaxError) return failure("format");
  if (error instanceof DOMException && error.name === "TimeoutError")
    return failure("timeout");
  if (error && typeof error === "object" && "error" in error)
    return failure("http");
  return failure("network");
}
function validate(data: Status | undefined): Status {
  if (data?.error)
    return {
      ...failure("unknown"),
      reason:
        data.reason && Object.hasOwn(reasons, data.reason)
          ? data.reason
          : "unknown",
      attempted: Number.isFinite(data.attempted) ? data.attempted : Date.now(),
      lastSuccess: Number.isFinite(data.lastSuccess)
        ? data.lastSuccess
        : undefined,
    };
  if (!Array.isArray(data?.events) || !Number.isFinite(data.checked))
    return failure("format");
  return { ...data, attempted: data.checked, lastSuccess: data.checked };
}
function remember(state: Status, previous?: Status): Status {
  if (!state.error) return state;
  return { ...state, lastSuccess: state.lastSuccess ?? previous?.lastSuccess };
}

export function useData() {
  const [sources, set] = useState<Record<string, Status>>({});
  const [busy, setBusy] = useState(true);
  const [now, setNow] = useState(Date.now);
  const reading = useRef(false);
  const directory = useRef<Status | null>(null);
  async function refresh() {
    if (reading.current) return;
    reading.current = true;
    setBusy(true);
    if (isSnapshot) {
      const [snapshot, services] = await Promise.all([
        readJson("data/snapshot.json")
          .then((data) => ({ data, error: undefined }))
          .catch((e) => ({ data: null, error: requestError(e) })),
        directory.current ??
          readJson("data/services.json").then(validate).catch(requestError),
      ]);
      if (!services.error) directory.current = services;
      set((prev) =>
        Object.fromEntries(
          Object.keys(endpoints).map((key) => [
            key,
            remember(
              key === "services"
                ? services
                : (snapshot.error ?? validate(snapshot.data?.[key])),
              prev[key],
            ),
          ]),
        ),
      );
    } else {
      await Promise.all(
        Object.keys(endpoints).map(async (key) => {
          const state = await readJson("api/" + key)
            .then(validate)
            .catch(requestError);
          set((prev) => ({ ...prev, [key]: remember(state, prev[key]) }));
        }),
      );
    }
    setNow(Date.now());
    setBusy(false);
    reading.current = false;
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 180000);
    const clock = setInterval(() => setNow(Date.now()), 30000);
    const wake = () => {
      if (!document.hidden) {
        setNow(Date.now());
        refresh();
      }
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  return { sources, refresh, now, busy };
}
