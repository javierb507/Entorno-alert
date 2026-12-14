import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Plus,
  Minus,
  Layers,
  LocateFixed,
  Maximize,
  Minimize,
  Search,
  MapPinned,
  ArrowUpRight,
  X,
  Map as MapIcon,
  Satellite,
  Check,
} from "lucide-react";
import L from "leaflet";
import { bundle, categories, iconFor, type Item, type Zone } from "./model";
import {
  googleMap,
  leaflet,
  ignTiles,
  key,
  useGoogle,
  type Camera,
  type Engine,
} from "./mapEngine";

function Marker({
  engine,
  group,
  selected,
  onPick,
}: {
  engine: Engine;
  group: Item[];
  selected: boolean;
  onPick: () => void;
}) {
  const item = group[0],
    { color } = categories[item.kind],
    Icon = iconFor(item);
  const [node] = useState(() => document.createElement("div"));
  useLayoutEffect(
    () => engine.pin(item, node, selected),
    [item, engine, node, selected],
  );
  const count = group.length;
  const summary = new Map<string, number>();
  for (const i of group) {
    const label =
      i.source === "NASA FIRMS" ? "Focos térmicos" : categories[i.kind].label;
    summary.set(label, 1 + (summary.get(label) || 0));
  }
  const title =
    count === 1 || selected
      ? item.title || categories[item.kind].label
      : count +
        " puntos cercanos · " +
        [...summary].map(([label, n]) => label + " " + n).join(" · ") +
        " · Ampliar zona";
  return createPortal(
    <button
      className={"pin " + (selected ? "chosen" : "")}
      style={{ backgroundColor: color }}
      aria-label={title}
      title={title}
      onClick={onPick}
    >
      <Icon size={21} strokeWidth={2.25} />
      {count > 1 && !selected && (
        <span>
          {summary.size > 1 ? "+" : ""}
          {summary.size > 1 ? count - 1 : count}
        </span>
      )}
    </button>,
    node,
  );
}

function Islands({ open, count }: { open: () => void; count: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const m = L.map(ref.current!, {
      attributionControl: false,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      keyboard: false,
      touchZoom: false,
      zoomSnap: 0,
    }).setView([28.45, -15.58], 5.35);
    L.tileLayer(ignTiles, { className: "ign-base" }).addTo(m);
    return () => {
      m.remove();
    };
  }, []);
  return (
    <button className="islands" onClick={open} aria-label="Ver Canarias">
      <span ref={ref} className="mini" />
      <span>
        Canarias {count > 0 && <b>{count}</b>}
        <ArrowUpRight size={14} />
      </span>
    </button>
  );
}

