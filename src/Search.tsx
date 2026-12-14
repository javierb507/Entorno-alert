import { useEffect, useRef, useState } from "react";
import {
  LocateFixed,
  ChevronDown,
  LoaderCircle,
  MapPin,
  Search as Lens,
  X,
  MapPinned,
} from "lucide-react";
import towns from "../data/towns.json";
import type { Zone } from "./model";

function fold(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}
const places = towns.map(([name, province, lat, lng]) => ({
  name: String(name),
  province: String(province),
  lat: Number(lat),
  lng: Number(lng),
  term: fold(String(name)),
}));
export default function Search({
  choose,
  zone,
  locate,
  locating,
  radius,
  changeRadius,
}: {
  choose: (z: Zone | null) => void;
  zone: Zone | null;
  locate: () => void;
  locating: boolean;
  radius: number;
  changeRadius: (value: number) => void;
}) {
  const gps = window.isSecureContext && !!navigator.geolocation;
  const [query, set] = useState(""),
    [open, show] = useState(false),
    [active, mark] = useState(0);
  const term = fold(query);
  const found = term
    ? places
        .filter((p) => p.term.includes(term))
        .sort(
          (a, b) =>
            a.term.indexOf(term) - b.term.indexOf(term) ||
            a.term.length - b.term.length,
        )
    : [];
  const options = term ? found.slice(0, 7) : places.slice(0, 5);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== input.current) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  function pick(z: Zone | null) {
    choose(z);
    show(false);
    set("");
    input.current?.blur();
  }
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
    >
      <Lens size={19} />
      <input
        ref={input}
        aria-label="Buscar municipio"
        placeholder={open ? "Buscar municipio…" : "Ciudad o municipio…"}
        enterKeyHint="search"
        autoComplete="off"
        value={open ? query : zone?.name || ""}
        onFocus={() => {
          show(true);
          mark(0);
          set("");
        }}
        onChange={(e) => {
          set(e.target.value);
          mark(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") input.current?.blur();
          if (e.key === "ArrowDown") {
            e.preventDefault();
            mark(Math.min(active + 1, options.length - 1));
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            mark(Math.max(0, active - 1));
          }
          if (e.key === "Enter" && options[active]) pick(options[active]);
        }}
      />
      {zone || query ? (
        <button aria-label="Borrar ubicación" onClick={() => pick(null)}>
          <X size={18} />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
      {!open &&
        (zone ? (
          <label className="radius">
            <select
              aria-label="Radio de búsqueda"
              value={radius}
              onChange={(e) => changeRadius(Number(e.target.value))}
            >
              {[0.5, 1, 2, 5, 10, 15, 25, 50, 100, 200, 300].map((k) => (
                <option key={k} value={k}>
                  {k < 1 ? "500 m" : k + " km"}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        ) : (
          <button
            className="near"
            aria-label={gps ? "Mi ubicación" : "Elegir zona en el mapa"}
            disabled={locating}
            onClick={locate}
          >
            {locating ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <LocateFixed size={16} />
            )}
            <span>
              {locating ? "Buscando…" : gps ? "Mi ubicación" : "Elegir zona"}
            </span>
          </button>
        ))}
      {open && (
        <div className="results popup" onMouseDown={(e) => e.preventDefault()}>
          {!term && (
            <>
              <button
                onClick={() => {
                  show(false);
                  input.current?.blur();
                  locate();
                }}
              >
                <LocateFixed />
                {gps ? "Usar mi ubicación" : "Elegir zona en el mapa"}
              </button>
              <button onClick={() => pick(null)}>
                <MapPinned />
                Toda España
              </button>
            </>
          )}
          {options.map((p, i) => (
            <button
              key={p.name + p.lat}
              className={i === active ? "highlight" : ""}
              onClick={() => pick(p)}
            >
              <MapPin />
              {p.name} <small>{p.province}</small>
            </button>
          ))}
          {!options.length && <p>No se encontró ese municipio.</p>}
        </div>
      )}
    </div>
  );
}
