// Capas 3 y 7 (CL-03): reglas por la descripción del concepto. Se compara por palabra completa sobre la descripción
// normalizada; las mismas expresiones se mandan a la base (supabase/61). Criterio: docs/clasificacion-por-reglas.md,
// 4.3 y 4.4. Todas son categorías de gasto. Propuesta inicial por validar con el contador.

export type ReglaDeTexto = {
  categoria: string;
  palabras: string[]; // basta una; pueden ser frases
  excluye?: string[]; // si aparece alguna, la regla no aplica
  prefijos?: string[]; // capa 3: además la clave debe empezar con alguno
};

const COMPUTO = "Equipo de cómputo y software";
const HONORARIOS = "Honorarios y servicios profesionales";
const MANTENIMIENTO = "Mantenimiento y reparaciones";
const PUBLICIDAD = "Publicidad y marketing";
const RENTA = "Renta de local o equipo";
const SERVICIOS = "Servicios (luz, agua, internet, teléfono)";
const VIATICOS = "Viáticos y transporte";
const NO_ES_RENTA = ["licencia", "software", "suscripcion"];

// Capa 3: clave genérica y palabra a la vez.
export const REGLAS_DE_CONCEPTO: ReglaDeTexto[] = [
  { prefijos: ["80", "81", "84"], palabras: ["honorarios", "asesoria", "consultoria", "notarial", "legal", "contable", "contabilidad", "auditoria"], categoria: HONORARIOS },
  { prefijos: ["72", "73", "80", "81"], palabras: ["mantenimiento", "reparacion", "afinacion"], excluye: ["software"], categoria: MANTENIMIENTO },
  { prefijos: ["80"], palabras: ["renta", "arrendamiento", "alquiler"], excluye: NO_ES_RENTA, categoria: RENTA },
  { prefijos: ["43", "81"], palabras: ["licencia", "suscripcion", "software", "hosting", "dominio", "nube"], excluye: ["funcionamiento"], categoria: COMPUTO },
  { prefijos: ["80", "82"], palabras: ["publicidad", "anuncio", "campana", "lona", "espectacular"], categoria: PUBLICIDAD },
];

// Capa 7: la palabra sola. Si dos reglas aplican, gana la primera de la lista y la otra queda como alternativa.
export const DICCIONARIO: ReglaDeTexto[] = [
  { palabras: ["gasolina", "magna", "premium", "diesel", "combustible"], excluye: ["suscripcion", "plan", "filtro"], categoria: "Combustible" },
  { palabras: ["caseta", "peaje", "tag", "telepeaje"], categoria: VIATICOS },
  { palabras: ["hotel", "hospedaje", "habitacion", "estancia"], categoria: "Hospedaje" },
  { palabras: ["restaurante", "alimentos", "comida", "desayuno", "cena", "consumo", "catering"], excluye: ["energia", "electrico", "agua", "gas"], categoria: "Alimentos y restaurantes" },
  { palabras: ["paqueteria", "mensajeria", "envio", "guia"], categoria: "Fletes y paquetería" },
  { palabras: ["curso", "capacitacion", "diplomado", "colegiatura"], categoria: "Capacitación" },
  { palabras: ["predial", "tenencia", "pago de derechos", "licencia de funcionamiento"], categoria: "Impuestos y derechos" },
  { palabras: ["telefonia", "celular", "plan de datos", "internet", "fibra optica"], categoria: SERVICIOS },
  { palabras: ["energia electrica", "suministro electrico", "kwh", "agua potable", "drenaje", "alcantarillado", "gas lp", "gas natural"], categoria: SERVICIOS },
  { palabras: ["renta", "arrendamiento", "alquiler"], excluye: NO_ES_RENTA, categoria: RENTA },
  { palabras: ["licencia", "suscripcion", "software", "hosting", "dominio", "nube"], excluye: ["funcionamiento"], categoria: COMPUTO },
  { palabras: ["honorarios", "asesoria", "consultoria", "notarial", "legal", "contable", "auditoria"], categoria: HONORARIOS },
  { palabras: ["poliza de seguro", "seguro", "prima de seguro"], excluye: ["social"], categoria: "Seguros" },
  { palabras: ["comision", "comisiones", "manejo de cuenta", "anualidad", "terminal punto de venta"], excluye: ["software", "licencia", "suscripcion", "ventas"], categoria: "Comisiones bancarias" },
  { palabras: ["publicidad", "anuncio", "campana", "lona", "espectacular", "impresion"], categoria: PUBLICIDAD },
  { palabras: ["mantenimiento", "reparacion", "refaccion", "refacciones", "afinacion"], categoria: MANTENIMIENTO },
  { palabras: ["limpieza", "jabon", "cloro", "desinfectante"], categoria: "Limpieza y mantenimiento de oficinas" },
  { palabras: ["papel", "toner", "cartucho", "folder", "pluma", "engrapadora"], categoria: "Gastos de oficina y papelería" },
  { palabras: ["multa", "recargo", "donativo"], categoria: "Gastos no deducibles" },
];

