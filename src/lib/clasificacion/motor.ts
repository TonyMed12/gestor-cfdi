// Motor de clasificación por capas, sin dependencias de Next ni de la base (CL-01 y CL-04).
// Decide la primera capa que aplica, de la más específica a la más general, y compara con las demás.
import { porcentajeDeducible } from "./deducible.ts";
import { naturaleza, type Lado } from "./naturaleza.ts";
import { palabrasSolas, reglasDeConcepto } from "./palabras.ts";
import { enPesos, NOMBRE_DE_CONDICION, reglaDeMontoQueAplica } from "./montos.ts";
import { categoriaDeIngresoDeClave, esCategoriaDeIngreso, prefijoDeClave } from "./tablas.ts";
import { alertasDeCabecera, usosVigentes } from "./uso-cfdi.ts";
import type { Capa, EntradaConcepto, OrigenMotor, ResultadoClasificacion } from "./tipos.ts";

const CONFIANZA_DECENTE = 65; // desde aquí, una categoría distinta vuelve dudoso el resultado
const CLAVE_GENERICA = "01010101"; // «No existe en el catálogo»: solo la descripción dice qué es

type Candidata = { categoria: string; capa: Capa; origen: OrigenMotor; confianza: number; motivo: string; nivel?: string };

// En cada capa solo cuenta una categoría del lado correcto (ingreso o gasto).
function candidatas(e: EntradaConcepto, lado: Lado): Candidata[] {
  const lista: Candidata[] = [];
  const probar = (categoria: string | null | undefined, capa: Capa, origen: OrigenMotor, confianza: number, motivo: string, nivel?: string) => {
    if (categoria && esCategoriaDeIngreso(categoria) === (lado === "ingreso")) lista.push({ categoria, capa, origen, confianza, motivo, nivel });
  };
  probar(e.manual, 1, "mano", 100, `Clave ${e.clave}: asignada a mano`);
  probar(e.deEmisor, 2, "emisor", e.emisorAprendido ? 85 : 95, e.emisorAprendido ? "Regla por emisor aprendida, sin confirmar" : "Regla por emisor");
  for (const h of reglasDeConcepto(e.clave, e.descripcion, e.reglas?.concepto)) {
    probar(h.categoria, 3, "concepto", 90, `Clave ${e.clave} y «${h.palabra}» en la descripción`, "la descripción");
  }
  probar(e.base, 4, "base", 85, `Clave ${e.clave}: regla base`, "la regla base");
  if (e.usoCfdi) {
    const delDespacho = e.reglas?.usos && e.usoCfdi in e.reglas.usos;
    probar(usosVigentes(e.reglas?.usos)[e.usoCfdi], 5, "uso_cfdi", 65,
      delDespacho ? `Uso del CFDI ${e.usoCfdi}: regla del despacho` : `Uso del CFDI ${e.usoCfdi} declarado por el receptor`, "el uso del CFDI");
  }
  if (lado === "ingreso") {
    probar(categoriaDeIngresoDeClave(e.clave), 6, "prefijo", 50, `Segmento ${e.clave.slice(0, 2)} de la clave ${e.clave}`, "el segmento");
  } else {
    const p = prefijoDeClave(e.clave, e.reglas?.prefijos, e.reglas?.tabla);
    if (p) probar(p.categoria, 6, "prefijo", p.confianza, `${p.nombre} ${p.prefijo} de la clave ${e.clave}`, p.articulo);
  }
  const confianzaDePalabra = e.clave === CLAVE_GENERICA ? 60 : 55;
  for (const h of palabrasSolas(e.descripcion, e.reglas?.palabra)) {
    probar(h.categoria, 7, "palabra", confianzaDePalabra, `Palabra «${h.palabra}» en la descripción`, "la descripción");
  }
  return lista;
}

// «La clave» o «la descripción»: de dónde sale cada propuesta, para explicar una duda.
const fuente = (c: Candidata) => (c.capa === 3 || c.capa === 7 ? "la descripción" : c.capa === 5 ? "el uso del CFDI" : "la clave");

// Sección 5: dudoso si otra capa de confianza 65 o más propone otra categoría, o si la descripción contradice a la
// regla elegida y ninguna palabra la respalda. Devuelve la propuesta que causa la duda.
function contradiccion(primera: Candidata, resto: Candidata[]): Candidata | undefined {
  if (primera.capa <= 2) return undefined; // una decisión del contador nunca es dudosa
  const fuerte = resto.find((c) => c.categoria !== primera.categoria && c.confianza >= CONFIANZA_DECENTE);
  if (fuerte || primera.capa === 7) return fuerte;
  const palabras = resto.filter((c) => c.capa === 7);
  return palabras.some((c) => c.categoria === primera.categoria) ? undefined : palabras[0];
}

