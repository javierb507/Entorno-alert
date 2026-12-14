import {
  Activity,
  TrainFront,
  TramFront,
  BusFront,
  Accessibility,
  Atom,
  Waves,
  Zap,
  ShieldAlert,
  Megaphone,
  TrafficCone,
  LockKeyhole,
  CarFront,
  CloudLightning,
  Flame,
  Hospital,
  Siren,
  ShieldCheck,
  ShieldPlus,
  Construction,
  TriangleAlert,
} from "lucide-react";
import type { Polygon, MultiPolygon } from "geojson";
import { distanceKm } from "./geo";
import pointToPolygonDistance from "@turf/point-to-polygon-distance";

export const categories = {
  rail: { label: "Cercanías", Icon: TrainFront, color: "#038980" },
  metro: { label: "Metro", Icon: TramFront, color: "#426be8" },
  bus: { label: "Autobuses", Icon: BusFront, color: "#af54c1" },
  access: { label: "Accesibilidad", Icon: Accessibility, color: "#d27a10" },
  nuclear: { label: "Nuclear", Icon: Atom, color: "#8e61eb" },
  hydro: { label: "Hidroeléctrica", Icon: Waves, color: "#148ccf" },
  power: { label: "Otras eléctricas", Icon: Zap, color: "#d07b0f" },
  weather: { label: "Meteorología", Icon: CloudLightning, color: "#2676ed" },
  fire: { label: "Incendios", Icon: Flame, color: "#ed3944" },
  traffic: { label: "Tráfico", Icon: CarFront, color: "#f18a13" },
  quake: { label: "Seísmos", Icon: Activity, color: "#8852df" },
  hospital: { label: "Hospitales", Icon: Hospital, color: "#078d82" },
  fire_station: { label: "Bomberos", Icon: Siren, color: "#e84337" },
  civil: { label: "Protección Civil", Icon: ShieldPlus, color: "#eb8315" },
  theft: { label: "Robos y hurtos", Icon: LockKeyhole, color: "#c64165" },
  security: { label: "Seguridad", Icon: ShieldAlert, color: "#445dd2" },
  disruption: { label: "Cortes", Icon: TrafficCone, color: "#df7816" },
  publicNotice: { label: "Otros avisos", Icon: Megaphone, color: "#0b8b86" },
  police: { label: "Policía", Icon: ShieldCheck, color: "#306adc" },
};
export type Kind = keyof typeof categories;
export const groups = {
  transport: ["rail", "metro", "bus", "access"],
  energy: ["nuclear", "hydro", "power"],
  alerts: ["weather", "fire", "traffic", "quake"],
  services: ["hospital", "fire_station", "civil", "police"],
  news: ["theft", "security", "disruption", "publicNotice"],
} satisfies Record<string, Kind[]>;
export type Mode = keyof typeof groups;
export type Point = { lat: number; lng: number };
export type Zone = Point & { name: string };
export type Entry = Partial<Point> & {
  bulletin?: boolean;
  start?: number;
  updated?: number;
  level?: string;
  kind: Kind;
  id: string;
  title: string;
  place: string;
  source: string;
  url: string;
  description?: string;
  time?: number;
  end?: number;
  priority?: number;
  icon?: string;
  geometry?: Polygon | MultiPolygon;
  km?: number;
};
export type Item = Point & Entry;
export function located(e: Entry): e is Item {
  return Number.isFinite(e.lat) && Number.isFinite(e.lng);
}
export function iconFor(item: Entry) {
  return item.icon === "works"
    ? Construction
    : item.icon === "accident"
      ? TriangleAlert
      : categories[item.kind].Icon;
}
export function within(item: Item, zone: Zone, radius: number) {
  const km = item.geometry
    ? Math.max(0, pointToPolygonDistance([zone.lng, zone.lat], item.geometry))
    : distanceKm(zone, item);
  return km <= radius ? { ...item, km } : null;
}
export function featured(items: Entry[], now: number) {
  const strength = (e: Entry) => (e.time! > now ? -10 : 0) + (e.priority || 0);
  const sorted = items
    .slice()
    .sort((a, b) => strength(b) - strength(a) || b.time! - a.time!);
  const picked = new Set<Kind>();
  const first: Entry[] = [],
    rest: Entry[] = [];
  for (const item of sorted) {
    if (!picked.has(item.kind) && item.time! <= now) {
      first.push(item);
      picked.add(item.kind);
    } else rest.push(item);
  }
  return [...first, ...rest];
}
export function relative(t: number, now: number) {
  const min = Math.round(Math.abs(now - t) / 60000);
  if (!min) return "Ahora";
  const unit =
    min < 60
      ? min + " min"
      : min < 1440
        ? Math.floor(min / 60) + " h"
        : new Date(t).toLocaleDateString("es-ES", {
            day: "numeric",
            month: "short",
            ...(new Date(t).getFullYear() !== new Date(now).getFullYear()
              ? { year: "numeric" }
              : {}),
          });
  return min < 1440 ? (now < t ? "En " : "Hace ") + unit : unit;
}
export function bundle(items: Item[], zoom: number, active?: string) {
  const groups: { x: number; y: number; items: Item[] }[] = [];
  const scale = 256 * 2 ** zoom;
  const gap = zoom < 5.4 ? 74 : zoom < 7 ? 112 : zoom < 10 ? 76 : 49;
  const cells = new Map<string, typeof groups>();
  const order = (i: Item) =>
    i.id === active
      ? 100
      : i.kind === "quake"
        ? 9
        : i.kind === "weather" && i.source === "AEMET"
          ? 8
          : i.kind === "fire"
            ? 7
            : i.priority || 0;
  for (const item of items.slice().sort((a, b) => order(b) - order(a))) {
    const x = (scale * item.lng) / 360,
      y =
        (scale * Math.asinh(Math.tan((item.lat * Math.PI) / 180))) /
        (2 * Math.PI);
    const ix = Math.floor(x / gap),
      iy = Math.floor(y / gap);
    let near,
      dist = gap;
    for (let a = ix - 1; a <= ix + 1; a++)
      for (let b = iy - 1; b <= iy + 1; b++) {
        for (const g of cells.get(a + "," + b) || []) {
          const d = Math.hypot(g.x - x, g.y - y);
          if (
            d < dist &&
            (g.items[0].kind === item.kind || d < Math.min(54, gap))
          ) {
            near = g;
            dist = d;
          }
        }
      }
    if (near) near.items.push(item);
    else {
      const g = { x, y, items: [item] };
      groups.push(g);
      const key = ix + "," + iy;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(g);
    }
  }
  return groups.map((g) => g.items);
}