// Minúsculas, sin acentos, y todo lo que no sea letra (números y signos) cuenta como separación.
export const normalizar = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

// Palabra completa, con su plural: «papel» encuentra «papeles», pero no «papelera».
export const expresionDe = (palabras: string[]): string => `(^| )(${palabras.join("|")})(s|es)?( |$)`;

type Compilada = ReglaDeTexto & { si: RegExp; no?: RegExp };
const compilar = (r: ReglaDeTexto): Compilada => ({
  ...r, si: new RegExp(expresionDe(r.palabras)), no: r.excluye ? new RegExp(expresionDe(r.excluye)) : undefined,
});
const CONCEPTO = REGLAS_DE_CONCEPTO.map(compilar);
const SOLAS = DICCIONARIO.map(compilar);

export type Hallazgo = { categoria: string; palabra: string };

function buscar(reglas: Compilada[], clave: string, descripcion: string | undefined): Hallazgo[] {
  const texto = normalizar(descripcion ?? "");
  if (!texto) return [];
  return reglas.flatMap((r) => {
    if (r.prefijos && !r.prefijos.some((p) => clave.startsWith(p))) return [];
    const hallada = r.si.exec(texto);
    return hallada && !r.no?.test(texto) ? [{ categoria: r.categoria, palabra: hallada[2] }] : [];
  });
}

// Las reglas propias del despacho (CL-11) van antes que las de fábrica: si dos aplican, gana la propia.
const compiladas = new WeakMap<ReglaDeTexto[], Compilada[]>();
function conPropias(base: Compilada[], propias?: ReglaDeTexto[]): Compilada[] {
  if (!propias?.length) return base;
  let lista = compiladas.get(propias);
  if (!lista) compiladas.set(propias, (lista = propias.map(compilar)));
  return [...lista, ...base];
}

export const reglasDeConcepto = (clave: string, descripcion?: string, propias?: ReglaDeTexto[]) =>
  buscar(conPropias(CONCEPTO, propias), clave, descripcion);
export const palabrasSolas = (descripcion?: string, propias?: ReglaDeTexto[]) =>
  buscar(conPropias(SOLAS, propias), "", descripcion);

// Lo que se manda a la base para que ordene la bandeja con el mismo criterio.
export const palabrasParaLaBase = (propias?: { concepto: ReglaDeTexto[]; palabra: ReglaDeTexto[] }) =>
  [
    ...[...(propias?.concepto ?? []), ...REGLAS_DE_CONCEPTO].map((r) => ({ capa: 3, r })),
    ...[...(propias?.palabra ?? []), ...DICCIONARIO].map((r) => ({ capa: 7, r })),
  ].map(({ capa, r }) => ({
    capa, categoria: r.categoria, prefijos: r.prefijos, si: expresionDe(r.palabras), no: r.excluye && expresionDe(r.excluye),
  }));
