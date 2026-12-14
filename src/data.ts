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
export type Status = { events: Entry[]; checked?: number; error?: boolean };
export function useData() {
  const [sources, set] = useState<Record<string, Status>>({});
  const [busy, setBusy] = useState(true);
  const [now, setNow] = useState(Date.now);
  const reading = useRef(false);
  async function refresh() {
    if (reading.current) return;
    reading.current = true;
    setBusy(true);
    await Promise.all(
      Object.keys(endpoints).map(async (key) => {
        let state: Status;
        try {
          const r = await fetch("/api/" + key, {
            signal: AbortSignal.timeout(45000),
          });
          if (!r.ok) throw Error();
          state = await r.json();
          if (!Array.isArray(state.events)) throw Error();
        } catch {
          state = { events: [], error: true };
        }
        set((prev) => ({ ...prev, [key]: state }));
      }),
    );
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
