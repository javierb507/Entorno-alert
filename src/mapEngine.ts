import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { setOptions, importLibrary } from "@googlemaps/js-api-loader";
import type { Item, Point, Zone } from "./model";

export const ignTiles =
  "https://www.ign.es/wmts/ign-base?service=WMTS&request=GetTile&version=1.0.0&layer=IGNBaseTodo&style=default&format=image/png&TileMatrixSet=GoogleMapsCompatible&TileMatrix={z}&TileRow={y}&TileCol={x}";
function sessionValue(name: string) {
  try {
    return sessionStorage.getItem(name);
  } catch {
    return null;
  }
}
export const key =
  sessionValue("maps-browser-key") ||
  (import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined);
export const useGoogle = !!key && sessionValue("map-provider") !== "ign";
export type Camera = Point & { zoom: number };
export interface Engine {
  view: (camera: Camera) => void;
  zoom: (delta: number) => void;
  satellite: (enabled: boolean) => void;
  pin: (point: Point, node: HTMLElement, top: boolean) => () => void;
  shapes: (zone: Zone | null, km: number, item?: Item) => () => void;
  destroy: () => void;
}
export function leaflet(
  host: HTMLElement,
  changed: (v: Camera, drag?: boolean) => void,
): Engine {
  const map = L.map(host, {
    zoomControl: false,
    zoomSnap: 0,
    zoomDelta: 1,
    minZoom: 4,
    maxZoom: 18,
    attributionControl: false,
    worldCopyJump: true,
    fadeAnimation: false,
  });
  L.control.attribution({ prefix: false }).addTo(map);
  const base = L.tileLayer(ignTiles, {
    className: "ign-base",
    attribution: 'IGN Base · CC BY 4.0 <a href="https://www.ign.es/">© IGN</a>',
  }).addTo(map);
  const satellite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      attribution:
        "Tiles © Esri · Maxar · Earthstar Geographics · GIS User Community",
    },
  );
  let dragged = false;
  map.on("dragstart", () => {
    dragged = true;
  });
  map.on("moveend", () => {
    changed({ ...map.getCenter(), zoom: map.getZoom() }, dragged);
    dragged = false;
  });
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe(host);
  return {
    view: ({ lat, lng, zoom }) =>
      map.setView([lat, lng], zoom, { animate: false }),
    zoom: (delta) => map.setZoom(map.getZoom() + delta),
    satellite: (enabled) => {
      (enabled ? base : satellite).remove();
      (enabled ? satellite : base).addTo(map);
    },
    pin: (point, node, top) => {
      const icon = L.divIcon({
        html: node,
        className: "pin-anchor",
        iconSize: [0, 0],
      });
      const marker = L.marker(point, {
        icon,
        keyboard: false,
        zIndexOffset: top ? 5000 : 0,
        riseOnHover: true,
      }).addTo(map);
      return () => marker.remove();
    },
    shapes: (zone, km, item) => {
      const layer = L.layerGroup().addTo(map);
      if (zone) {
        L.circle(zone, {
          radius: km * 1000,
          color: "#00bcd8",
          weight: 2,
          fillOpacity: 0.1,
          dashArray: "6 6",
          interactive: false,
        }).addTo(layer);
        L.circleMarker(zone, {
          radius: 7,
          color: "white",
          weight: 3,
          fillColor: "#3578fc",
          fillOpacity: 1,
          interactive: false,
        }).addTo(layer);
      }
      if (item?.geometry)
        L.geoJSON(item.geometry, {
          style: { weight: 2, color: "#246fea", fillOpacity: 0.16 },
          interactive: false,
        }).addTo(layer);
      return () => layer.remove();
    },
    destroy: () => {
      resize.disconnect();
      map.remove();
    },
  };
}
export async function googleMap(
  host: HTMLElement,
  changed: (v: Camera, drag?: boolean) => void,
): Promise<Engine> {
  setOptions({ key: key!, language: "es", region: "ES", v: "weekly" });
  const [{ Map, Circle, Polygon }, { AdvancedMarkerElement }] =
    await Promise.all([importLibrary("maps"), importLibrary("marker")]);
  const map = new Map(host, {
    mapId: import.meta.env.VITE_GOOGLE_MAP_ID || "DEMO_MAP_ID",
    disableDefaultUI: true,
    gestureHandling: "greedy",
    isFractionalZoomEnabled: true,
    minZoom: 4,
    maxZoom: 18,
    clickableIcons: false,
  });
  let dragged = false;
  map.addListener("dragstart", () => {
    dragged = true;
  });
  map.addListener("idle", () => {
    const p = map.getCenter();
    if (p) changed({ ...p.toJSON(), zoom: map.getZoom()! }, dragged);
    dragged = false;
  });
  return {
    view: ({ lat, lng, zoom }) =>
      map.moveCamera({ center: { lat, lng }, zoom }),
    zoom: (d) => map.setZoom((map.getZoom() || 6) + d),
    satellite: (b) => map.setMapTypeId(b ? "hybrid" : "roadmap"),
    pin: ({ lat, lng }, node, top) => {
      const m = new AdvancedMarkerElement({
        map,
        position: { lat, lng },
        zIndex: top ? 5000 : undefined,
        anchorLeft: "0%",
        anchorTop: "0%",
      });
      m.append(node);
      return () => {
        m.map = null;
      };
    },
    shapes: (zone, km, item) => {
      const shapes: (google.maps.Circle | google.maps.Polygon)[] = [];
      if (zone) {
        const center = { lat: zone.lat, lng: zone.lng };
        shapes.push(
          new Circle({
            map,
            center,
            radius: km * 1000,
            strokeColor: "#00bcd8",
            strokeWeight: 2,
            fillOpacity: 0.1,
            clickable: false,
          }),
        );
        shapes.push(
          new Circle({
            map,
            center,
            radius: km * 18,
            strokeColor: "white",
            fillColor: "#3474e6",
            fillOpacity: 1,
            clickable: false,
          }),
        );
      }
      const g = item?.geometry;
      if (g)
        for (const poly of g.type === "Polygon"
          ? [g.coordinates]
          : g.coordinates) {
          shapes.push(
            new Polygon({
              map,
              paths: poly.map((ring) =>
                ring.map(([lng, lat]) => ({ lat, lng })),
              ),
              strokeWeight: 2,
              strokeColor: "#246fea",
              fillColor: "#246fea",
              fillOpacity: 0.16,
              clickable: false,
            }),
          );
        }
      return () => shapes.forEach((s) => s.setMap(null));
    },
    destroy: () => {
      google.maps.event.clearInstanceListeners(map);
      host.replaceChildren();
    },
  };
}
