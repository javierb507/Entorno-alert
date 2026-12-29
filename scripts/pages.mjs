import { appendFile, writeFile, mkdir } from "node:fs/promises";
import { requests } from "../server/api.mjs";

const dir = new URL("../dist-pages/Entorno-alert/data/", import.meta.url);
await mkdir(dir, { recursive: true });
const { services, ...live } = requests;
const snapshot = {};
await Promise.all(
  Object.entries(live).map(async ([name, read]) => {
    try {
      const events = await read();
      snapshot[name] = { checked: Date.now(), events };
      console.log(name, events.length);
    } catch (error) {
      console.warn(name, error.message);
      snapshot[name] = { error: true, events: [] };
    }
  }),
);
const ok = Object.values(snapshot).filter((s) => !s.error).length;
console.log("Fuentes consultadas", ok, "de", Object.keys(live).length);
if (!ok) throw Error("Ninguna fuente disponible. Se cancela la publicación.");
await writeFile(
  new URL("services.json", dir),
  JSON.stringify({ checked: Date.now(), events: await services() }),
);
await writeFile(new URL("snapshot.json", dir), JSON.stringify(snapshot));

// Keep the CI report limited to source names and counts.
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = Object.keys(live).map((name) => {
    const source = snapshot[name];
    return (
      "| " +
      name +
      " | " +
      (source.error ? "Sin datos" : "Consultada") +
      " | " +
      (source.error ? "—" : source.events.length) +
      " |"
    );
  });
  const report = [
    "## Cobertura de la copia estática",
    "",
    ok + " de " + rows.length + " fuentes consultadas correctamente.",
    "",
    "| Fuente | Estado | Registros |",
    "| --- | --- | ---: |",
    ...rows,
    "",
  ];
  await appendFile(process.env.GITHUB_STEP_SUMMARY, report.join("\n"));
}
