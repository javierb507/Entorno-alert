import { useEffect, useRef, useState } from "react";
import { maxAge, channels, type Status } from "./data";
import { located, within, type Zone, type Entry } from "./model";

// Only compare successful snapshots of the same publisher, never the first load.
export function useBulletins(
  channel: keyof typeof channels,
  sources: Record<string, Status>,
  zone: Zone | null,
  radius: number,
  notice: (message: string) => void,
  includeUnknown: boolean,
) {
  const seen = useRef(new Map<string, Map<string, string>>());
  const [enabled, setEnabled] = useState(false);
  const [fresh, setFresh] = useState<string[]>([]);
  async function toggle() {
    if (enabled) {
      setEnabled(false);
      notice("Notificaciones desactivadas.");
      return;
    }
    if (!("Notification" in window)) {
      notice("Este navegador solo permite los avisos dentro de la aplicación.");
      return;
    }
    try {
      const permission =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;
      if (permission !== "granted") {
        notice("El navegador no ha concedido permiso para las notificaciones.");
        return;
      }
      setEnabled(true);
      notice(
        "Recibirás los nuevos avisos de esta sección en la zona seleccionada mientras esta pestaña siga abierta.",
      );
    } catch {
      notice("No se pudieron activar las notificaciones en este navegador.");
    }
  }
  useEffect(() => {
    const additions: Entry[] = [];
    for (const key of Object.keys(channels[channel])) {
      const source = sources[key];
      if (
        !source?.checked ||
        source.error ||
        Date.now() - source.checked > maxAge
      )
        continue;
      const previous = seen.current.get(key);
      const ids = new Map<string, string>();
      for (const e of source.events) {
        const signature = e.title + "|" + e.description;
        if (
          previous &&
          (e.end ?? Infinity) > Date.now() &&
          previous.get(e.id) !== signature &&
          (!zone || (located(e) ? within(e, zone, radius) : includeUnknown))
        )
          additions.push(e);
        ids.set(e.id, signature);
      }
      seen.current.set(key, ids);
    }
    if (!additions.length) return;
    setFresh((prev) => [...additions.map((e) => e.id), ...prev].slice(0, 100));
    const section = {
      news: "Comunicados",
      transport: "Transporte",
      energy: "Energía",
    }[channel];
    const body =
      additions.length === 1
        ? (zone && !located(additions[0]) ? "Sin ubicación · " : "") +
          additions[0].source +
          " · " +
          additions[0].title
        : additions.length + " avisos nuevos o actualizados";
    if (channel === "news" || enabled) notice(body);
    if (enabled) {
      try {
        const notification = new Notification("Entorno-alert · " + section, {
          body,
          icon: import.meta.env.BASE_URL + "brand/icon-192.png",
        });
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      } catch {
        setEnabled(false);
        notice(
          "Las notificaciones del sistema no están disponibles. Los avisos se mostrarán en la aplicación.",
        );
      }
    }
  }, [sources, enabled, zone, radius, notice, channel, includeUnknown]);
  return {
    enabled,
    toggle,
    fresh,
    read: (id: string) => setFresh((prev) => prev.filter((i) => i !== id)),
  };
}
