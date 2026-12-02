// L4. Aviso de privacidad y solicitudes ARCO: días hábiles, fecha límite de 20 días hábiles y reglas del registro.
// La parte de la base (consentimiento y permisos del registro) se prueba en pruebas/privacidad-bd.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fechaLimiteArco, leerAltaArco, leerCambioArco, plazoArco } from "../src/lib/arco.ts";
import { AVISO_ES_BORRADOR, VERSION_AVISO, responsableDe, seccionesAviso } from "../src/lib/aviso-privacidad.ts";
import { descansosObligatorios, diasHabilesHasta, esDiaHabil, esFecha, hoyEnMexico, sumarDiasHabiles } from "../src/lib/dias-habiles.ts";

test("L4: los días de descanso obligatorio de 2026 y 2027", () => {
  assert.deepEqual(descansosObligatorios(2026), [
    "2026-01-01", "2026-02-02", "2026-03-16", "2026-05-01", "2026-09-16", "2026-11-16", "2026-12-25",
  ]);
  assert.deepEqual(descansosObligatorios(2027), [
    "2027-01-01", "2027-02-01", "2027-03-15", "2027-05-01", "2027-09-16", "2027-11-15", "2027-12-25",
  ]);
  assert.ok(descansosObligatorios(2030).includes("2030-10-01")); // transmisión del Poder Ejecutivo
  assert.ok(!descansosObligatorios(2026).includes("2026-10-01"));
});

test("L4: sábados, domingos y descansos no son hábiles", () => {
  assert.equal(esDiaHabil("2026-12-04"), true); // viernes
  assert.equal(esDiaHabil("2026-12-05"), false); // sábado
  assert.equal(esDiaHabil("2026-12-06"), false); // domingo
  assert.equal(esDiaHabil("2026-12-25"), false);
  assert.equal(esFecha("2026-02-30"), false);
  assert.equal(esFecha("2026-02-28"), true);
  assert.equal(hoyEnMexico(new Date("2026-12-02T03:00:00Z")), "2026-12-01");
});

test("L4: la fecha límite son 20 días hábiles contados desde el día siguiente a la recepción", () => {
  assert.equal(sumarDiasHabiles("2026-12-04", 1), "2026-12-07"); // viernes → lunes
  // Recibida el martes 1 de diciembre de 2026: se saltan 4 fines de semana, el 25 de diciembre y el 1 de enero.
  assert.equal(fechaLimiteArco("2026-12-01"), "2026-12-30");
  // Recibida el lunes 14 de diciembre: el plazo cruza Navidad y Año Nuevo.
  assert.equal(fechaLimiteArco("2026-12-14"), "2027-01-13");
  // Recibida en sábado: empieza a contar el lunes.
  assert.equal(fechaLimiteArco("2026-06-06"), fechaLimiteArco("2026-06-05"));
  assert.equal(diasHabilesHasta("2026-12-01", "2026-12-30"), 20);
  assert.equal(diasHabilesHasta("2026-12-30", "2026-12-30"), 0);
  assert.equal(diasHabilesHasta("2027-01-04", "2026-12-30"), -2); // 31 de diciembre y 4 de enero
});

test("L4: alta de una solicitud: datos obligatorios y fecha límite calculada", () => {
  const hoy = "2026-12-01";
  const datos = { titular: " Juana Pérez ", tipo: "acceso", descripcion: "Quiere copia de sus datos", contacto: "", recibida_el: "", cliente_id: "" };
  assert.deepEqual(leerAltaArco(datos, hoy), {
    ok: true,
    alta: {
      titular: "Juana Pérez", contacto: null, tipo: "acceso", descripcion: "Quiere copia de sus datos",
      recibida_el: "2026-12-01", fecha_limite: "2026-12-30", cliente_id: null,
    },
  });
  assert.equal(leerAltaArco({ ...datos, titular: "" }, hoy).ok, false);
  assert.equal(leerAltaArco({ ...datos, tipo: "borrado" }, hoy).ok, false);
  assert.equal(leerAltaArco({ ...datos, descripcion: " " }, hoy).ok, false);
  assert.equal(leerAltaArco({ ...datos, recibida_el: "2026-12-02" }, hoy).ok, false, "fecha futura");
  assert.equal(leerAltaArco({ ...datos, recibida_el: "2026-13-01" }, hoy).ok, false);
  assert.equal(leerAltaArco({ ...datos, cliente_id: "x" }, hoy).ok, false);
});

