// Guía de bienvenida (src/lib/guia.ts): cada pantalla del menú tiene su explicación, cada rol ve solo lo suyo y los
// textos cumplen el estilo del sistema (voz impersonal, sin comillas angulares).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ETAPAS, GENERALES, pasosDeLaGuia, SECCIONES, seccionesDeAyuda } from "../src/lib/guia.ts";

// Los enlaces del menú, leídos del archivo real: [href, etiqueta, roles].
const menu = readFileSync(new URL("../src/components/menu.tsx", import.meta.url), "utf8");
const enlaces = [...menu.matchAll(/\{ href: "([^"]+)", etiqueta: "([^"]+)"([^}]*)\}/g)].map((m) => {
  const roles = m[3].match(/roles: (ADMIN|\[[^\]]*\])/)?.[1];
  return {
    href: m[1],
    etiqueta: m[2],
    roles: roles === "ADMIN" ? ["administrador"] : roles ? JSON.parse(roles) : ["administrador", "contador", "auxiliar"],
  };
});
// /verificacion y /privacidad son del pie del menú, no de la lista principal.
const principales = enlaces.filter((e) => e.href !== "/verificacion" && e.href !== "/privacidad");
const visibles = (rol) => principales.filter((e) => e.roles.includes(rol));

test("cada pantalla del menú tiene su explicación, su ilustración y al menos una pregunta en la ayuda", () => {
  assert.ok(principales.length >= 12, "se leyó el menú");
  for (const e of principales) {
    const s = SECCIONES[e.href];
    assert.ok(s, `falta la explicación de ${e.href}`);
    assert.ok(s.ilustracion && s.paraQue && s.pasos.length > 0 && s.preguntas.length > 0, `incompleta: ${e.href}`);
  }
});

test("cada rol ve en la ayuda solo las pantallas de su menú; el administrador ve más que el auxiliar", () => {
  const aux = seccionesDeAyuda(visibles("auxiliar"));
  const adm = seccionesDeAyuda(visibles("administrador"));
  assert.equal(aux.length, visibles("auxiliar").length);
  assert.ok(adm.length > aux.length);
  assert.ok(adm.some((s) => s.href === "/configuracion"));
  assert.ok(!aux.some((s) => s.href === "/configuracion"));
  assert.deepEqual(seccionesDeAyuda(visibles("cliente")).map((s) => s.href), ["/portal"]);
});

test("la ventana de bienvenida tiene tres pasos para el personal y dos para el cliente", () => {
  assert.deepEqual(pasosDeLaGuia("contador").map((p) => p.tipo), ["bienvenida", "flujo", "ayuda"]);
  assert.deepEqual(pasosDeLaGuia("cliente").map((p) => p.tipo), ["bienvenida", "ayuda"]);
});

test("el flujo explica las cinco etapas en orden", () => {
  assert.deepEqual(ETAPAS.map((e) => e.titulo), ["Recibir", "Leer", "Revisar", "Resumir", "Cerrar"]);
});

test("todos los textos usan voz impersonal y no llevan comillas angulares", () => {
  const todo = JSON.stringify([SECCIONES, GENERALES, ETAPAS, ...["administrador", "cliente"].map((r) => pasosDeLaGuia(r))]);
  assert.ok(!/[«»]/.test(todo), "comillas angulares en la ayuda");
  assert.ok(!/\b(tú|tu|tus|puedes|usted|ustedes)\b/i.test(todo), "voz de tú o usted en la ayuda");
});
