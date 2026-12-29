import test from "node:test";
import assert from "node:assert/strict";
import { classify, inspectSource } from "../server/health.mjs";

test("Un fallo conserva el último éxito sin filtrar el error del proveedor", async () => {
  const empty = await inspectSource(() => []);
  assert.equal(empty.lastSuccess, empty.checked);
  assert.ok(empty.checked);
  const failed = await inspectSource(() => {
    throw new SyntaxError("URL_PRIVADA");
  }, empty.checked);
  assert.equal(failed.reason, "format");
  assert.equal(failed.lastSuccess, empty.checked);
  assert.ok(failed.attempted >= empty.checked);
  assert.doesNotMatch(JSON.stringify(failed), /URL_PRIVADA/);
  const recovered = await inspectSource(() => [{ id: 1 }], failed.lastSuccess);
  assert.equal(recovered.events.length, 1);
  assert.ok(recovered.lastSuccess >= failed.attempted);
  assert.equal((await inspectSource(() => ({}))).reason, "format");
});
test("Distingue errores de conexión, caducidad y acceso", () => {
  for (const [error, expected] of [
    [Error("fetch failed"), "network"],
    [{ code: "ETIMEDOUT" }, "timeout"],
    [{ cause: { code: "CERT_HAS_EXPIRED" } }, "tls"],
    [Error("HTTP 403"), "access"],
    [Error("HTTP 429"), "rate"],
    [Error("HTTP 500"), "http"],
    [Error("Fuente desactualizada"), "stale"],
    [Error("otro"), "unknown"],
  ])
    assert.equal(classify(error), expected);
});