type Props = {
  items: Item[];
  zone: Zone | null;
  radius: number;
  focus?: Item;
  select: (i: Item) => void;
  choose: (z: Zone | null) => void;
  manual: boolean;
  locate: () => void;
  reset: number;
  notice: (msg: string) => void;
};
export default function MapView({
  items,
  zone,
  radius,
  focus,
  select,
  choose,
  locate,
  manual,
  reset,
  notice,
}: Props) {
  const settings = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine>();
  const [camera, setCamera] = useState<Camera>({ lat: 40, lng: -3, zoom: 6 });
  const [drag, setDrag] = useState(false),
    [layers, setLayers] = useState(false),
    [sat, setSat] = useState(false);
  const [fallback, setFallback] = useState(!useGoogle),
    [full, setFull] = useState(false),
    [stack, setStack] = useState<Item[]>([]);
  useEffect(() => {
    const el = host.current!;
    let disposed = false,
      map: Engine | undefined;
    const changed = (v: Camera, dragged = false) => {
      setCamera(v);
      if (dragged) setDrag(true);
    };
    const init = (m: Engine) => {
      if (disposed) m.destroy();
      else {
        map = m;
        setEngine(m);
      }
    };
    const failed = () => {
      if (!disposed) {
        notice(
          "Google Maps no está disponible. Se muestra el mapa alternativo.",
        );
        setFallback(true);
      }
    };
    if (fallback) init(leaflet(el, changed));
    else {
      const target = document.createElement("div");
      target.className = "google";
      el.append(target);
      Object.assign(window, { gm_authFailure: failed });
      const timeout = setTimeout(failed, 15000);
      googleMap(target, changed)
        .then(init, failed)
        .finally(() => clearTimeout(timeout));
    }
    return () => {
      disposed = true;
      map?.destroy();
      el.replaceChildren();
      setEngine(undefined);
    };
  }, [fallback]);
  const viewHome = () => {
    const { clientWidth: w, clientHeight: h } = host.current!;
    const zoom = Math.log2(
      (Math.min(
        w / (zone ? radius * 2.6 : 1350),
        Math.max(150, h - 80) / (zone ? radius * 2.6 : 1160),
      ) *
        156543 *
        Math.cos(((zone?.lat ?? 40) * Math.PI) / 180)) /
        1000,
    );
    engine?.view({
      lat: zone?.lat ?? 39.98,
      lng: zone?.lng ?? -3.05,
      zoom: Math.min(16, zoom),
    });
    setDrag(false);
    setStack([]);
  };
  useEffect(() => {
    setStack([]);
  }, [items, focus?.id]);
  useEffect(viewHome, [engine, zone, radius, reset]);
  useEffect(() => {
    if (!engine || !focus) return;
    const zoom = focus.geometry
      ? 8
      : focus.bulletin
        ? 10
        : focus.time
          ? 11
          : 15;
    const offset =
      (((host.current!.clientHeight < 520 ? 95 : 125) * 360) /
        256 /
        2 ** zoom) *
      Math.cos((focus.lat * Math.PI) / 180);
    engine.view({ lat: focus.lat - offset, lng: focus.lng, zoom });
    setDrag(false);
  }, [engine, focus?.id]);
  useEffect(
    () => engine?.shapes(zone, radius, focus),
    [engine, zone, radius, focus],
  );
  useEffect(() => engine?.satellite(sat), [engine, sat]);
  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const groups = useMemo(
    () => bundle(items, camera.zoom, focus?.id),
    [items, camera.zoom, focus?.id],
  );
  const visible = groups.filter(
    ([p]) =>
      Math.abs(p.lng - camera.lng) * 2 ** camera.zoom <
        ((host.current?.clientWidth || 1200) + 400) * 0.8 &&
      Math.abs(p.lat - camera.lat) * 2 ** camera.zoom <
        ((host.current?.clientHeight || 900) + 400) * 0.8,
  );
  const islands = items.filter((i) => i.lat < 30).length;
  function pick(group: Item[]) {
    const [i] = group;
    if (group.length === 1 || i.id === focus?.id) {
      select(i);
      return;
    }
    if (
      camera.zoom >= 16 ||
      group.every(
        (x) => Math.abs(x.lat - i.lat) + Math.abs(x.lng - i.lng) < 0.0001,
      )
    ) {
      setStack(group);
      return;
    }
    engine?.view({
      lat: i.lat,
      lng: i.lng,
      zoom: Math.min(17, camera.zoom + 2),
    });
    setDrag(true);
  }
  return (
    <>
      <div
        className="map-host"
        ref={host}
        aria-label="Mapa interactivo de España"
      />
      <dialog ref={settings} className="settings">
        <div>
          <header>
            <h2>Google Maps</h2>
            <button
              aria-label="Cerrar configuración"
              onClick={() => settings.current?.close()}
            >
              <X />
            </button>
          </header>
          <p>
            Mapa actual ·{" "}
            {fallback ? "Instituto Geográfico Nacional" : "Google Maps"}
          </p>
          {window.isSecureContext ? (
            <>
              {" "}
              <p>
                Para activar Google Maps, habilita Maps JavaScript API y la
                facturación. Restringe tu clave de navegador a esta API y a{" "}
                <strong>{location.origin}</strong>.
              </p>
              <a
                href="https://developers.google.com/maps/documentation/javascript/get-api-key?hl=es"
                rel="noreferrer"
                target="_blank"
              >
                Cómo obtener una clave <ArrowUpRight size={14} />
              </a>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = String(
                    new FormData(e.currentTarget).get("browser-key"),
                  ).trim();
                  try {
                    if (value)
                      sessionStorage.setItem("maps-browser-key", value);
                    sessionStorage.setItem("map-provider", "google");
                  } catch {
                    settings.current?.close();
                    notice(
                      "El navegador ha bloqueado el almacenamiento de sesión.",
                    );
                    return;
                  }
                  location.reload();
                }}
              >
                <label>
                  Clave de navegador
                  <input
                    type="password"
                    autoComplete="off"
                    name="browser-key"
                    required={!key}
                    placeholder={
                      key ? "Clave configurada" : "Introduce tu clave"
                    }
                    minLength={20}
                    pattern="[^\s]+"
                  />
                </label>
                <p>
                  Esta clave queda en la pestaña durante la sesión. Al cambiar
                  de mapa se recarga la aplicación.
                </p>
                <button type="submit">Activar Google Maps</button>
                {key && (
                  <button
                    type="button"
                    onClick={() => {
                      sessionStorage.removeItem("maps-browser-key");
                      sessionStorage.setItem("map-provider", "ign");
                      location.reload();
                    }}
                  >
                    Usar IGN y olvidar clave de sesión
                  </button>
                )}
              </form>
            </>
          ) : (
            <p>
              Para introducir una clave de Google Maps abre la aplicación
              mediante HTTPS o en localhost. Puedes seguir utilizando el mapa
              del IGN.
            </p>
          )}
        </div>
      </dialog>
      {engine &&
        visible.map((g) => (
          <Marker
            key={g[0].id}
            group={g}
            engine={engine}
            selected={focus?.id === g[0].id}
            onPick={() => pick(g)}
          />
        ))}
      <div className="map-tools">
        <button
          className="float"
          aria-label="Capas del mapa"
          title="Capas del mapa"
          onClick={() => setLayers(!layers)}
        >
          <Layers />
        </button>
        {document.fullscreenEnabled && (
          <button
            className="float desktop"
            title="Pantalla completa"
            aria-label="Pantalla completa"
            onClick={() =>
              full
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen()
            }
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        )}
        {layers && (
          <div className="layer-menu popup">
            {["Mapa", "Satélite"].map((name, i) => (
              <button
                onClick={() => {
                  setSat(!!i);
                  setLayers(false);
                }}
                key={name}
              >
                {i ? <Satellite /> : <MapIcon />}
                {name}
                {sat === !!i && <Check size={16} />}
              </button>
            ))}
            <button
              onClick={() => {
                choose(null);
                setLayers(false);
              }}
            >
              <MapPinned />
              Toda España
            </button>
            <button
              onClick={() => {
                settings.current?.showModal();
                setLayers(false);
              }}
            >
              <Layers />
              Google Maps{!fallback && <Check size={16} />}
            </button>
          </div>
        )}
      </div>
      <div className="map-bottom">
        <button
          className="float"
          title={
            window.isSecureContext ? "Actualizar mi ubicación" : "Elegir zona"
          }
          aria-label={
            window.isSecureContext
              ? "Actualizar mi ubicación"
              : "Cambiar zona en el mapa"
          }
          onClick={locate}
        >
          <LocateFixed />
        </button>
        <div className="zoom">
          <button
            title="Acercar"
            aria-label="Acercar"
            onClick={() => engine?.zoom(1)}
          >
            <Plus />
          </button>
          <button
            title="Alejar"
            aria-label="Alejar"
            onClick={() => engine?.zoom(-1)}
          >
            <Minus />
          </button>
        </div>
      </div>
      {(drag || manual) && !focus && (
        <>
          <span className="target-center" aria-hidden="true" />
          <button
            className="search-here float"
            onClick={() =>
              choose({
                lat: camera.lat,
                lng: camera.lng,
                name: "Centro del mapa",
              })
            }
          >
            <Search size={16} /> Buscar en esta zona
          </button>
        </>
      )}
      {!focus && !zone && camera.zoom < 7 && fallback && (
        <Islands
          count={islands}
          open={() => choose({ name: "Canarias", lat: 28.45, lng: -15.58 })}
        />
      )}
      {!focus && (zone || camera.zoom >= 7 || !fallback) && (
        <button className="home float" onClick={() => choose(null)}>
          <MapPinned size={17} />
          Toda España
        </button>
      )}
      {stack.length > 0 && (
        <section className="stack popup">
          <header>
            <b>{stack.length} puntos cercanos</b>
            <button aria-label="Cerrar puntos" onClick={() => setStack([])}>
              <X />
            </button>
          </header>
          {stack.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                select(item);
                setStack([]);
              }}
            >
              {item.title}
              <small>{item.place}</small>
            </button>
          ))}
        </section>
      )}
    </>
  );
}
