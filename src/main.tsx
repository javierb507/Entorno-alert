import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Radio,
  TrainFront,
  Zap,
  Moon,
  Sun,
  Megaphone,
  BellRing,
  Newspaper,
  Bookmark,
  X,
  ArrowUpDown,
  Check,
  ChevronDown,
  Clock3,
  Info,
  Phone,
  MapPin,
  RefreshCw,
  List,
  Map as MapIcon,
  ExternalLink,
  Navigation,
  LayoutGrid,
  Bell,
  Building2,
  TriangleAlert,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import MapView from "./Map";
import Search from "./Search";
import {
  categories,
  groups,
  located,
  type Entry,
  type Mode,
  within,
  iconFor,
  featured,
  relative,
  type Kind,
  type Item,
  type Zone,
} from "./model";
import { useBulletins } from "./useBulletins";
import {
  isSnapshot,
  maxAge,
  useData,
  endpoints,
  channels,
  modeFor,
} from "./data";
import { formatDistance } from "./geo";
import "./style.css";
import "./theme.css";

const clock = (time: number) =>
  new Date(time).toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
const fullDate = (time: number) =>
  new Date(time).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    year: "numeric",
    timeZoneName: "short",
  });
const tabs = {
  alerts: { label: "Alertas", Icon: Bell },
  news: { label: "Comunicados", Icon: Newspaper },
  transport: { label: "Transporte", Icon: TrainFront },
  energy: { label: "Energía", Icon: Zap },
  services: { label: "Servicios", Icon: Building2 },
};
const published = (t: number) =>
  new Date(t).toLocaleDateString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const count = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const mapsLink = (i: Item) =>
  "https://www.google.com/maps/search/?api=1&query=" + i.lat + "," + i.lng;
const directions = (i: Item) =>
  "https://www.google.com/maps/dir/?api=1&destination=" + i.lat + "," + i.lng;
const heading = (i: Entry) =>
  i.title ||
  (
    {
      hospital: "Hospital",
      fire_station: "Parque de bomberos",
      police: "Dependencia policial",
      civil: "Protección Civil",
    } as Record<string, string>
  )[i.kind] ||
  categories[i.kind].label;