function deducibilidad(categoria: string | undefined, lado: Lado, e: EntradaConcepto): ResultadoClasificacion["deducible"] {
  if (lado === "ingreso") return { porcentaje: 0, motivo: "No aplica a un ingreso" };
  if (!categoria) return { porcentaje: 0, motivo: "Sin categoría" };
  return porcentajeDeducible({ ...e, categoria });
}

export function clasificarConcepto(e: EntradaConcepto): ResultadoClasificacion {
  const tipo = e.tipoComprobante ?? "I";
  const n = naturaleza(tipo, e.relacion);
  const base = { dudoso: false, alternativas: [], alertas: [] as string[] };

  if (!n.clasifica) {
    return { ...base, capa: 0, origen: "base", confianza: 0, motivo: n.motivo, deducible: { porcentaje: 0, motivo: "No se clasifica" } };
  }
  if (n.categoriaFija) {
    return { ...base, categoria: n.categoriaFija, capa: 0, origen: "base", confianza: 100, motivo: n.motivo ?? "", deducible: deducibilidad(n.categoriaFija, n.lado, e) };
  }
  const h = tipo === "E" ? e.heredada : undefined;
  if (h && esCategoriaDeIngreso(h.categoria) === (n.lado === "ingreso")) {
    const motivo = `Nota de crédito: hereda la categoría de la factura ${h.uuid}`;
    return {
      ...base, categoria: h.categoria, capa: 0, origen: "base", confianza: 90, motivo,
      dudoso: h.otras.length > 0,
      alternativas: h.otras.map((categoria) => ({ categoria, capa: 0 as const, motivo: "Otra categoría de la factura corregida" })),
      deducible: deducibilidad(h.categoria, n.lado, e),
    };
  }
  const alertas = tipo === "E"
    ? ["Nota de crédito sin factura relacionada con categoría: se clasifica como una factura normal y resta"]
    : [];

  const [primera, ...resto] = candidatas(e, n.lado);
  // Sección 4.7: la regla por monto cambia la categoría propuesta, nunca una decisión del contador.
  const porMonto = primera && n.lado === "gasto" && primera.capa > 2
    ? reglaDeMontoQueAplica(e.reglas?.montos, primera.categoria, e.importeEnPesos)
    : undefined;
  const categoria = porMonto && !esCategoriaDeIngreso(porMonto.destino) ? porMonto.destino : primera?.categoria;
  if (n.lado === "gasto") alertas.push(...alertasDeCabecera(e, categoria));
  if (!primera) {
    return { ...base, alertas, capa: null, confianza: 0, motivo: `Ninguna regla aplica a la clave ${e.clave}`, deducible: deducibilidad(undefined, n.lado, e) };
  }
  const distintas = resto.filter((c, i) => c.categoria !== primera.categoria && resto.findIndex((x) => x.categoria === c.categoria) === i);
  const duda = contradiccion(primera, resto);
  if (duda) {
    alertas.push(`Clasificación dudosa: ${fuente(primera)} sugiere «${primera.categoria}» y ${fuente(duda)} sugiere «${duda.categoria}»`);
  }
  // Una decisión del contador no cambia de confianza; las demás suben si otra capa coincide.
  const delContador = primera.capa <= 2;
  // Si varias coinciden, se nombra la descripción antes que la clave.
  const iguales = delContador ? [] : resto.filter((c) => c.categoria === primera.categoria);
  const igual = iguales.find((c) => c.capa === 7) ?? iguales[0];
  const coincide = Boolean(igual);
  const motivo = igual ? `${primera.motivo}; ${igual.nivel ?? "otra regla"} coincide` : primera.motivo;
  const cambiada = categoria !== primera.categoria;
  const alternativas = [...(cambiada ? [primera] : []), ...distintas]
    .filter((c) => c.categoria !== categoria)
    .map((c) => ({ categoria: c.categoria, capa: c.capa, motivo: c.motivo }));
  return {
    categoria,
    capa: primera.capa,
    origen: primera.origen,
    confianza: coincide ? Math.min(99, primera.confianza + 5) : primera.confianza,
    motivo: cambiada && porMonto
      ? `${motivo}; por monto (${NOMBRE_DE_CONDICION[porMonto.condicion].toLowerCase()} ${enPesos(porMonto.monto)}): «${categoria}»`
      : motivo,
    dudoso: Boolean(duda),
    alternativas,
    deducible: deducibilidad(categoria, n.lado, e),
    alertas,
  };
}
