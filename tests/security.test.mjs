import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchFeed, readText } from "../server/http.mjs";
import { api } from "../server/api.mjs";

test("El lector limita los bytes recibidos incluso sin cabecera de tamaño", async () => {
  assert.equal(await readText(new Response("año"), 4), "año");
  await assert.rejects(readText(new Response("año"), 3), /demasiado grande/);
});
test("Las fuentes solo siguen redirecciones del mismo origen HTTPS", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url) =>
    url.pathname === "/a"
      ? Response.redirect("https://fuente.test/b")
      : Response.redirect("https://otra.test/"),
  );
  await assert.rejects(fetchFeed("https://fuente.test/a", {}), /no permitido/);
  assert.equal(mock.mock.callCount(), 2);
  await assert.rejects(fetchFeed("http://fuente.test/", {}), /no permitido/);
  assert.equal(mock.mock.callCount(), 2);
});
test("La API rechaza operaciones de escritura y fuentes desconocidas", async () => {
  let status;
  const res = {
    writeHead(code) {
      status = code;
    },
    end() {},
  };
  await api({ method: "POST", url: "/services" }, res);
  assert.equal(status, 405);
  await api({ method: "GET", url: "/no-existe" }, res);
  assert.equal(status, 404);
});