function Badge({ item }: { item: Entry }) {
  const { color } = categories[item.kind],
    Icon = iconFor(item);
  return (
    <span
      className="badge"
      style={{
        color: "color-mix(in srgb, " + color + " 68%, var(--tone))",
        backgroundColor: color + "26",
      }}
    >
      <Icon size={23} strokeWidth={2.1} />
    </span>
  );
}
function readSaved() {
  try {
    const values = JSON.parse(localStorage.getItem("saved") || "[]");
    return Array.isArray(values)
      ? values.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}
function App() {
  const { sources, busy, refresh, now } = useData();
  const [mode, tab] = useState<Mode>("alerts");
  const services = mode === "services",
    news = mode === "news",
    transport = mode === "transport",
    energy = mode === "energy";
  const channel =
    mode === "news" || mode === "energy" || mode === "transport" ? mode : null;
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem("entorno-theme") === "light";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const theme = light ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("entorno-theme", theme);
    } catch {}
  }, [light]);
  const [publisher, setPublisher] = useState("");
  const [kind, filter] = useState<Kind | null>(null);
  const [zone, setZone] = useState<Zone | null>(null),
    [radius, setRadius] = useState(25);
  const [selected, select] = useState(""),
    [saved, save] = useState<string[]>(readSaved);
  const [savedOnly, showSaved] = useState(false),
    [sort, sortBy] = useState("Destacadas");
  const [popup, open] = useState(""),
    [toast, notice] = useState(""),
    [reset, update] = useState(0),
    [list, showList] = useState(false);
  const positionRequest = useRef(0);
  const [locating, setLocating] = useState(false);
  const [manual, setManual] = useState(false);
  const [limit, more] = useState(40);
  const [unlocated, setUnlocated] = useState({
    news: false,
    transport: false,
    energy: false,
  });
  const includeUnknown = channel !== null && unlocated[channel];
  const subscriptions = {
    news: useBulletins("news", sources, zone, radius, notice, unlocated.news),
    transport: useBulletins(
      "transport",
      sources,
      zone,
      radius,
      notice,
      unlocated.transport,
    ),
    energy: useBulletins(
      "energy",
      sources,
      zone,
      radius,
      notice,
      unlocated.energy,
    ),
  };
  const notifications = subscriptions[channel ?? "news"];
  function unread(t: Mode) {
    if (t === "alerts" || t === "services") return false;
    const ids = subscriptions[t].fresh;
    return (
      ids.length > 0 &&
      Object.entries(sources).some(
        ([k, r]) =>
          modeFor(k) === t &&
          r.events.some((i) => ids.includes(i.id) && i.end! > now),
      )
    );
  }
  const scroll = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const unavailable = (k: string, s: { error?: boolean; checked?: number }) =>
    s.error ||
    (k !== "services" && !!s.checked && now - s.checked > maxAge) ||
    (modeFor(k) === "transport" &&
      s.checked !== undefined &&
      (sources[k]?.events[0]?.updated ?? now) + maxAge <= now);
  const hasErrors = Object.entries(sources).some(([k, s]) => unavailable(k, s));
  const checked = Math.max(
    ...Object.entries(sources).map(([k, s]) =>
      k === "services" ? 0 : s.checked || 0,
    ),
  );
  const expired = isSnapshot && checked > 0 && now - checked > maxAge;
  const statusLabel = busy
    ? "Actualizando"
    : expired
      ? "Copia caducada"
      : hasErrors
        ? "Datos parciales"
        : isSnapshot
          ? "Datos publicados"
          : "En directo";
  const failed = services
    ? sources.services?.error
    : Object.entries(sources).some(
        ([k, s]) =>
          modeFor(k) === mode &&
          (!publisher || publisher === k) &&
          unavailable(k, s),
      );
  // Share the same distance calculations between the tab totals and the feed.
  const scoped = useMemo(() => {
    const results: Record<string, Entry[]> = {};
    for (const [key, source] of Object.entries(sources)) {
      const directory = key === "services";
      if (source.error || (!directory && now - (source.checked ?? 0) > maxAge))
        continue;
      const events = directory
        ? source.events
        : source.events.filter((i) => i.end! > now);
      results[key] = zone
        ? events.flatMap((item): Entry[] => {
            if (!located(item)) return [item];
            const hit = within(item, zone, radius);
            return hit ? [hit] : [];
          })
        : events;
    }
    return results;
  }, [sources, zone, radius, now]);
  function nearbyBadge(t: Mode) {
    if (!zone) return null;
    const keys = Object.keys(endpoints).filter((k) => modeFor(k) === t);
    const total = keys.reduce(
      (sum, k) => sum + (scoped[k]?.filter(located).length ?? 0),
      0,
    );
    const partial = keys.some((k) => !sources[k] || unavailable(k, sources[k]));
    const title =
      total +
      " resultados en " +
      formatDistance(radius) +
      (partial ? " · Datos parciales" : "");
    return (
      <b className="near-count" title={title} aria-hidden="true">
        {partial && !total ? "…" : count(total) + (partial ? "+" : "")}
      </b>
    );
  }
  const records = useMemo(() => {
    const filtered = Object.entries(scoped).flatMap(([k, items]) =>
      modeFor(k) === mode && (!publisher || publisher === k)
        ? items.filter(
            (i) =>
              (!zone || includeUnknown || located(i)) &&
              (!kind || i.kind === kind) &&
              (!savedOnly || saved.includes(i.id)),
          )
        : [],
    );
    if (sort === "Cercanía" && zone)
      return filtered.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
    if (channel)
      return filtered.sort(
        (a, b) =>
          (sort === "Por fuente"
            ? a.source.localeCompare(b.source, "es")
            : 0) ||
          b.time! - a.time! ||
          a.id.localeCompare(b.id),
      );
    if (services)
      return filtered.sort((a, b) => a.place.localeCompare(b.place, "es"));
    return sort === "Recientes"
      ? filtered.sort(
          (a, b) =>
            Number(a.time! > now) - Number(b.time! > now) ||
            Math.abs(a.time! - now) - Math.abs(b.time! - now),
        )
      : featured(filtered, now);
  }, [
    scoped,
    includeUnknown,
    services,
    mode,
    channel,
    publisher,
    zone,
    sort,
    kind,
    savedOnly,
    saved,
    now,
  ]);
  const points = useMemo(() => records.filter(located), [records]);
  const focus = records.find((i) => i.id === selected);
  useEffect(() => {
    more(40);
    scroll.current?.scrollTo(0, 0);
  }, [mode, publisher, zone, radius, kind, sort, savedOnly, includeUnknown]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => notice(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (popup === "info" || popup === "112") dialog.current?.showModal();
    else dialog.current?.close();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (popup) open("");
        else if (selected && !document.querySelector("dialog[open]"))
          closeDetail();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [popup, selected]);
  function choose(z: Zone | null) {
    positionRequest.current++;
    setLocating(false);
    setManual(false);
    setZone(z);
    select("");
    update((n) => n + 1);
    showList(false);
    open("");
    showSaved(false);
    if (z?.name === "Canarias") setRadius(300);
    else if (zone?.name === "Canarias") setRadius(25);
    sortBy(
      z
        ? "Cercanía"
        : services
          ? "Municipio"
          : channel
            ? "Recientes"
            : "Destacadas",
    );
  }
  function locate() {
    if (locating) return;
    const request = ++positionRequest.current;
    function manualPosition(reason: string) {
      if (request !== positionRequest.current) return;
      setLocating(false);
      select("");
      showList(false);
      setManual(true);
      notice(reason + " Mueve el mapa o busca un municipio.");
    }
    if (!window.isSecureContext || !navigator.geolocation) {
      manualPosition("El GPS necesita HTTPS y permiso de ubicación.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== positionRequest.current) return;
        choose({
          name: "Mi ubicación",
          lat: coords.latitude,
          lng: coords.longitude,
        });
        notice(
          "Precisión estimada de la ubicación · " +
            formatDistance(coords.accuracy / 1000),
        );
      },
      (error) =>
        manualPosition(
          error.code === 1
            ? "Permiso de ubicación denegado."
            : "No se pudo obtener tu ubicación.",
        ),
      { timeout: 15000, enableHighAccuracy: true, maximumAge: 30000 },
    );
  }
  function switchTab(next: Mode) {
    setPublisher("");
    tab(next);
    filter(null);
    select("");
    showSaved(false);
    open("");
    sortBy(
      zone
        ? "Cercanía"
        : next === "services"
          ? "Municipio"
          : next !== "alerts"
            ? "Recientes"
            : "Destacadas",
    );
    update((n) => n + 1);
  }
  function pick(item: Entry) {
    if (channel) notifications.read(item.id);
    if (!located(item)) update((n) => n + 1);
    select(item.id);
    showList(false);
    open("");
  }
  function bookmark(id: string) {
    const yes = saved.includes(id);
    const value = yes ? saved.filter((i) => i !== id) : [...saved, id];
    save(value);
    try {
      localStorage.setItem("saved", JSON.stringify(value));
    } catch {
      notice("Guardado solo durante esta sesión.");
    }
  }
  function closeDetail() {
    select("");
    update((n) => n + 1);
  }
  const labels = services
    ? ["Municipio"]
    : channel
      ? ["Recientes", "Por fuente"]
      : ["Destacadas", "Recientes"];
  if (zone) labels.push("Cercanía");
  const link = (
    <button className="info" onClick={() => open("info")}>
      <Info size={16} />
      Fuentes y cobertura
    </button>
  );
  return (
    <div
      className="app"
      onClick={(e) => {
        if (popup === "sort" && !(e.target as Element).closest(".sorting"))
          open("");
      }}
    >
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: "absolute" }}
      >
        <defs>
          <filter id="night" colorInterpolationFilters="sRGB">
            <feColorMatrix values=".59 -.34 -.99 0 .78   .40 .01 -1.14 0 .89   .36 .05 -1.08 0 .93   0 0 0 1 0" />
          </filter>
        </defs>
      </svg>
      <header className="bar">
        <button
          aria-label="Entorno-alert, inicio"
          className="logo"
          onClick={() => {
            choose(null);
            switchTab("alerts");
          }}
        >
          <img src={import.meta.env.BASE_URL + "brand/mark.svg"} alt="" />
          Entorno<b>-</b>
          <span>alert</span>
        </button>
        <Search
          choose={choose}
          zone={zone}
          locate={locate}
          locating={locating}
          radius={radius}
          changeRadius={(value) => {
            setRadius(value);
            select("");
            setManual(false);
            update((n) => n + 1);
          }}
        />
        <div className="actions">
          <button
            title={statusLabel}
            className={"status " + (hasErrors ? "partial" : "")}
            onClick={() => open("info")}
          >
            <span>
              <i />
              {statusLabel}
            </span>
            {checked > 0 && (
              <small>
                {isSnapshot
                  ? fullDate(checked)
                  : "Actualizado a las " + clock(checked)}
              </small>
            )}
          </button>
          <button
            className="refresh"
            title="Actualizar datos"
            aria-label="Actualizar datos"
            onClick={refresh}
            disabled={busy}
          >
            <RefreshCw size={18} className={busy ? "spin" : ""} />
          </button>
          <button
            className="refresh theme"
            title={light ? "Modo oscuro" : "Modo claro"}
            aria-label={light ? "Modo oscuro" : "Modo claro"}
            onClick={() => setLight(!light)}
          >
            {light ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <span className="divider" />
          <button className="emergency" onClick={() => open("112")}>
            <Phone size={18} fill="currentColor" />
            112
          </button>
        </div>
      </header>
      <main>
        <aside className={list ? "shown" : ""}>
          <nav className="tabs">
            {(Object.keys(tabs) as Mode[]).map((t) => {
              const { Icon, label } = tabs[t];
              return (
                <button
                  key={t}
                  aria-pressed={mode === t}
                  onClick={() => switchTab(t)}
                >
                  <span className="section-icon">
                    <Icon />
                    {nearbyBadge(t)}
                  </span>
                  {label}
                  {unread(t) && <i className="unread" />}
                </button>
              );
            })}
          </nav>
          <div className="summary">
            <div className="line">
              <h1>
                {savedOnly
                  ? "Guardados"
                  : services
                    ? "Servicios de emergencia"
                    : news
                      ? "Comunicados oficiales"
                      : transport
                        ? "Transporte público"
                        : energy
                          ? "Avisos de energía"
                          : "Avisos e incidencias"}
              </h1>
              <span className="count">{count(records.length)}</span>
              <button
                title="Solo guardados"
                aria-label="Solo guardados"
                aria-pressed={savedOnly}
                className="saved-toggle"
                onClick={() => {
                  showSaved(!savedOnly);
                  closeDetail();
                }}
              >
                <Bookmark
                  size={18}
                  fill={savedOnly ? "currentColor" : "none"}
                />
              </button>
            </div>
            <div className="line sub">
              <span>
                <MapPin size={15} />
                {zone ? "Radio de " + formatDistance(radius) : "Toda España"}
              </span>
              <div className="sorting">
                <button onClick={() => open(popup === "sort" ? "" : "sort")}>
                  <ArrowUpDown size={14} />
                  {sort}
                  <ChevronDown size={14} />
                </button>
                {popup === "sort" && (
                  <div className="popup sort">
                    {labels.map((l) => (
                      <button
                        key={l}
                        onClick={() => {
                          sortBy(l);
                          open("");
                        }}
                      >
                        {l}
                        {l === sort && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {channel && (
              <>
                <div className="publisher">
                  <select
                    aria-label="Organismo emisor"
                    value={publisher}
                    onChange={(e) => {
                      setPublisher(e.target.value);
                      closeDetail();
                    }}
                  >
                    <option value="">Todas las fuentes</option>
                    {Object.entries(channels[channel]).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={notifications.toggle}
                    aria-pressed={notifications.enabled}
                    title="Avisos de todas las fuentes de esta sección en la zona mientras esta pestaña esté abierta"
                  >
                    <BellRing size={15} />
                    {notifications.enabled ? "Avisos activos" : "Avisarme"}
                  </button>
                </div>
                <select
                  className="mobile-topic"
                  aria-label={news ? "Tipo de comunicado" : "Tipo de aviso"}
                  value={kind || ""}
                  onChange={(e) => {
                    filter((e.target.value as Kind) || null);
                    closeDetail();
                  }}
                >
                  <option value="">Todos los temas</option>
                  {groups[channel].map((k) => (
                    <option key={k} value={k}>
                      {categories[k].label}
                    </option>
                  ))}
                </select>
                <div className="bulletin-help">
                  {news
                    ? "Publicaciones de los últimos 30 días. Pueden referirse a hechos ya resueltos."
                    : transport
                      ? "Cercanías de Renfe y niveles de la red de Madrid. Abre cada ficha para ver los avisos."
                      : "Sucesos del CSN, comunicados de Red Eléctrica y paradas de generación. No implican necesariamente cortes ni emergencias."}
                  {zone ? (
                    <label className="with-unlocated">
                      <input
                        type="checkbox"
                        checked={includeUnknown}
                        onChange={(e) => {
                          setUnlocated({
                            ...unlocated,
                            [channel]: e.target.checked,
                          });
                          closeDetail();
                        }}
                      />
                      Incluir avisos sin ubicación de toda España
                    </label>
                  ) : (
                    <span>
                      {points.length} de {records.length} con ubicación en el
                      mapa.
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="feed" ref={scroll}>
            {isSnapshot && (
              <button className="snapshot-note" onClick={() => open("info")}>
                {checked > 0
                  ? (expired ? "Copia caducada · " : "Copia · ") +
                    fullDate(checked)
                  : busy
                    ? "Consultando copia…"
                    : "Copia no disponible"}
              </button>
            )}
            {failed && (
              <button className="warn" onClick={() => open("info")}>
                <TriangleAlert size={16} />
                Faltan datos de alguna fuente. Ver estado
              </button>
            )}
            {records.slice(0, limit).map((item) => {
              const { color, label } = categories[item.kind];
              return (
                <div
                  key={item.id}
                  className={"row " + (item.id === selected ? "selected" : "")}
                >
                  <button className="entry" onClick={() => pick(item)}>
                    <Badge item={item} />
                    <span className="copy">
                      <span
                        className="category"
                        style={{
                          color:
                            "color-mix(in srgb, " +
                            color +
                            " 68%, var(--tone))",
                        }}
                      >
                        {item.source === "NASA FIRMS" ? "Foco térmico" : label}
                        {channel && notifications.fresh.includes(item.id) && (
                          <b className="new">Nuevo</b>
                        )}
                      </span>
                      <strong>
                        {item.level && (
                          <i className="level" data-level={item.level} />
                        )}
                        {heading(item)}
                      </strong>
                      {item.level && (
                        <span className="status-description">
                          {item.description}
                        </span>
                      )}
                      {item.start && (
                        <span className="period">
                          {item.start > now ? "Prevista" : "En curso"} ·{" "}
                          {fullDate(item.start)}
                        </span>
                      )}
                      {zone && !located(item) && (
                        <span className="period">
                          Sin ubicación · Fuera del filtro de radio
                        </span>
                      )}
                      <span className="place">
                        {located(item) ? <MapPin /> : <Megaphone />}
                        {item.place}
                      </span>
                      <span className="meta">
                        {item.time && (
                          <>
                            <Clock3 />
                            {item.bulletin
                              ? published(item.time)
                              : relative(item.time, now)}
                            <b>·</b>
                          </>
                        )}
                        {item.source}
                        {item.km !== undefined && (
                          <>
                            <b>·</b>
                            {formatDistance(item.km)}
                          </>
                        )}
                      </span>
                    </span>
                  </button>
                  <button
                    className="bookmark"
                    aria-label={
                      saved.includes(item.id)
                        ? "Quitar de guardados"
                        : "Guardar"
                    }
                    aria-pressed={saved.includes(item.id)}
                    onClick={() => bookmark(item.id)}
                  >
                    <Bookmark
                      size={17}
                      fill={saved.includes(item.id) ? "currentColor" : "none"}
                    />
                  </button>
                </div>
              );
            })}
            {records.length > limit && (
              <button className="more" onClick={() => more(limit + 40)}>
                Mostrar más <ChevronDown size={16} />
              </button>
            )}
            {!records.length && (
              <div className="empty">
                {busy ? (
                  <RefreshCw className="spin" />
                ) : savedOnly ? (
                  <Bookmark />
                ) : (
                  <Radio />
                )}
                <strong>
                  {busy
                    ? "Consultando fuentes…"
                    : savedOnly
                      ? "Sin guardados para esta selección"
                      : "Sin resultados disponibles"}
                </strong>
                {!busy && (
                  <>
                    <p>
                      {savedOnly
                        ? "Usa el marcador de una ficha para guardarla."
                        : "Prueba otra zona o categoría. Puede haber incidencias sin publicar."}
                    </p>
                    <button
                      onClick={() => {
                        filter(null);
                        choose(null);
                      }}
                    >
                      Ver toda España
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <footer>
            {link}
            <span>·</span>
            <button onClick={() => open("112")}>Emergencias 112</button>
          </footer>
        </aside>
        <section className="map">
          <MapView
            items={points}
            zone={zone}
            radius={radius}
            focus={focus && located(focus) ? focus : undefined}
            select={pick}
            choose={choose}
            locate={locate}
            manual={manual}
            reset={reset}
            notice={notice}
          />
          {isSnapshot &&
            !services &&
            !focus &&
            !busy &&
            (expired || !checked) && (
              <div className="snapshot-warning" role="status">
                Sin avisos recientes ·{" "}
                {expired ? "Copia caducada" : "Copia no disponible"}
              </div>
            )}
          <div className="filters">
            {[null, ...groups[mode]].map((k) => {
              const { Icon, color, label } = k
                ? categories[k]
                : {
                    Icon: LayoutGrid,
                    color: "var(--active)",
                    label: services || channel ? "Todos" : "Todas",
                  };
              return (
                <button
                  key={k || "all"}
                  aria-pressed={kind === k}
                  style={kind === k ? { backgroundColor: color } : undefined}
                  onClick={() => {
                    filter(kind === k ? null : k);
                    if (focus) closeDetail();
                  }}
                >
                  <Icon
                    size={18}
                    color={
                      kind === k
                        ? "currentColor"
                        : "color-mix(in srgb, " + color + " 74%, var(--tone))"
                    }
                    strokeWidth={2.3}
                  />
                  {label}
                </button>
              );
            })}
          </div>
          {channel &&
            !focus &&
            !list &&
            records.length > 0 &&
            !points.length && (
              <div className="no-points">
                Sin ubicación en el mapa · Consulta la lista
              </div>
            )}
          {focus && (
            <article
              className={"detail popup" + (channel ? " news-detail" : "")}
            >
              <header>
                <Badge item={focus} />
                <div>
                  <small>
                    {focus.source}{" "}
                    {focus.time && !focus.bulletin
                      ? "· " + relative(focus.time, now)
                      : ""}
                  </small>
                  <h2>{heading(focus)}</h2>
                </div>
                <button
                  aria-label="Guardar ficha"
                  onClick={() => bookmark(focus.id)}
                >
                  <Bookmark
                    fill={saved.includes(focus.id) ? "currentColor" : "none"}
                  />
                </button>
                <button aria-label="Cerrar ficha" onClick={closeDetail}>
                  <X />
                </button>
              </header>
              <span className="place">
                {located(focus) ? <MapPin /> : <Megaphone />}
                {focus.place}{" "}
                {focus.km !== undefined && "· " + formatDistance(focus.km)}
              </span>
              {focus.time && (
                <p>
                  {focus.bulletin
                    ? "Publicado el " + published(focus.time)
                    : (focus.level
                        ? "Estado a fecha de "
                        : focus.start
                          ? "Publicado el "
                          : transport
                            ? "Inicio del aviso · "
                            : "") + fullDate(focus.time)}
                  {focus.start && focus.end && (
                    <>
                      <br />
                      {focus.start > now ? "Prevista" : "En curso"} ·{" "}
                      {fullDate(focus.start)} – {fullDate(focus.end)}
                    </>
                  )}
                  {focus.updated && !focus.level && (
                    <>
                      <br />
                      Datos de Renfe · {fullDate(focus.updated)}
                    </>
                  )}
                  {focus.geometry && focus.end
                    ? " – " + fullDate(focus.end)
                    : ""}
                </p>
              )}
              {focus.bulletin && (
                <p className="bulletin-help">
                  Comunicado oficial. La fecha corresponde a la publicación y el
                  incidente puede haber finalizado.
                </p>
              )}
              <p>
                {transport && focus.description === focus.title
                  ? "Consulta el aviso original en la fuente."
                  : focus.description ||
                    "Ubicación orientativa. Confirma los servicios disponibles antes de desplazarte."}
              </p>
              <div className="links">
                <a href={focus.url} target="_blank" rel="noreferrer">
                  Ver fuente <ExternalLink size={14} />
                </a>
                {located(focus) && (
                  <a
                    href={services ? directions(focus) : mapsLink(focus)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Navigation size={15} />
                    {services
                      ? "Cómo llegar"
                      : news
                        ? "Ver municipio"
                        : "Google Maps"}
                  </a>
                )}
              </div>
            </article>
          )}
        </section>
        {!focus && (
          <div className="mobile-nav">
            <button onClick={() => showList(!list)}>
              {list ? <MapIcon /> : <List />}
              {list ? "Mapa" : "Lista"} · {count(records.length)}
            </button>
            {!list &&
              (Object.keys(tabs) as Mode[])
                .filter((t) => t !== mode)
                .map((t) => {
                  const { label, Icon } = tabs[t];
                  return (
                    <button
                      key={t}
                      aria-label={label}
                      onClick={() => {
                        switchTab(t);
                        showList(t !== "alerts" && t !== "services");
                      }}
                    >
                      <span className="section-icon">
                        <Icon />
                        {nearbyBadge(t)}
                      </span>
                      {t === "news" ? "Notas" : label}
                      {unread(t) && " •"}
                    </button>
                  );
                })}
          </div>
        )}
      </main>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      <dialog
        ref={dialog}
        onCancel={() => open("")}
        onClick={(e) => {
          if (e.target === dialog.current) open("");
        }}
      >
        <div>
          <header>
            <h2>
              {popup === "112" ? "Emergencias 112" : "Fuentes y cobertura"}
            </h2>
            <button aria-label="Cerrar" onClick={() => open("")}>
              <X />
            </button>
          </header>
          {popup === "112" ? (
            <>
              <p>
                Si necesitas ayuda urgente en España, llama al 112. Indica dónde
                estás y qué ha ocurrido.
              </p>
              <a className="emergency" href="tel:112">
                <Phone size={18} />
                Llamar al 112
              </a>
            </>
          ) : (
            <>
              <p>
                {isSnapshot
                  ? "Esta versión comprueba cada 3 minutos si se ha publicado otra copia. Los avisos se ocultan a los 10 minutos de su consulta en origen."
                  : "Consulta automática cada 3 minutos."}{" "}
                Los datos pueden llegar con retraso. La ausencia de avisos no
                garantiza que la zona sea segura.
              </p>
              <p>
                Comunicados incluye seguridad ciudadana, ciberseguridad y
                alertas alimentarias. La cobertura es parcial. Los marcadores
                señalan los municipios mencionados de forma orientativa.
              </p>
              <p>
                «Avisarme» se activa por sección y abarca todas sus fuentes y
                temas mientras la pestaña esté abierta. Al buscar por radio
                puedes incluir los avisos sin ubicación de todo el país. Esta
                opción se aplica tanto a la lista como a las notificaciones de
                la sección.
              </p>
              <p>
                Renfe cubre avisos de Cercanías. Los niveles del CRTM
                corresponden a Madrid. La energía incluye sucesos y notas de los
                últimos 30 días y avisos de generación en curso o previstos en
                24 horas del canal reciente de OMIE. La cobertura no es
                exhaustiva.
              </p>
              {Object.entries(endpoints).map(([k, name]) => (
                <div className="source" key={k}>
                  {name}
                  <small>
                    {sources[k] && unavailable(k, sources[k])
                      ? "No disponible"
                      : sources[k]?.checked
                        ? "Consultado · " + clock(sources[k].checked!)
                        : "Consultando…"}
                  </small>
                </div>
              ))}
              <p>
                © AEMET proporciona avisos vigentes y previstos en 24 horas. La
                DGT cubre tramos de carretera, con cobertura limitada en
                Cataluña y País Vasco. El IGN y NASA FIRMS muestran registros de
                las últimas 24 horas. Un foco de calor no confirma un incendio.
              </p>
              <p>
                Los grupos de una categoría indican el total. El signo + indica
                otros puntos cercanos de varias categorías. Amplía el mapa para
                separarlos. Las distancias son en línea recta.
              </p>
              <p>
                Directorio orientativo de{" "}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap
                </a>{" "}
                vía Geofabrik (diciembre de 2026). Municipios de{" "}
                <a
                  href="https://www.geonames.org/"
                  target="_blank"
                  rel="noreferrer"
                >
                  GeoNames
                </a>
                . Puede haber omisiones. Los guardados solo se muestran mientras
                sigan publicados.
              </p>
              <strong>En caso de emergencia, llama al 112.</strong>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
