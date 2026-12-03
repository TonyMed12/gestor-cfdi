// B-25: descuentos, deducibilidad de la revisión, arrendamiento de automóviles, confianza y script 73.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { porcentajeDentroDelTope } from "../src/lib/clasificacion/automoviles.ts";
import { cobertura, nivelDeConfianza, nivelDeFactura } from "../src/lib/clasificacion/confianza.ts";
import { porcentajeDeducible } from "../src/lib/clasificacion/deducible.ts";
import { deduccionesDeFactura } from "../src/lib/deducibilidad.ts";
import { aParametros, hayFiltros, leerFiltros } from "../src/lib/filtros.ts";
import { dinero } from "../src/lib/formato.ts";

const iva = (importe) => [{ tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe }];

test("B-25: la revisión aplica porcentajes e IVA pendiente igual que el resumen", () => {
  const conceptos = [
    { importe: 1000, impuestos: iva(160), deducibleCategoria: true, porcentaje: 8.5 },
    { importe: 500, impuestos: iva(80), deducibleCategoria: true, porcentaje: 100 },
  ];
  assert.deepEqual(deduccionesDeFactura({ relacion: "recibida", marca: null, conceptos }),
    { gastoDeducible: 585, ivaAcreditable: 93.6, gastoNoDeducible: 915 });
  assert.deepEqual(deduccionesDeFactura({ relacion: "recibida", marca: null, conceptos, ivaPendiente: true }),
    { gastoDeducible: 585, ivaAcreditable: 0, gastoNoDeducible: 915, ivaPendiente: 93.6 });
});

const renta = (extra) => ({
  clave: "78111808", unidad: "DAY", unitarioEnPesos: 800, emitidoEn: "2026-10-15T12:00:00Z", formaPago: "03", usoCfdi: "G03", ...extra,
});
const tope = { monto: null, rentaDiaria: 200, desde: "2026-01-01", creadoEn: "2026-02-01T00:00:00Z" };

test("B-25: el tope diario recorta el arrendamiento solo si la factura viene en días", () => {
  assert.equal(porcentajeDentroDelTope(renta(), tope), 25);
  assert.match(porcentajeDeducible({ ...renta(), topeAutomovil: tope }).motivo, /Arrendamiento/);
  for (const extra of [{ unidad: "E48" }, { unidad: null }, { unitarioEnPesos: 200 }, { clave: "78111804" }]) {
    assert.equal(porcentajeDentroDelTope(renta(extra), tope), undefined);
  }
  assert.equal(porcentajeDentroDelTope(renta({ unidad: "Días" }), tope), 25);
});

test("B-25: el tope de compra no alcanza a los autobuses", () => {
  const compra = { categoria: "Equipo de transporte", unitarioEnPesos: 800, emitidoEn: "2026-10-15" };
  const t = { ...tope, monto: 200 };
  assert.equal(porcentajeDentroDelTope({ ...compra, clave: "25101503" }, t), 25);
  assert.equal(porcentajeDentroDelTope({ ...compra, clave: "25101502" }, t), undefined);
});

test("B-25: nivel de una factura, cobertura y filtro de confianza", () => {
  assert.deepEqual([85, 84, 60, 59].map(nivelDeConfianza), ["alta", "media", "media", "baja"]);
  assert.equal(nivelDeFactura([{ categoria: "A", confianza: 95 }, { categoria: "B", confianza: 65 }]), "media");
  assert.equal(nivelDeFactura([{ categoria: "A", confianza: 95 }, {}]), "baja");
  assert.equal(nivelDeFactura([]), undefined);
  assert.deepEqual(cobertura([{ categoria: "A", confianza: 90 }, {}]),
    { conceptos: 2, conCategoria: 1, porcentaje: 50, porNivel: { alta: 1, media: 0, baja: 0 } });
  const { filtros } = leerFiltros({ confianza: "baja" });
  assert.equal(aParametros(filtros).confianza, "baja");
  assert.equal(hayFiltros(filtros), true);
  assert.equal(leerFiltros({ confianza: "otra" }).filtros.confianza, undefined);
});

test("B-25: un comprobante sin moneda no muestra el símbolo genérico", () => {
  assert.equal(dinero("0", "XXX"), "$0.00");
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-25: el script 73 se puede repetir, guarda el descuento y admite solo el tope diario", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "73-descuentos-arrendamiento-y-lectura.sql"), "utf8"));
  const D = "00000000-0000-0000-0000-0000000000d1";
  const U = "00000000-0000-0000-0000-0000000000b1";
  const C = "00000000-0000-0000-0000-0000000000c1";
  const A = "00000000-0000-0000-0000-0000000000a1";
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [U]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D}', 'D', 'AAA010101AAA');
    insert into auth.users (id, email) values ('${U}', 'a@d.mx');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${U}', '${D}', 'Admin', 'a@d.mx', 'administrador');
    insert into public.clientes (id, despacho_id, rfc, razon_social, creado_por) values ('${C}', '${D}', 'BBB010101BBB', 'Cliente', '${U}');
    insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado)
      values ('${A}', '${C}', 'xml', '${"a".repeat(64)}', '${C}/x/y.xml', 'leyendo');
  `);
  const factura = {
    uuid_fiscal: "11111111-1111-1111-1111-111111111111", tipo_comprobante: "I", relacion: "recibida", rfc_emisor: "XAXX010101000",
    rfc_receptor: "BBB010101BBB", uso_cfdi: "G03", subtotal: "100", total: "90", moneda: "MXN",
    emitido_en: "2026-10-15T12:00:00Z", timbrado_en: "2026-10-15T12:00:00Z",
  };
  const concepto = { clave_prod_serv: "01010101", descripcion: "X", cantidad: "1", importe: "100", impuestos: [] };
  await db.query("select public.guardar_factura($1, $2::jsonb, $3::jsonb)",
    [A, JSON.stringify(factura), JSON.stringify([{ ...concepto, descuento: "10" }, concepto])]);
  const { rows } = await db.query("select descuento::float8 as d from public.concepto order by descuento desc");
  assert.deepEqual(rows.map((r) => r.d), [10, 0]);
  await db.query("insert into public.tope_automovil (despacho_id, renta_diaria, desde) values ($1, 100, '2026-01-01')", [D]);
  await assert.rejects(db.query("insert into public.tope_automovil (despacho_id, renta_diaria) values ($1, 100)", [D]));
  await assert.rejects(db.query("insert into public.tope_automovil (despacho_id, desde) values ($1, '2026-01-01')", [D]));
});