test("L4: resolver una solicitud exige la resolución y la fecha de respuesta", () => {
  const hoy = "2026-12-10";
  assert.deepEqual(leerCambioArco({ estado: "en_proceso", resolucion: "" }, hoy), {
    ok: true, cambio: { estado: "en_proceso", resolucion: null, respondida_el: null },
  });
  assert.equal(leerCambioArco({ estado: "procedente", resolucion: "" }, hoy).ok, false);
  assert.equal(leerCambioArco({ estado: "procedente", resolucion: "Se entregó copia", respondida_el: "2026-12-11" }, hoy).ok, false);
  assert.deepEqual(leerCambioArco({ estado: "improcedente", resolucion: "No acreditó su identidad", respondida_el: "" }, hoy), {
    ok: true, cambio: { estado: "improcedente", resolucion: "No acreditó su identidad", respondida_el: "2026-12-10" },
  });
  assert.equal(leerCambioArco({ estado: "otro" }, hoy).ok, false);
});

test("L4: la lista avisa cuánto falta, cuándo vence y si se respondió fuera de plazo", () => {
  const s = { estado: "recibida", fecha_limite: "2026-12-30", respondida_el: null };
  assert.deepEqual(plazoArco(s, "2026-12-01"), { texto: "Faltan 20 día(s) hábil(es)", alerta: false });
  assert.deepEqual(plazoArco(s, "2026-12-28"), { texto: "Faltan 2 día(s) hábil(es)", alerta: true });
  assert.deepEqual(plazoArco(s, "2026-12-30"), { texto: "Vence hoy", alerta: true });
  assert.deepEqual(plazoArco(s, "2027-01-04"), { texto: "Vencida hace 2 día(s) hábil(es)", alerta: true });
  assert.deepEqual(plazoArco({ ...s, estado: "procedente", respondida_el: "2026-12-15" }, "2027-02-01"), { texto: "Respondida en plazo", alerta: false });
  assert.deepEqual(plazoArco({ ...s, estado: "improcedente", respondida_el: "2027-01-05" }, "2027-02-01"), { texto: "Respondida fuera de plazo", alerta: true });
});

test("L4: el aviso toma los datos del despacho de la configuración y marca lo que falta", () => {
  const completo = responsableDe({
    AVISO_RESPONSABLE: " Despacho Ejemplo, S.C. ", AVISO_DOMICILIO: "Calle 1, Ciudad", AVISO_CORREO: "privacidad@ejemplo.mx", AVISO_TELEFONO: "55 0000 0000",
  });
  assert.deepEqual(completo, {
    nombre: "Despacho Ejemplo, S.C.", domicilio: "Calle 1, Ciudad", correo: "privacidad@ejemplo.mx", telefono: "55 0000 0000", completo: true,
  });
  const texto = JSON.stringify(seccionesAviso(completo));
  for (const dato of ["Despacho Ejemplo, S.C.", "Calle 1, Ciudad", "privacidad@ejemplo.mx", "55 0000 0000", VERSION_AVISO]) {
    assert.ok(texto.includes(dato), `el aviso no trae: ${dato}`);
  }
  assert.ok(!texto.includes("PENDIENTE"));
  // Lo que la ley pide que diga el aviso: responsable, datos, finalidades, transferencias, ARCO y cambios.
  for (const tema of [/responsable/i, /Qué datos tratamos/, /Para qué los usamos/, /Con quién se comparten/, /derechos ARCO/, /20 días hábiles/, /Cambios a este aviso/]) {
    assert.match(texto, tema);
  }

  const vacio = responsableDe({});
  assert.equal(vacio.completo, false);
  assert.match(vacio.nombre, /^\[PENDIENTE: /);
  assert.match(JSON.stringify(seccionesAviso(vacio)), /PENDIENTE: correo para solicitudes ARCO/);
});

test("L4: el texto sigue marcado como borrador hasta que el despacho lo apruebe", () => {
  // Al aprobar el texto: AVISO_ES_BORRADOR = false y una versión sin «borrador». Las dos cosas van juntas.
  assert.equal(AVISO_ES_BORRADOR, /borrador/.test(VERSION_AVISO));
});
