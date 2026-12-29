import { useState } from "react";
import {
  endpoints,
  expiredSource,
  modeFor,
  reasons,
  type Status,
} from "./data";
import { RefreshCw } from "lucide-react";

const areas: Record<keyof typeof endpoints, string> = {
  aemet: "España · Zonas meteorológicas",
  dgt: "Red DGT · Cobertura parcial en Cataluña y País Vasco",
  ign: "España · Epicentros terrestres",
  viirs1: "España peninsular e islas · Pasadas de NOAA-20",
  viirs2: "España peninsular e islas · Pasadas de NOAA-21",
  canarias1: "Canarias · Pasadas de NOAA-20",
  canarias2: "Canarias · Pasadas de NOAA-21",
  nacional: "España · Policía Nacional",
  guardia: "España · Guardia Civil",
  ertzaintza: "País Vasco",
  proteccion: "España · Protección Civil",
  canarias112: "Canarias",
  alcala: "Alcalá de Henares",
  aesan: "España · Seguridad alimentaria",
  incibe: "España · Seguridad digital",
  renfe: "España · Red de Cercanías",
  metro: "Comunidad de Madrid",
  ligero: "Comunidad de Madrid",
  emt: "Madrid",
  interurbanos: "Comunidad de Madrid",
  cercanias: "Comunidad de Madrid",
  csn: "España · Sucesos nucleares notificados",
  ree: "España · Comunicados sobre la red eléctrica",
  omie: "Zona española · Generación eléctrica",
  services: "España · Directorio orientativo de diciembre de 2026",
};
const stamp = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
function age(time: number, now: number) {
  const min = Math.max(0, Math.floor((now - time) / 60000));
  return min === 0
    ? "menos de 1 min"
    : min < 60
      ? min + " min"
      : min < 1440
        ? Math.floor(min / 60) + " h"
        : Math.floor(min / 1440) + " días";
}

export default function SourceHealth({
  sources,
  now,
  busy,
  refresh,
}: {
  sources: Record<string, Status>;
  now: number;
  busy: boolean;
  refresh: () => void;
}) {
  const [onlyIssues, filter] = useState(false);
  const rows = (Object.keys(endpoints) as (keyof typeof endpoints)[])
    .map((key) => {
      const state = sources[key];
      const stale = state && expiredSource(key, state, now);
      const problem = !!state?.error || !!stale;
      const updated =
        modeFor(key) === "transport" ? state?.events[0]?.updated : undefined;
      const count = state?.events.length;
      const label = !state
        ? "Consultando…"
        : state.error
          ? reasons[state.reason ?? "unknown"]
          : stale
            ? reasons.stale
            : count === 0
              ? "Sin registros"
              : count === 1
                ? "1 registro"
                : count + " registros";
      return { key, state, problem, updated, label };
    })
    .sort((a, b) => Number(b.problem) - Number(a.problem));
  const failed = rows.filter((r) => r.problem).length;
  const ok = rows.filter((r) => r.state && !r.problem).length;
  return (
    <section className="health" aria-label="Estado de las fuentes">
      <div className="health-heading">
        <strong aria-live="polite">
          {ok} de {rows.length} disponibles
        </strong>
        <button onClick={refresh} disabled={busy}>
          <RefreshCw size={15} className={busy ? "spin" : ""} />
          {busy ? "Consultando" : "Actualizar"}
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={onlyIssues}
          onChange={(e) => filter(e.target.checked)}
        />{" "}
        Solo problemas ({failed})
      </label>
      {onlyIssues && !failed && (
        <p>{busy ? "Comprobando fuentes…" : "Sin errores detectados."}</p>
      )}
      {rows
        .filter((r) => !onlyIssues || r.problem)
        .map(({ key, state, problem, updated, label }) => (
          <div key={key} data-source={key} className="health-row">
            <div className="health-heading">
              <strong>{endpoints[key]}</strong>
              <span className={problem ? "problem" : state ? "good" : ""}>
                {label}
              </span>
            </div>
            <div>{areas[key]}</div>
            {state && (
              <>
                <div>
                  Última consulta ·{" "}
                  {state.attempted
                    ? stamp.format(state.attempted)
                    : "Sin fecha"}
                </div>
                <div>
                  Último éxito ·{" "}
                  {state.lastSuccess
                    ? stamp.format(state.lastSuccess)
                    : "Sin constancia"}
                </div>
                {state.lastSuccess && key !== "services" && (
                  <div>
                    {updated ? "Datos del operador" : "Última lectura válida"} ·
                    Hace {age(updated ?? state.lastSuccess, now)}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
    </section>
  );
}
