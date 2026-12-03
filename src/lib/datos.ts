import type { Cliente, Concepto, Factura, Impuesto, OrigenClasificacion } from "./types";
import { describirPagina, paginaDe, POR_PAGINA, rangoDePagina, type Pagina } from "./paginacion";
import { ordenarBandeja, type FiltrosBandeja } from "./filtros";
import { supabaseServidor } from "./supabase-servidor";
import { supabaseAdmin } from "./supabase-admin";
import {
  categoriaDeIngresoDeClave,
  categoriaSugeridaDeClave,
  origenDeResultado,
  esCategoriaDeIngreso,
} from "./categorias-por-defecto";
import { REGLAS_BASE } from "./reglas-base-claves";
import { categoriaHeredada } from "./clasificacion/herencia";
import { clasificarConcepto } from "./clasificacion/motor";
import type { ReglasPropias } from "./clasificacion/propias";
import { getReglasPropias } from "./reglas-propias-datos";
import { getPpdPendientes } from "./ppd-pendientes-datos";
import { seClasifica } from "./clasificacion/naturaleza";
import type { Herencia } from "./clasificacion/tipos";
import { criterioParaLaBase, faltaLaFuncion, filtrosParaLaBase, reglasParaLaBase } from "./bandeja-parametros";
import { getFacturasConAlerta } from "./alertas-datos";
import { getLimiteEfectivo, getTopesDeAutomovil } from "./configuracion-datos";
import { MOTIVOS_DE_PRIORIDAD } from "./prioridad";
import { formasDeFragmento, type BusquedaUuid } from "./busqueda.ts";
import {
  calcularResumen,
  facturasDeCategoria,
  type AporteFactura,
  type ResumenPeriodo,
  type TipoFila,
} from "./resumen";
import type { FacturaExportable } from "./exportar-resumen";
import { dinero } from "./formato";
import { sinConsultaReciente } from "./cierre";
import { estadoSatVisible, estadoVisibleDeArchivo, MOTIVO_CANCELADA } from "./cancelada";
import { esDeducible } from "./deducibilidad";
import { conReglasDeDeducibilidad, porcentajeDeducible } from "./clasificacion/deducible";
import { topeDelPeriodo } from "./clasificacion/automoviles";
import { cobertura, nivelDeFactura } from "./clasificacion/confianza";

type FilaCliente = {
  id: string;
  razon_social: string;
  rfc: string;
  sin_leer?: number;
  por_revisar?: number;
  con_error?: number;
};

// Convierte las columnas de la base (razon_social) a los campos de la app (razonSocial).
// Los contadores vienen de la vista resumen_cliente (script 08); "faltantes" aún no se calcula.
const aCliente = (f: FilaCliente): Cliente => ({
  id: f.id,
  razonSocial: f.razon_social,
  rfc: f.rfc,
  sinLeer: Number(f.sin_leer ?? 0),
  porRevisar: Number(f.por_revisar ?? 0),
  conError: Number(f.con_error ?? 0),
  faltantes: 0,
});

export type Perfil = { id: string; nombre: string; rol: string; despacho: string };

// Datos de la persona en sesión; es undefined si no tiene fila en la tabla usuario.
export async function getPerfil(): Promise<Perfil | undefined> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return undefined;
  const { data } = await supabase
    .from("usuario")
    .select("nombre, rol, despacho(nombre)")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) return undefined;
  const despacho = data.despacho as unknown as { nombre: string } | null;
  return { id: user.id, nombre: data.nombre, rol: data.rol, despacho: despacho?.nombre ?? "" };
}

export type UsuarioDespacho = {
  id: string;
  nombre: string;
  correo: string;
  rol: string;
  activo: boolean;
};

export async function getUsuarios(): Promise<UsuarioDespacho[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("usuario")
    .select("id, nombre, correo, rol, activo")
    .order("nombre");
  if (error) throw new Error(`No se pudieron leer los usuarios: ${error.message}`);
  return data;
}

export type ArchivoCliente = {
  id: string;
  nombre: string;
  ruta: string;
  tipo: string;
  estado: string;
  recibidoEn: string;
  motivoError: string | null;
  factura: {
    uuid: string;
    emisor: string;
    receptor: string;
    total: string;
    moneda: string;
    estadoSat: string | null;
    estadoRevision: string;
  } | null;
};

type FilaFactura = {
  estado_sat: string | null;
  estado_revision: string;
  uuid_fiscal: string;
  rfc_emisor: string;
  nombre_emisor: string | null;
  rfc_receptor: string;
  nombre_receptor: string | null;
  total: string;
  moneda: string;
};

// Supabase devuelve una relación como lista si puede haber varias filas, o como objeto (o null)
// si es de uno a uno. factura.archivo_id es único desde el script 08, así que llega como objeto.
const unaFila = <T>(relacion: T | T[] | null | undefined): T | null =>
  Array.isArray(relacion) ? (relacion[0] ?? null) : (relacion ?? null);

export const ESTADOS_ARCHIVO = ["recibido", "leyendo", "por_revisar", "clasificado", "error", "cancelada"] as const;
export const TIPOS_ARCHIVO = ["xml", "pdf", "imagen", "zip"] as const;
export type FiltrosArchivos = {
  estado?: (typeof ESTADOS_ARCHIVO)[number];
  tipo?: (typeof TIPOS_ARCHIVO)[number];
  antiguos?: boolean; // true: los más antiguos primero
};

// Archivos del cliente, de 10 en 10 (B4): la base devuelve solo la página y el total.
// Filtros por estado y tipo de archivo y orden por fecha de recepción (B2).
export async function getArchivos(
  clienteId: string,
  paginaPedida = 1,
  filtros: FiltrosArchivos = {},
): Promise<{ archivos: ArchivoCliente[]; pagina: Pagina }> {
  const supabase = await supabaseServidor();
  const { desde, hasta } = rangoDePagina(Math.max(1, paginaPedida));
  let consulta = supabase
    .from("archivo")
    .select(
      "id, tipo, estado, ruta_original, recibido_en, motivo_error, factura(uuid_fiscal, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, total, moneda, estado_sat, estado_revision)",
      { count: "exact" },
    )
    .eq("cliente_id", clienteId);
  // "cancelada" y "error" comparten estado en la base: se separan por el motivo (src/lib/cancelada.ts).
  if (filtros.estado === "cancelada") consulta = consulta.eq("estado", "error").eq("motivo_error", MOTIVO_CANCELADA);
  else if (filtros.estado === "error") consulta = consulta.eq("estado", "error").or(`motivo_error.is.null,motivo_error.neq."${MOTIVO_CANCELADA}"`);
  else if (filtros.estado) consulta = consulta.eq("estado", filtros.estado);
  if (filtros.tipo) consulta = consulta.eq("tipo", filtros.tipo);
  const { data, error, count } = await consulta
    .order("recibido_en", { ascending: Boolean(filtros.antiguos) })
    .order("id")
    .range(desde, hasta);
  if (error) throw new Error(`No se pudieron leer los archivos: ${error.message}`);
  return { archivos: aArchivos(data as unknown as FilaArchivo[]), pagina: describirPagina(paginaPedida, count ?? 0) };
}

type FilaArchivo = {
  id: string; tipo: string; estado: string; ruta_original: string; recibido_en: string; motivo_error: string | null;
  factura: FilaFactura | FilaFactura[] | null;
};

const aArchivos = (data: FilaArchivo[]): ArchivoCliente[] => {
  return data.map((a) => {
    const f = unaFila(a.factura as FilaFactura | FilaFactura[] | null);
    return {
      id: a.id,
      nombre: a.ruta_original.split("/").pop() ?? a.ruta_original,
      ruta: a.ruta_original,
      tipo: a.tipo,
      estado: estadoVisibleDeArchivo(a.estado, a.motivo_error),
      recibidoEn: a.recibido_en,
      motivoError: a.motivo_error,
      factura: f && {
        uuid: f.uuid_fiscal,
        emisor: f.nombre_emisor ?? f.rfc_emisor,
        receptor: f.nombre_receptor ?? f.rfc_receptor,
        total: f.total,
        moneda: f.moneda,
        estadoSat: estadoSatVisible(f.estado_sat, a.motivo_error),
        estadoRevision: f.estado_revision,
      },
    };
  });
};

type FilaSat ={ estado_sat: string | null; fecha_consulta_sat: string | null };

// Archivo de un cliente y su contenido original (el XML tal como se subió).
export async function getArchivoParaVer(clienteId: string, archivoId: string) {
  const supabase = await supabaseServidor();
  const { data: archivo } = await supabase
    .from("archivo")
    .select("id, tipo, estado, motivo_error, ruta_original, recibido_en, factura(estado_sat, fecha_consulta_sat)")
    .eq("id", archivoId)
    .eq("cliente_id", clienteId)
    .maybeSingle();
  if (!archivo) return undefined;
  const { data: descarga } = await supabase.storage.from("facturas").download(archivo.ruta_original);
  const f = unaFila(archivo.factura as FilaSat | FilaSat[] | null);
  return {
    archivo,
    xml: descarga ? await descarga.text() : null,
    sat: f ? { estado: estadoSatVisible(f.estado_sat, archivo.motivo_error), consultadoEn: f.fecha_consulta_sat } : null,
  };
}

// Descripciones de los catálogos del SAT para las claves que aparecen en una factura.
export async function getDescripcionesSat(usos: string[], regimenes: string[]) {
  const supabase = await supabaseServidor();
  const [uso, regimen] = await Promise.all([
    supabase.from("cat_uso_cfdi").select("clave, descripcion").in("clave", usos),
    supabase.from("cat_regimen_fiscal").select("clave, descripcion").in("clave", regimenes),
  ]);
  const aMapa = (filas: { clave: string; descripcion: string }[] | null) =>
    Object.fromEntries((filas ?? []).map((f) => [f.clave, f.descripcion]));
  return { uso: aMapa(uso.data), regimen: aMapa(regimen.data) };
}

// Archivos cancelados ante el SAT de cada cliente (de 1000 en 1000: la API no entrega más por consulta).
async function contarCanceladas(supabase: Awaited<ReturnType<typeof supabaseServidor>>): Promise<Map<string, number>> {
  const cuenta = new Map<string, number>();
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("archivo").select("id, cliente_id").eq("estado", "error").eq("motivo_error", MOTIVO_CANCELADA)
      .order("id").range(desde, desde + 999);
    if (error) throw new Error(`No se pudieron contar las facturas canceladas: ${error.message}`);
    for (const a of data) if (a.cliente_id) cuenta.set(a.cliente_id, (cuenta.get(a.cliente_id) ?? 0) + 1);
    if (data.length < 1000) return cuenta;
  }
}

export async function getClientes(): Promise<Cliente[]> {
  const supabase = await supabaseServidor();
  // H2: la vista no trae si el cliente está activo; se lee aparte (RLS: los mismos clientes) para marcar los inactivos.
  const [{ data, error }, { data: estados }] = await Promise.all([
    supabase.from("resumen_cliente").select("id, razon_social, rfc, sin_leer, por_revisar, con_error").order("razon_social"),
    supabase.from("clientes").select("id, activo"),
  ]);
  if (error) throw new Error(`No se pudieron leer los clientes: ${error.message}`);
  const activo = new Map((estados ?? []).map((c) => [c.id as string, c.activo as boolean]));
  // O-07: la vista cuenta como error todo archivo en ese estado; las canceladas ante el SAT se restan.
  const canceladas = await contarCanceladas(supabase);
  return data.map((f) => {
    const c = aCliente(f);
    return { ...c, conError: Math.max(0, c.conError - (canceladas.get(f.id) ?? 0)), activo: activo.get(f.id) ?? true };
  });
}

export async function getCliente(id: string): Promise<Cliente | undefined> {
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("clientes")
    .select("id, razon_social, rfc, activo")
    .eq("id", id)
    .maybeSingle();
  if (!data) return undefined;
  // T8: aparte, para que una base sin el script 47 siga abriendo la ficha.
  const { data: contacto } = await supabase.from("clientes").select("correo, telefono").eq("id", id).maybeSingle();
  return { ...aCliente(data), activo: data.activo, correo: contacto?.correo ?? null, telefono: contacto?.telefono ?? null };
}

// Facturas leídas de la base, con sus conceptos e impuestos (RLS limita a tu despacho).
const SELECCION_FACTURA =
  "id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, uso_cfdi, forma_pago, metodo_pago, regimen_receptor, fuente, subtotal, total, moneda, tipo_cambio, tipo_cambio_origen, estado_sat, fecha_consulta_sat, estado_revision, motivo_exclusion, deducible, emitido_en, timbrado_en, periodo(estado, mes_anio), concepto(*, categoria(nombre), impuesto(tipo, impuesto, tasa, importe))";

type FilaFacturaCompleta = {
  id: string;
  archivo_id: string;
  cliente_id: string;
  uuid_fiscal: string;
  tipo_comprobante: string;
  relacion: string;
  rfc_emisor: string;
  nombre_emisor: string | null;
  rfc_receptor: string;
  nombre_receptor: string | null;
  uso_cfdi: string;
  forma_pago: string | null;
  regimen_receptor: string | null;
  fuente: string;
  metodo_pago: string | null;
  subtotal: string;
  total: string;
  moneda: string;
  tipo_cambio: string | null;
  tipo_cambio_origen: string | null;
  estado_sat: string;
  fecha_consulta_sat: string;
  estado_revision: string;
  motivo_exclusion: string | null;
  deducible: boolean | null;
  emitido_en: string;
  timbrado_en: string;
  periodo: { estado: string; mes_anio: string } | null;
  concepto: {
    id: string;
    clave_prod_serv: string;
    descripcion: string;
    cantidad: string;
    unidad: string | null;
    importe: string;
    descuento?: string | null; // supabase/73
    objeto_impuesto: string | null;
    categoria_id: string | null;
    categoria: { nombre: string } | null;
    impuesto: { tipo: string; impuesto: string; tasa: string; importe: string }[];
  }[];
};

// shortcut: prioridad fija en "normal" y sin sugerencia de IA; se llenan con S3-05 y S3-06.
const aFactura = (f: FilaFacturaCompleta): Factura => ({
  id: f.id,
  archivoId: f.archivo_id,
  clienteId: f.cliente_id,
  uuidFiscal: f.uuid_fiscal,
  tipoComprobante: f.tipo_comprobante as Factura["tipoComprobante"],
  relacion: f.relacion as Factura["relacion"],
  emisorNombre: f.nombre_emisor ?? f.rfc_emisor,
  emisorRfc: f.rfc_emisor,
  receptorNombre: f.nombre_receptor ?? f.rfc_receptor,
  receptorRfc: f.rfc_receptor,
  usoCfdi: f.uso_cfdi,
  formaPago: f.forma_pago,
  regimenReceptor: f.regimen_receptor,
  fuente: f.fuente === "pdf" ? "pdf" : "xml",
  metodoPago: f.metodo_pago as Factura["metodoPago"],
  moneda: f.moneda,
  tipoCambio: f.tipo_cambio === null ? null : Number(f.tipo_cambio),
  tipoCambioOrigen: f.tipo_cambio_origen === "xml" || f.tipo_cambio_origen === "manual" ? f.tipo_cambio_origen : null,
  subtotal: Number(f.subtotal),
  total: Number(f.total),
  fechaEmision: f.emitido_en,
  fechaTimbrado: f.timbrado_en,
  fechaConsultaSat: f.fecha_consulta_sat,
  estadoSat: estadoSatVisible(f.estado_sat, f.motivo_exclusion) as Factura["estadoSat"],
  estadoRevision: f.estado_revision as Factura["estadoRevision"],
  motivoExclusion: f.motivo_exclusion ?? undefined,
  deducible: f.deducible,
  periodoCerrado: f.periodo?.estado === "cerrado" ? f.periodo.mes_anio : null,
  prioridad: "normal",
  categoriaPropuesta: "Sin clasificar",
  conceptos: f.concepto.map(
    (c): Concepto => ({
      id: c.id,
      categoriaGuardada: c.categoria?.nombre ?? null,
      claveProdServ: c.clave_prod_serv,
      descripcion: c.descripcion,
      cantidad: Number(c.cantidad),
      unidad: c.unidad,
      importe: Number(c.importe),
      descuento: Number(c.descuento ?? 0),
      impuestos: c.impuesto.map(
        (i): Impuesto => ({
          tipo: i.tipo as Impuesto["tipo"],
          impuesto: i.impuesto as Impuesto["impuesto"],
          tasa: Number(i.tasa),
          importe: Number(i.importe),
        }),
      ),
    }),
  ),
});

export type PaginaBandeja = { facturas: Factura[]; pagina: Pagina; porIa: number; porRegla: number; ids: string[] };

type BandejaDeLaBase = {
  total: number; por_regla: number; ids: string[];
  // motivo_alta: por qué es de prioridad alta (supabase/59); sin ese script no viene.
  filas: { id: string; sin_categoria: boolean; emisor_nuevo: boolean; motivo_alta?: string | null; dudosa?: boolean }[];
};
type FilaDePagina = { id: string; alta: boolean; motivo?: string; emisorNuevo: boolean };

// Datos completos solo de las facturas de la página (B4), en el orden recibido.
async function facturasDePagina(
  supabase: Awaited<ReturnType<typeof supabaseServidor>>,
  enPagina: FilaDePagina[],
  porClave: Map<string, string>,
  porEmisor: Map<string, string>,
  propias: ReglasPropias,
): Promise<Factura[]> {
  if (enPagina.length === 0) return [];
  const { data, error } = await supabase.from("factura").select(SELECCION_FACTURA).in("id", enPagina.map((p) => p.id));
  if (error) throw new Error(`No se pudieron leer las facturas: ${error.message}`);
  const porId = new Map((data as unknown as FilaFacturaCompleta[]).map((f) => [f.id, f]));
  const herencias = await getHerencias(supabase, notasPendientes([...porId.values()]), porClave, porEmisor, propias);
  const limite = await getLimiteEfectivo();
  return enPagina.flatMap((p) => {
    const fila = porId.get(p.id);
    if (!fila) return [];
    const factura = conCategoria(aFactura(fila), porClave, porEmisor, propias, herencias.get(fila.id), limite);
    factura.emisorNuevo = p.emisorNuevo;
    if (p.alta) {
      factura.prioridad = "alta";
      factura.motivoPrioridad = p.motivo;
    }
    return [factura];
  });
}

// Las propuestas del motor para todas las facturas por revisar que se clasifican (filtro de confianza y tablero).
async function clasificarPendientes(supabase: Awaited<ReturnType<typeof supabaseServidor>>, propias: ReglasPropias) {
  const data = await todasLasFilas(
    () => supabase
      .from("factura")
      .select("id, relacion, rfc_emisor, rfc_receptor, tipo_comprobante, uso_cfdi, concepto(clave_prod_serv, descripcion)")
      .eq("estado_revision", "por_revisar")
      .order("id"),
    "No se pudieron leer las facturas",
  );
  const filas = (data as unknown as {
    id: string; relacion: "emitida" | "recibida"; rfc_emisor: string; rfc_receptor: string; tipo_comprobante: string;
    uso_cfdi: string; concepto: { clave_prod_serv: string; descripcion: string }[];
  }[]).filter((f) => seClasifica(f.tipo_comprobante));
  const [porClave, porEmisor] = await Promise.all([mapaClaveCategoria(), mapaReglasEmisor()]);
  const herencias = await getHerencias(supabase, notasPendientes(filas), porClave, porEmisor, propias);
  return filas.map((f) => {
    const contraparte = f.relacion === "recibida" ? f.rfc_emisor : f.rfc_receptor;
    return {
      id: f.id,
      conceptos: f.concepto.map((c) => clasificarConcepto({
        clave: c.clave_prod_serv, descripcion: c.descripcion, relacion: f.relacion, usoCfdi: f.uso_cfdi,
        tipoComprobante: f.tipo_comprobante, manual: porClave.get(c.clave_prod_serv), deEmisor: porEmisor.get(contraparte),
        emisorAprendido: propias.aprendidos?.has(contraparte), base: (propias.base ?? REGLAS_BASE)[c.clave_prod_serv],
        heredada: herencias.get(f.id), reglas: propias,
      })),
    };
  });
}

// Tablero (9.3): qué parte de los conceptos por revisar ya tiene categoría propuesta.
export async function getCoberturaPendiente() {
  const facturas = await clasificarPendientes(await supabaseServidor(), await getReglasPropias());
  return cobertura(facturas.flatMap((f) => f.conceptos));
}

// Bandeja de revisión (RF-31) paginada de 10 en 10 (B4), con los filtros generales y el orden de B2 (RF-08).
// T19: la base filtra, ordena, cuenta y pagina (supabase/51); aquí solo se piden los datos de la página.
export async function getFacturasPorRevisar(
  opciones: { filtros?: FiltrosBandeja; pagina?: number } = {},
): Promise<PaginaBandeja> {
  const supabase = await supabaseServidor();
  const { filtros = { orden: "prioridad" }, pagina: paginaPedida = 1 } = opciones;

  // T17: ?alerta= deja solo las que cuenta la cifra del tablero.
  let idsConAlerta: string[] | undefined;
  if (filtros.alerta) {
    const conAlerta = await getFacturasConAlerta();
    idsConAlerta = (filtros.alerta === "69b" ? conAlerta.lista69b : conAlerta.anomalias).map((f) => f.id);
  }
  const propias = await getReglasPropias();
  // 9.3: el filtro de confianza se calcula con el motor y la base recibe solo esas facturas.
  if (filtros.confianza) {
    const delNivel = (await clasificarPendientes(supabase, propias))
      .filter((f) => nivelDeFactura(f.conceptos) === filtros.confianza).map((f) => f.id);
    const permitidos = idsConAlerta && new Set(idsConAlerta);
    idsConAlerta = permitidos ? delNivel.filter((id) => permitidos.has(id)) : delNivel;
  }
  const enLaBase = await supabase.rpc("bandeja_pendientes", {
    p_filtros: filtrosParaLaBase(filtros, idsConAlerta),
    p_reglas: { ...reglasParaLaBase(propias), criterio: criterioParaLaBase(await getLimiteEfectivo()) },
    p_orden: filtros.orden, p_pagina: paginaPedida, p_por_pagina: POR_PAGINA,
  });
  if (!enLaBase.error) {
    const b = enLaBase.data as BandejaDeLaBase;
    const [porClave, porEmisor] = await Promise.all([mapaClaveCategoria(), mapaReglasEmisor()]);
    const enPagina = b.filas.map((f) => ({
      id: f.id, alta: Boolean(f.motivo_alta), motivo: f.motivo_alta ?? undefined, emisorNuevo: f.emisor_nuevo,
    }));
    return {
      facturas: await facturasDePagina(supabase, enPagina, porClave, porEmisor, propias),
      pagina: describirPagina(paginaPedida, b.total),
      ids: b.ids,
      porIa: 0, // todavía no hay sugerencias de IA
      porRegla: b.por_regla,
    };
  }
  if (!faltaLaFuncion(enLaBase.error.code)) throw new Error(`No se pudieron leer las facturas: ${enLaBase.error.message}`);

  // Sin el script 51 se calcula aquí, como antes.
  // 1) Todas las pendientes que coinciden con los filtros, pero solo lo necesario para ordenarlas: claves de sus
  //    conceptos, contraparte, fecha y total. Los datos completos se piden solo para la página (paso 4).
  // T19: la API entrega como máximo 1000 filas por consulta; se piden por tandas para que ninguna pendiente se quede
  // fuera de la cuenta ni del orden.
  const armar = () => {
  let consulta = supabase
    .from("factura")
    .select(
      `id, cliente_id, relacion, rfc_emisor, rfc_receptor, tipo_comprobante, emitido_en, total, estado_sat, uso_cfdi, concepto(clave_prod_serv, descripcion)${
        filtros.periodo ? ", periodo!inner(mes_anio)" : ""
      }`,
    )
    .eq("estado_revision", "por_revisar")
    .order("emitido_en", { ascending: false });
  if (filtros.cliente) consulta = consulta.eq("cliente_id", filtros.cliente);
  if (filtros.periodo) consulta = consulta.eq("periodo.mes_anio", filtros.periodo);
  // emisor y receptor ya vienen limpios (ver leerFiltros): sin %, _, comas, paréntesis ni comillas.
  // B3: el emisor se busca por RFC o por nombre, sin distinguir mayúsculas (ilike). El valor va entre comillas
  // dentro de .or() para que los espacios y los puntos del nombre ("J. GREGORIO") no rompan el filtro.
  if (filtros.emisor) {
    consulta = consulta.or(`rfc_emisor.ilike."%${filtros.emisor}%",nombre_emisor.ilike."%${filtros.emisor}%"`);
  }
  if (filtros.receptor) consulta = consulta.ilike("rfc_receptor", `%${filtros.receptor}%`);
  if (filtros.tipo) consulta = consulta.eq("tipo_comprobante", filtros.tipo);
  if (filtros.estadoSat === "sin_consultar") consulta = consulta.is("estado_sat", null);
  else if (filtros.estadoSat) consulta = consulta.eq("estado_sat", filtros.estadoSat);
  if (filtros.montoMin !== undefined) consulta = consulta.gte("total", filtros.montoMin);
  if (filtros.montoMax !== undefined) consulta = consulta.lte("total", filtros.montoMax);
  return consulta.order("id");
  };
  const data = await todasLasFilas(armar, "No se pudieron leer las facturas");
  const soloIds = idsConAlerta ? new Set(idsConAlerta) : null;
  const ligeras = (data as unknown as {
    id: string; cliente_id: string; relacion: "emitida" | "recibida"; rfc_emisor: string; rfc_receptor: string;
    tipo_comprobante: string; emitido_en: string; total: string; estado_sat: string | null; uso_cfdi: string;
    concepto: { clave_prod_serv: string; descripcion: string }[];
  }[]).filter((f) => !soloIds || soloIds.has(f.id));
  const contraparteDe = (f: { relacion: string; rfc_emisor: string; rfc_receptor: string }) =>
    f.relacion === "recibida" ? f.rfc_emisor : f.rfc_receptor;

  // 2) Cuántas facturas (no excluidas) tiene cada cliente con cada contraparte: si es 1, el emisor es nuevo.
  //    Solo se cuentan las contrapartes de las pendientes, no todas las facturas del despacho.
  const [porClave, porEmisor, conteo, alertas] = await Promise.all([
    mapaClaveCategoria(),
    mapaReglasEmisor(),
    conteoPorContraparte(supabase, ligeras.map((f) => ({ relacion: f.relacion, rfc: contraparteDe(f) }))),
    getFacturasConAlerta(),
  ]);

  const herencias = await getHerencias(supabase, notasPendientes(ligeras), porClave, porEmisor, propias);

  // 3) Prioridad (RF-31) de todas: primero las alertas urgentes, luego lo que bloquea el resumen.
  type Prioridad = {
    id: string; alta: boolean; sinCategoria: boolean; dudosa: boolean; motivo?: string; emisorNuevo: boolean; origen?: OrigenClasificacion;
    fecha: string; total: number;
  };
  const prioridades: Prioridad[] = ligeras.map((f) => {
    const deEmisor = porEmisor.get(contraparteDe(f));
    const elegidas = f.concepto.map((c) =>
      clasificarConcepto({
        clave: c.clave_prod_serv, descripcion: c.descripcion, relacion: f.relacion, usoCfdi: f.uso_cfdi, tipoComprobante: f.tipo_comprobante,
        manual: porClave.get(c.clave_prod_serv), deEmisor, base: (propias.base ?? REGLAS_BASE)[c.clave_prod_serv], heredada: herencias.get(f.id), reglas: propias,
      }),
    );
    // Los pagos y traslados no se clasifican: no les falta categoría.
    const sinCategoria = seClasifica(f.tipo_comprobante) && elegidas.some((e) => !e.categoria);
    const emisorNuevo = conteo.get(`${f.cliente_id}|${f.relacion}|${contraparteDe(f)}`) === 1;
    const dudosa = elegidas.some((e) => e.dudoso);
    const motivo = f.estado_sat === "cancelada" ? MOTIVOS_DE_PRIORIDAD.cancelada : alertas.urgentes?.[f.id];
    return {
      id: f.id,
      alta: Boolean(motivo),
      motivo,
      sinCategoria,
      dudosa,
      emisorNuevo,
      origen: origenDeFactura(new Set(elegidas.map(origenDeResultado))),
      fecha: f.emitido_en,
      total: Number(f.total),
    };
  });
  // Por prioridad (las altas primero y, en cada grupo, las más recientes) o el orden que eligió el contador (B2).
  const ordenadas = ordenarBandeja(prioridades, filtros.orden);

  // 4) La página: datos completos solo de sus facturas (B4).
  const pagina = describirPagina(paginaPedida, ordenadas.length);
  const facturas = await facturasDePagina(supabase, paginaDe(ordenadas, pagina.pagina), porClave, porEmisor, propias);

  return {
    facturas,
    pagina,
    ids: ordenadas.map((p) => p.id), // T9: el orden completo, para saber cuál sigue
    porIa: prioridades.filter((p) => p.origen === "ia").length,
    porRegla: prioridades.filter((p) => p.origen === "regla" || p.origen === "emisor" || p.origen === "base").length,
  };
}


// Todas las filas de una consulta, de 1000 en 1000 (T19).
async function todasLasFilas(
  consulta: () => { range: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }> },
  queFallo: string,
): Promise<unknown[]> {
  const filas: unknown[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta().range(desde, desde + 999);
    if (error) throw new Error(`${queFallo}: ${error.message}`);
    const tanda = (data ?? []) as unknown[];
    filas.push(...tanda);
    if (tanda.length < 1000) return filas;
  }
}

// Cuántas facturas no excluidas tiene cada cliente con cada contraparte, solo para las contrapartes pedidas.
// Clave del mapa: "cliente|relacion|rfc". Las consultas van en grupos para no armar URLs demasiado largas.
async function conteoPorContraparte(
  supabase: Awaited<ReturnType<typeof supabaseServidor>>,
  contrapartes: { relacion: "emitida" | "recibida"; rfc: string }[],
): Promise<Map<string, number>> {
  const conteo = new Map<string, number>();
  for (const relacion of ["recibida", "emitida"] as const) {
    const rfcs = [...new Set(contrapartes.filter((c) => c.relacion === relacion).map((c) => c.rfc))];
    const columna = relacion === "recibida" ? "rfc_emisor" : "rfc_receptor";
    for (let i = 0; i < rfcs.length; i += 150) {
      const data = await todasLasFilas(
        () => supabase
          .from("factura").select("cliente_id, rfc_emisor, rfc_receptor")
          .eq("relacion", relacion).neq("estado_revision", "excluido").in(columna, rfcs.slice(i, i + 150)).order("id"),
        "No se pudieron contar las facturas por proveedor",
      );
      for (const t of data as { cliente_id: string; rfc_emisor: string; rfc_receptor: string }[]) {
        const clave = `${t.cliente_id}|${relacion}|${relacion === "recibida" ? t.rfc_emisor : t.rfc_receptor}`;
        conteo.set(clave, (conteo.get(clave) ?? 0) + 1);
      }
    }
  }
  return conteo;
}

// Origen de la clasificación de una factura según el de sus conceptos, del más fuerte al más débil.
export function origenDeFactura(origenes: Set<OrigenClasificacion | undefined>): OrigenClasificacion | undefined {
  return origenes.has("regla") ? "regla"
    : origenes.has("emisor") ? "emisor"
      : origenes.has("base") ? "base"
        : origenes.has("division") ? "division"
          : undefined;
}

// Una factura en un listado (búsqueda por folio, facturas de un periodo): solo lo que se muestra en la fila.
export type FacturaListado = {
  id: string;
  clienteId: string;
  cliente: string;
  uuid: string;
  relacion: "emitida" | "recibida";
  contraparte: string;
  contraparteRfc: string;
  fecha: string;
  total: string;
  moneda: string;
  tipoCambio: number | null;
  estadoRevision: string;
  estadoSat: string | null;
};

const SELECCION_LISTADO =
  "id, cliente_id, uuid_fiscal, relacion, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, emitido_en, total, moneda, tipo_cambio, estado_revision, estado_sat, clientes(razon_social)";

type FilaListado = {
  id: string;
  cliente_id: string;
  uuid_fiscal: string;
  relacion: string;
  rfc_emisor: string;
  nombre_emisor: string | null;
  rfc_receptor: string;
  nombre_receptor: string | null;
  emitido_en: string;
  total: string;
  moneda: string;
  tipo_cambio: string | null;
  estado_revision: string;
  estado_sat: string | null;
  clientes: { razon_social: string } | { razon_social: string }[] | null;
};

const aFacturaListado = (f: FilaListado): FacturaListado => {
  const recibida = f.relacion === "recibida";
  return {
    id: f.id,
    clienteId: f.cliente_id,
    cliente: unaFila(f.clientes)?.razon_social ?? "",
    uuid: f.uuid_fiscal,
    relacion: recibida ? "recibida" : "emitida",
    contraparte: (recibida ? f.nombre_emisor : f.nombre_receptor) ?? (recibida ? f.rfc_emisor : f.rfc_receptor),
    contraparteRfc: recibida ? f.rfc_emisor : f.rfc_receptor,
    fecha: f.emitido_en,
    total: f.total,
    moneda: f.moneda,
    tipoCambio: f.tipo_cambio === null || f.tipo_cambio === undefined ? null : Number(f.tipo_cambio),
    estadoRevision: f.estado_revision,
    estadoSat: f.estado_sat,
  };
};

export const LIMITE_RESULTADOS_UUID = 50;

// Facturas del despacho cuyo folio fiscal coincide (B1), en cualquier estado de revisión.
// Un UUID completo se busca exacto; un fragmento, como parte del folio. Con clienteId, solo de ese cliente.
export async function buscarFacturasPorUuid(busqueda: BusquedaUuid, clienteId?: string): Promise<FacturaListado[]> {
  if (busqueda.tipo !== "completo" && busqueda.tipo !== "fragmento") return [];
  const supabase = await supabaseServidor();
  let consulta = supabase
    .from("factura")
    .select(SELECCION_LISTADO)
    .order("emitido_en", { ascending: false })
    .limit(LIMITE_RESULTADOS_UUID);
  consulta =
    busqueda.tipo === "completo"
      ? consulta.eq("uuid_fiscal", busqueda.uuid)
      : consulta.or(formasDeFragmento(busqueda.fragmento).map((f) => `uuid_fiscal.like.%${f}%`).join(","));
  if (clienteId) consulta = consulta.eq("cliente_id", clienteId);
  const { data, error } = await consulta;
  if (error) throw new Error(`No se pudo buscar el folio fiscal: ${error.message}`);
  return (data as unknown as FilaListado[]).map(aFacturaListado);
}

export type ConteoRevision = { porRevisar: number; aprobadas: number; excluidas: number; porConfirmar: number };

export type PeriodoCliente = {
  id: string;
  mesAnio: string;
  estado: "abierto" | "cerrado";
  cerradoEn: string | null;
  cerradoPor: string | null; // nombre de quien lo cerró (D4)
  facturas: number;
  conteo: ConteoRevision;
};

const contarPorEstado = (estados: string[]): ConteoRevision => ({
  porRevisar: estados.filter((e) => e === "por_revisar").length,
  aprobadas: estados.filter((e) => e === "clasificado").length,
  excluidas: estados.filter((e) => e === "excluido").length,
  porConfirmar: estados.filter((e) => e === "por_confirmar").length,
});

type FilaPeriodo = {
  id: string;
  mes_anio: string;
  estado: "abierto" | "cerrado";
  cerrado_en: string | null;
  usuario: { nombre: string } | null; // quien lo cerró (periodo.cerrado_por)
  factura: { estado_revision: string }[];
};

const aPeriodo = (p: FilaPeriodo): PeriodoCliente => ({
  id: p.id,
  mesAnio: p.mes_anio,
  estado: p.estado,
  cerradoEn: p.cerrado_en,
  cerradoPor: p.usuario?.nombre ?? null,
  facturas: p.factura.length,
  conteo: contarPorEstado(p.factura.map((f) => f.estado_revision)),
});

// Periodos mensuales del cliente (C2), del más reciente al más antiguo, con cuántas facturas tiene cada uno.
// Los crea la base al guardar cada factura (supabase/20-periodos.sql).
export async function getPeriodosCliente(clienteId: string): Promise<PeriodoCliente[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("periodo")
    .select("id, mes_anio, estado, cerrado_en, usuario(nombre), factura(estado_revision)")
    .eq("cliente_id", clienteId)
    .order("mes_anio", { ascending: false });
  if (error) throw new Error(`No se pudieron leer los periodos: ${error.message}`);
  return (data as unknown as FilaPeriodo[]).map(aPeriodo);
}

type FilaFacturaResumen = {
  forma_pago: string | null; uso_cfdi: string;
  metodo_pago?: string | null;
  id: string;
  tipo_comprobante: string;
  relacion: "emitida" | "recibida";
  moneda: string;
  tipo_cambio: string | null;
  estado_revision: string;
  estado_sat: string | null;
  motivo_exclusion: string | null;
  deducible: boolean | null;
  total: string;
  uuid_fiscal: string;
  emitido_en: string;
  rfc_emisor: string;
  nombre_emisor: string | null;
  rfc_receptor: string;
  nombre_receptor: string | null;
  concepto: {
    clave_prod_serv: string;
    descripcion: string;
    cantidad: string;
    unidad: string | null;
    importe: string;
    descuento?: string | null;
    categoria: { nombre: string; deducible_default: boolean; porcentaje_deducible?: string | number | null } | null;
    impuesto: { tipo: string; impuesto: string; tasa: string; importe: string }[];
  }[];
};

export type ExclusionDetalle = { id: string; motivo: string; descripcion: string };

// Una factura de la categoría elegida en el resumen (C10), con lo que aporta a esa fila.
export type FacturaDeCategoria = AporteFactura & {
  uuid: string;
  fecha: string;
  relacion: "emitida" | "recibida";
  tipoComprobante: string;
  contraparte: string;
  contraparteRfc: string;
};

// Resumen de un cliente en un periodo (C3), calculado con calcularResumen (src/lib/resumen.ts).
// La categoría de cada concepto es la que quedó fija al aprobar la factura.
// Con `categoria`, también devuelve las facturas que componen esa fila (C10).
// `facturas` son todas las del periodo con sus datos, para exportar el detalle (D1).
export async function getResumenPeriodo(
  clienteId: string,
  mesAnio: string,
  categoria?: { tipo: TipoFila; nombre: string },
): Promise<
  | {
      periodo: PeriodoCliente;
      resumen: ResumenPeriodo;
      excluidas: ExclusionDetalle[];
      facturasCategoria?: FacturaDeCategoria[];
      facturas: FacturaExportable[];
    }
  | undefined
> {
  const supabase = await supabaseServidor();
  const { data: periodo, error } = await supabase
    .from("periodo")
    .select("id, mes_anio, estado, cerrado_en, usuario(nombre), factura(estado_revision)")
    .eq("cliente_id", clienteId)
    .eq("mes_anio", mesAnio)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el periodo: ${error.message}`);
  if (!periodo) return undefined;

  const leerFacturas = (categoria: string) => supabase
    .from("factura")
    .select(
      `id, tipo_comprobante, relacion, moneda, tipo_cambio, estado_revision, estado_sat, motivo_exclusion, deducible, forma_pago, metodo_pago, uso_cfdi, total, uuid_fiscal, emitido_en, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, concepto(*, categoria(${categoria}), impuesto(tipo, impuesto, tasa, importe))`,
    )
    .eq("periodo_id", periodo.id)
    .order("emitido_en");
  let respuesta = await leerFacturas("nombre, deducible_default, porcentaje_deducible");
  // Sin el script 63 la columna del porcentaje no existe todavía.
  if (respuesta.error?.code === "42703") respuesta = await leerFacturas("nombre, deducible_default");
  const { data, error: errorFacturas } = respuesta;
  if (errorFacturas) throw new Error(`No se pudo calcular el resumen: ${errorFacturas.message}`);
  // CL-09: reglas de deducibilidad (efectivo, combustible, restaurantes, uso del CFDI).
  const porReglas = conReglasDeDeducibilidad({ cerrado: periodo.estado === "cerrado", cerradoEn: periodo.cerrado_en });
  const limiteEfectivo = await getLimiteEfectivo();
  const topeAutomovil = porReglas
    ? topeDelPeriodo(await getTopesDeAutomovil() ?? [], periodo.estado === "cerrado" ? periodo.cerrado_en : null)
    : undefined;
  const filas = data as unknown as FilaFacturaResumen[];
  // CL-14: sin el script 67 la columna no existe y la consulta no devuelve nada.
  const { data: delCliente } = await supabase.from("clientes").select("regimen_fiscal").eq("id", clienteId).maybeSingle();
  const regimen = porReglas ? (delCliente?.regimen_fiscal as string | null | undefined) : undefined;
  const sinComplemento = porReglas
    ? await getPpdPendientes(supabase, clienteId, filas, periodo.estado === "cerrado" ? periodo.cerrado_en : null)
    : new Set<string>();

  const facturas: FacturaExportable[] = filas.map((f) => ({
    id: f.id,
    ivaPendiente: sinComplemento.has(f.id),
    uuid: f.uuid_fiscal,
    fecha: f.emitido_en,
    rfcEmisor: f.rfc_emisor,
    nombreEmisor: f.nombre_emisor,
    rfcReceptor: f.rfc_receptor,
    nombreReceptor: f.nombre_receptor,
    tipoComprobante: f.tipo_comprobante,
    relacion: f.relacion,
    moneda: f.moneda,
    tipoCambio: f.tipo_cambio === null ? null : Number(f.tipo_cambio), // L7
    estadoRevision: f.estado_revision,
    estadoSat: f.estado_sat,
    motivoExclusion: f.motivo_exclusion,
    total: Number(f.total),
    conceptos: f.concepto.map((c) => {
      // A7: la marca de la factura gana sobre la de la categoría.
      const porcentaje = porReglas
        ? porcentajeDeducible({
            marca: f.deducible, categoria: c.categoria?.nombre, deducibleCategoria: c.categoria?.deducible_default,
            porcentajeCategoria: c.categoria?.porcentaje_deducible == null ? null : Number(c.categoria.porcentaje_deducible),
            formaPago: f.forma_pago, usoCfdi: f.uso_cfdi, limiteEfectivo, regimen,
            totalEnPesos: f.moneda === "MXN" ? Number(f.total) : Number(f.total) * Number(f.tipo_cambio ?? 0),
            topeAutomovil, clave: c.clave_prod_serv, unidad: c.unidad, emitidoEn: f.emitido_en,
            unitarioEnPesos: ((Number(c.importe) - Number(c.descuento ?? 0)) / (Number(c.cantidad) || 1)) * (f.moneda === "MXN" ? 1 : Number(f.tipo_cambio ?? 0)),
          }).porcentaje
        : esDeducible(f.deducible, c.categoria?.deducible_default) ? 100 : 0;
      return {
      descripcion: c.descripcion,
      importe: Number(c.importe) - Number(c.descuento ?? 0), // el resumen suma sin el descuento
      categoria: c.categoria?.nombre ?? null,
      deducible: porcentaje > 0,
      porcentaje,
      impuestos: c.impuesto.map((i) => ({ tipo: i.tipo, impuesto: i.impuesto, tasa: Number(i.tasa), importe: Number(i.importe) })),
    };
    }),
  }));
  const resumen = calcularResumen(facturas);

  const porId = new Map(filas.map((f) => [f.id, f]));
  // Con quién es la factura: el emisor si la recibió el cliente, el receptor si la emitió.
  const contraparteDe = (f: FilaFacturaResumen) => {
    const recibida = f.relacion === "recibida";
    const rfc = recibida ? f.rfc_emisor : f.rfc_receptor;
    return { nombre: (recibida ? f.nombre_emisor : f.nombre_receptor) ?? rfc, rfc };
  };
  const excluidas = resumen.excluidas.map((e) => {
    const f = porId.get(e.id)!;
    return { ...e, descripcion: `${contraparteDe(f).nombre} · ${dinero(f.total, f.moneda)}` };
  });

  const facturasCategoria = categoria
    ? facturasDeCategoria(facturas, categoria.tipo, categoria.nombre).map((a) => {
        const f = porId.get(a.id)!;
        const { nombre, rfc } = contraparteDe(f);
        return {
          ...a,
          uuid: f.uuid_fiscal,
          fecha: f.emitido_en,
          relacion: f.relacion,
          tipoComprobante: f.tipo_comprobante,
          contraparte: nombre,
          contraparteRfc: rfc,
        };
      })
    : undefined;

  return { periodo: aPeriodo(periodo as unknown as FilaPeriodo), resumen, excluidas, facturasCategoria, facturas };
}

export type OpcionPeriodo = { mesAnio: string; estado: "abierto" | "cerrado" };

// Periodos de todos los clientes del despacho, del más reciente al más antiguo (C6: selector del resumen).
// Una sola consulta; RLS limita a tu despacho.
export async function getPeriodosPorCliente(): Promise<Record<string, OpcionPeriodo[]>> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("periodo")
    .select("cliente_id, mes_anio, estado")
    .order("mes_anio", { ascending: false });
  if (error) throw new Error(`No se pudieron leer los periodos: ${error.message}`);
  const porCliente: Record<string, OpcionPeriodo[]> = {};
  for (const p of data) (porCliente[p.cliente_id] ??= []).push({ mesAnio: p.mes_anio, estado: p.estado });
  return porCliente;
}

// Un periodo del cliente con sus facturas, de la más reciente a la más antigua.
// Las facturas van de 10 en 10 (B4); los conteos por estado son de todo el periodo.
export async function getPeriodoCliente(
  clienteId: string,
  mesAnio: string,
  paginaPedida = 1,
): Promise<{ periodo: PeriodoCliente; facturas: FacturaListado[]; pagina: Pagina } | undefined> {
  const supabase = await supabaseServidor();
  const { data: periodo, error } = await supabase
    .from("periodo")
    .select("id, mes_anio, estado, cerrado_en, usuario(nombre), factura(estado_revision)")
    .eq("cliente_id", clienteId)
    .eq("mes_anio", mesAnio)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el periodo: ${error.message}`);
  if (!periodo) return undefined;
  const { desde, hasta } = rangoDePagina(Math.max(1, paginaPedida));
  const { data: facturas, error: errorFacturas, count } = await supabase
    .from("factura")
    .select(SELECCION_LISTADO, { count: "exact" })
    .eq("periodo_id", periodo.id)
    .order("emitido_en", { ascending: false })
    .order("id")
    .range(desde, hasta);
  if (errorFacturas) throw new Error(`No se pudieron leer las facturas del periodo: ${errorFacturas.message}`);
  return {
    periodo: aPeriodo(periodo as unknown as FilaPeriodo),
    facturas: (facturas as unknown as FilaListado[]).map(aFacturaListado),
    pagina: describirPagina(paginaPedida, count ?? 0),
  };
}

// Clave → nombre de la categoría que el contador asignó en este despacho.
export async function mapaClaveCategoria(): Promise<Map<string, string>> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("clave_categoria").select("clave, categoria(nombre)");
  if (error) throw new Error(`No se pudo leer el mapeo de claves: ${error.message}`);
  return new Map(
    data.map((m) => [m.clave as string, (m.categoria as unknown as { nombre: string }).nombre]),
  );
}

// RFC → nombre de la categoría de la regla por emisor de este despacho.
export async function mapaReglasEmisor(): Promise<Map<string, string>> {
  const supabase = await supabaseServidor();
  const [{ data, error }, conocidos] = await Promise.all([
    supabase.from("regla_emisor").select("rfc, categoria(nombre)"),
    supabase.from("emisor_conocido").select("rfc, categoria(nombre)"), // sin el script 67 no hay catálogo
  ]);
  if (error) throw new Error(`No se pudieron leer las reglas por emisor: ${error.message}`);
  return new Map(
    [...(conocidos.data ?? []), ...data].map((r) => [r.rfc as string, (r.categoria as unknown as { nombre: string }).nombre]),
  );
}

// Lo que cada nota de crédito pendiente hereda de las facturas que corrige (relación 01 ya enlazada en el
// repositorio). Si la consulta falla, la nota se clasifica como una factura normal.
async function getHerencias(
  supabase: Awaited<ReturnType<typeof supabaseServidor>>,
  notas: string[],
  porClave: Map<string, string>,
  porEmisor: Map<string, string>,
  propias: ReglasPropias,
): Promise<Map<string, Herencia>> {
  const herencias = new Map<string, Herencia>();
  for (let i = 0; i < notas.length; i += 150) {
    const { data: relaciones, error } = await supabase
      .from("factura_relacion").select("factura_id, factura_relacionada_id")
      .in("factura_id", notas.slice(i, i + 150)).eq("tipo_relacion", "01").not("factura_relacionada_id", "is", null);
    if (error || !relaciones?.length) continue;
    const { data, error: errorOriginales } = await supabase
      .from("factura").select(SELECCION_FACTURA).in("id", relaciones.map((r) => r.factura_relacionada_id as string));
    if (errorOriginales) continue;
    const originales = new Map(
      (data as unknown as FilaFacturaCompleta[]).map((f) => [f.id, conCategoria(aFactura(f), porClave, porEmisor, propias)]),
    );
    for (const nota of new Set(relaciones.map((r) => r.factura_id as string))) {
      const suyas = relaciones.flatMap((r) => (r.factura_id === nota ? (originales.get(r.factura_relacionada_id as string) ?? []) : []));
      const herencia = categoriaHeredada(suyas.flatMap((f) => f.conceptos), suyas.map((f) => f.uuidFiscal).join(", "));
      if (herencia) herencias.set(nota, herencia);
    }
  }
  return herencias;
}

const notasPendientes = (filas: { id: string; tipo_comprobante: string; estado_revision?: string }[]) =>
  filas.filter((f) => f.tipo_comprobante === "E" && f.estado_revision !== "clasificado").map((f) => f.id);

// Cada concepto se clasifica solo, con el orden de elegirCategoria (categorias-por-defecto.ts):
// clave asignada a mano, regla por emisor, regla base, sugerencia por la clave y sin clasificar,
// tomando solo categorías de ingreso en emitidas y de gasto en recibidas.
function conCategoria(
  factura: Factura,
  porClave: Map<string, string>,
  porEmisor: Map<string, string>,
  propias: ReglasPropias,
  heredada?: Herencia, // notas de crédito: la categoría de la factura que corrigen
  limiteEfectivo?: number,
): Factura {
  // En recibidas el emisor es el proveedor; en emitidas, el cliente que recibe la factura.
  const contraparte = factura.relacion === "recibida" ? factura.emisorRfc : factura.receptorRfc;
  const deEmisor = porEmisor.get(contraparte);

  factura.conceptos = factura.conceptos.map((c): Concepto => {
    // Una factura aprobada conserva la categoría que se fijó al aprobarla.
    if (factura.estadoRevision === "clasificado") {
      return { ...c, categoria: c.categoriaGuardada ?? undefined, origen: undefined };
    }
    const r = clasificarConcepto({
      clave: c.claveProdServ,
      descripcion: c.descripcion,
      relacion: factura.relacion,
      tipoComprobante: factura.tipoComprobante,
      manual: porClave.get(c.claveProdServ),
      deEmisor,
      emisorAprendido: propias.aprendidos?.has(contraparte),
      usoCfdi: factura.usoCfdi,
      formaPago: factura.formaPago,
      totalEnPesos: factura.moneda === "MXN" ? Number(factura.total) : undefined,
      limiteEfectivo,
      base: (propias.base ?? REGLAS_BASE)[c.claveProdServ],
      heredada,
      reglas: propias,
      importeEnPesos: factura.moneda === "MXN" ? c.importe - (c.descuento ?? 0)
        : factura.tipoCambio ? (c.importe - (c.descuento ?? 0)) * factura.tipoCambio : undefined,
    });
    return {
      ...c, categoria: r.categoria, origen: origenDeResultado(r),
      capa: r.capa, confianza: r.confianza, motivo: r.motivo, dudoso: r.dudoso, alternativas: r.alternativas, alertas: r.alertas,
    };
  });

  const sinCategoria = factura.conceptos.filter((c) => !c.categoria).length;
  const nombres = new Set(factura.conceptos.flatMap((c) => (c.categoria ? [c.categoria] : [])));
  factura.categoriaPropuesta = !seClasifica(factura.tipoComprobante)
    ? "No se clasifica"
    : nombres.size === 0
      ? "Sin clasificar"
      : sinCategoria > 0
        ? `Faltan ${sinCategoria} de ${factura.conceptos.length} conceptos`
        : nombres.size === 1
          ? [...nombres][0]
          : "Varias categorías";

  factura.clasificacionDudosa = factura.conceptos.some((c) => c.dudoso);
  factura.origenClasificacion = origenDeFactura(new Set(factura.conceptos.map((c) => c.origen)));
  return factura;
}

export type ReglaEmisor = { rfc: string; categoriaId: string; categoria: string };

// Reglas por emisor del despacho, para la pantalla de reglas.
export async function getReglasEmisor(): Promise<ReglaEmisor[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("regla_emisor")
    .select("rfc, categoria_id, categoria(nombre)")
    .order("rfc");
  if (error) throw new Error(`No se pudieron leer las reglas por emisor: ${error.message}`);
  return data.map((r) => ({
    rfc: r.rfc,
    categoriaId: r.categoria_id,
    categoria: (r.categoria as unknown as { nombre: string }).nombre,
  }));
}

export async function getFacturaPorId(id: string): Promise<Factura | undefined> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("factura")
    .select(SELECCION_FACTURA)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer la factura: ${error.message}`);
  if (!data) return undefined;
  const [porClave, porEmisor] = await Promise.all([mapaClaveCategoria(), mapaReglasEmisor()]);
  const fila = data as unknown as FilaFacturaCompleta;
  const propias = await getReglasPropias();
  const herencias = await getHerencias(supabase, notasPendientes([fila]), porClave, porEmisor, propias);
  return conCategoria(aFactura(fila), porClave, porEmisor, propias, herencias.get(fila.id), await getLimiteEfectivo());
}

export type Categoria = {
  id: string; nombre: string; deducibleDefault: boolean;
  grupo?: string | null; porcentajeDeducible?: number | null; esInversion?: boolean; // supabase/63
  padreId?: string | null; // supabase/68
};

// Categorías del despacho (no las de un cliente en particular).
// Categorías del despacho; con clienteId, también las propias de ese cliente.
export async function getCategorias(clienteId?: string): Promise<Categoria[]> {
  const supabase = await supabaseServidor();
  const leer = (columnas: string) => supabase
    .from("categoria")
    .select(columnas)
    .or(clienteId ? `cliente_id.is.null,cliente_id.eq.${clienteId}` : "cliente_id.is.null")
    .order("nombre");
  let respuesta = await leer("id, nombre, deducible_default, grupo, porcentaje_deducible, es_inversion, padre_id");
  // Sin los scripts 63 y 68 esas columnas no existen todavía.
  if (respuesta.error?.code === "42703") respuesta = await leer("id, nombre, deducible_default, grupo, porcentaje_deducible, es_inversion");
  if (respuesta.error?.code === "42703") respuesta = await leer("id, nombre, deducible_default");
  const { data, error } = respuesta;
  if (error) throw new Error(`No se pudieron leer las categorías: ${error.message}`);
  return (data as unknown as {
    id: string; nombre: string; deducible_default: boolean;
    grupo?: string | null; porcentaje_deducible?: string | number | null; es_inversion?: boolean; padre_id?: string | null;
  }[]).map((c) => ({
    id: c.id, nombre: c.nombre, deducibleDefault: c.deducible_default, grupo: c.grupo,
    porcentajeDeducible: c.porcentaje_deducible == null ? null : Number(c.porcentaje_deducible), esInversion: c.es_inversion,
    padreId: c.padre_id,
  }));
}

// porDefecto: la categoría viene de una sugerencia automática (regla base o división) y el contador aún no la eligió.
export type ClaveEnUso = {
  clave: string;
  descripcion: string;
  categoriaId: string | null;
  porDefecto: boolean;
  emitidas: number; // facturas emitidas (ingresos) con esta clave
  recibidas: number; // facturas recibidas (gastos) con esta clave
  pendientes: number; // facturas por revisar o por confirmar: cambian si cambia la clave (A5)
  aprobadas: number; // facturas aprobadas: conservan su categoría (A5)
  aviso?: string; // la categoría asignada a mano no aplica a una parte de las facturas
};

// Solo las claves que aparecen en facturas del despacho, no las 52 mil del catálogo.
// De 10 en 10 (B4): conteos, descripciones y asignaciones solo de las claves de la página.
export async function getClavesEnUso(paginaPedida = 1): Promise<{ claves: ClaveEnUso[]; pagina: Pagina }> {
  const supabase = await supabaseServidor();
  const { desde, hasta } = rangoDePagina(Math.max(1, paginaPedida));
  const { data: usadas, error, count } = await supabase
    .from("claves_en_uso").select("clave", { count: "exact" }).order("clave").range(desde, hasta);
  if (error) throw new Error(`No se pudieron leer las claves: ${error.message}`);
  const pagina = describirPagina(paginaPedida, count ?? 0);
  const claves = usadas.map((u) => u.clave as string);
  if (claves.length === 0) return { claves: [], pagina };

  const [catalogo, mapeo, usos, categorias] = await Promise.all([
    supabase.from("cat_clave_prod_serv").select("clave, descripcion").in("clave", claves),
    supabase.from("clave_categoria").select("clave, categoria_id").in("clave", claves),
    supabase
      .from("concepto")
      .select("clave_prod_serv, factura!inner(id, relacion, estado_revision)")
      .in("clave_prod_serv", claves),
    getCategorias(),
  ]);
  if (catalogo.error || mapeo.error || usos.error) throw new Error("No se pudo leer el mapeo de claves");

  const descripciones = new Map(catalogo.data.map((c) => [c.clave, c.descripcion]));
  const asignadas = new Map(mapeo.data.map((m) => [m.clave, m.categoria_id]));
  const idPorNombre = new Map(categorias.map((c) => [c.nombre, c.id]));
  const nombrePorId = new Map(categorias.map((c) => [c.id, c.nombre]));
  // Facturas distintas de cada clave (una factura con varios conceptos de la misma clave cuenta una vez):
  // emitidas y recibidas, y pendientes y aprobadas (A5). Las excluidas no cuentan como pendientes ni aprobadas.
  type Conteo = { emitidas: Set<string>; recibidas: Set<string>; pendientes: Set<string>; aprobadas: Set<string> };
  const conteos = new Map<string, Conteo>();
  for (const u of usos.data as unknown as {
    clave_prod_serv: string;
    factura: { id: string; relacion: string; estado_revision: string };
  }[]) {
    const c = conteos.get(u.clave_prod_serv) ?? {
      emitidas: new Set<string>(), recibidas: new Set<string>(), pendientes: new Set<string>(), aprobadas: new Set<string>(),
    };
    (u.factura.relacion === "emitida" ? c.emitidas : c.recibidas).add(u.factura.id);
    if (u.factura.estado_revision === "clasificado") c.aprobadas.add(u.factura.id);
    else if (u.factura.estado_revision === "por_revisar" || u.factura.estado_revision === "por_confirmar") {
      c.pendientes.add(u.factura.id);
    }
    conteos.set(u.clave_prod_serv, c);
  }
  const conteo = new Map(
    [...conteos].map(([clave, c]) => [
      clave,
      { emitidas: c.emitidas.size, recibidas: c.recibidas.size, pendientes: c.pendientes.size, aprobadas: c.aprobadas.size },
    ]),
  );

  const propias = await getReglasPropias();
  const lista = claves.map((clave): ClaveEnUso => {
    const { emitidas, recibidas, pendientes, aprobadas } =
      conteo.get(clave) ?? { emitidas: 0, recibidas: 0, pendientes: 0, aprobadas: 0 };
    const asignada = asignadas.get(clave) ?? null;
    // Si la clave solo aparece en emitidas, la sugerencia es de ingreso; si no, la de gasto de siempre.
    const sugerida =
      emitidas > 0 && recibidas === 0
        ? categoriaDeIngresoDeClave(clave)
        : ((propias.base ?? REGLAS_BASE)[clave] ?? categoriaSugeridaDeClave(clave, propias.prefijos, propias.tabla));
    const sugeridaId = sugerida ? (idPorNombre.get(sugerida) ?? null) : null;

    // La categoría asignada a mano solo aplica a las facturas de su lado (ingreso o gasto).
    let aviso: string | undefined;
    const nombreAsignada = asignada ? nombrePorId.get(asignada) : undefined;
    if (nombreAsignada) {
      const deIngreso = esCategoriaDeIngreso(nombreAsignada);
      if (!deIngreso && emitidas > 0) {
        aviso = `Es una categoría de gasto: no se aplica a ${emitidas === 1 ? "la factura emitida" : `las ${emitidas} facturas emitidas`} con esta clave, que se proponen como "${categoriaDeIngresoDeClave(clave)}".`;
      } else if (deIngreso && recibidas > 0) {
        aviso = `Es una categoría de ingreso: no se aplica a ${recibidas === 1 ? "la factura recibida" : `las ${recibidas} facturas recibidas`} con esta clave.`;
      }
    }

    return {
      clave,
      descripcion: descripciones.get(clave) ?? "Clave no encontrada en el catálogo",
      categoriaId: asignada ?? sugeridaId,
      porDefecto: asignada === null && sugeridaId !== null,
      emitidas,
      recibidas,
      pendientes,
      aprobadas,
      aviso,
    };
  });
  return { claves: lista, pagina };
}

// Enlace vigente del cliente (RF-04). La contraseña no se guarda en claro, así que aquí solo se devuelve el token y la
// fecha de vencimiento.
export async function getEnlaceEnvio(clienteId: string): Promise<{ token: string; venceEn: string } | null> {
  // La tabla del enlace solo se lee con la clave de servicio (salta RLS). Antes se comprueba con la sesión, sin depender
  // de que la página ya lo haya hecho: que quien pregunta sea administrador o contador (G9) y que el cliente sea de su
  // despacho (G1). A un auxiliar nunca se le devuelve el token.
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (yo?.rol !== "administrador" && yo?.rol !== "contador") return null;
  const { data: propio } = await supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
  if (!propio) return null;
  const { data } = await supabaseAdmin()
    .from("enlace_acceso").select("token, vence_en").eq("cliente_id", clienteId).maybeSingle();
  return data ? { token: data.token, venceEn: data.vence_en } : null;
}

// Facturas de la bandeja de entrada cuyo RFC no coincide con ningún cliente (RF-01).
export type ArchivoDeEntrada = { id: string; nombre: string; motivo: string; recibido: string };

// T4: los descartados no salen aquí; se consultan con `descartados`.
export async function getArchivosSinCliente(descartados = false): Promise<ArchivoDeEntrada[]> {
  const supabase = await supabaseServidor();
  const base = () => supabase
    .from("archivo")
    .select("id, ruta_original, motivo_error, recibido_en")
    .is("cliente_id", null)
    .order("recibido_en", { ascending: false });
  let { data, error } = await (descartados
    ? supabase.from("archivo").select("id, ruta_original, motivo_error:motivo_descarte, recibido_en")
      .is("cliente_id", null).not("descartado_en", "is", null).order("descartado_en", { ascending: false })
    : base().is("descartado_en", null));
  // Base sin el script 45: todavía no hay descartes.
  if (error?.code === "42703") ({ data, error } = descartados ? { data: [], error: null } : await base());
  if (error) throw new Error(`No se pudo leer la bandeja de entrada: ${error.message}`);
  return (data ?? []).map((a) => ({
    id: a.id,
    nombre: a.ruta_original.split("/").pop() ?? a.ruta_original,
    motivo: a.motivo_error ?? "",
    recibido: a.recibido_en,
  }));
}

// Cambios de estado de un archivo, del más antiguo al más reciente (RF-06).
export async function getHistorialArchivo(archivoId: string) {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("archivo_historial").select("estado, motivo, ocurrido_en")
    .eq("archivo_id", archivoId).order("ocurrido_en");
  if (error) throw new Error(`No se pudo leer el historial: ${error.message}`);
  return data ?? [];
}

// CFDI que esta factura relaciona (notas de crédito, sustituciones) y si ya están en el repositorio (S2-07).
export async function getRelacionesArchivo(archivoId: string) {
  const supabase = await supabaseServidor();
  const { data: factura } = await supabase.from("factura").select("id").eq("archivo_id", archivoId).maybeSingle();
  if (!factura) return [];
  const { data, error } = await supabase
    .from("factura_relacion").select("tipo_relacion, uuid_relacionado, factura_relacionada_id")
    .eq("factura_id", factura.id);
  if (error) throw new Error(`No se pudieron leer los CFDI relacionados: ${error.message}`);
  return data ?? [];
}

// Cambios de categoría de los conceptos de una factura, del más reciente al más antiguo (RF-32).
export type CambioCategoria = {
  categoria_anterior: string | null;
  categoria_nueva: string;
  cambiado_en: string;
  cambiado_por: string; // nombre de quien hizo el cambio (A8)
  concepto: string; // descripción del concepto que cambió
};

// Historial de reclasificaciones de los conceptos de una factura (RF-32, A8): categoría anterior, nueva,
// cuándo y quién. Se registra al aprobar con "Corregir" (aprobarFactura). RLS limita a tu despacho.
export async function getHistorialClasificacion(conceptoIds: string[]): Promise<CambioCategoria[]> {
  if (conceptoIds.length === 0) return [];
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("clasificacion_historial")
    .select("categoria_anterior, categoria_nueva, cambiado_en, usuario(nombre), concepto(descripcion)")
    .in("concepto_id", conceptoIds)
    .order("cambiado_en", { ascending: false });
  if (error) throw new Error(`No se pudo leer el historial de categorías: ${error.message}`);
  return (data ?? []).map((h) => ({
    categoria_anterior: h.categoria_anterior,
    categoria_nueva: h.categoria_nueva,
    cambiado_en: h.cambiado_en,
    cambiado_por: unaFila(h.usuario as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "Usuario no disponible",
    concepto: unaFila(h.concepto as { descripcion: string } | { descripcion: string }[] | null)?.descripcion ?? "",
  }));
}

// Categorías propias de un cliente (RF-29). Las del despacho se leen con getCategorias.
export async function getCategoriasDeCliente(clienteId: string): Promise<Categoria[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("categoria").select("id, nombre, deducible_default")
    .eq("cliente_id", clienteId).order("nombre");
  if (error) throw new Error(`No se pudieron leer las categorías del cliente: ${error.message}`);
  return data.map((c) => ({ id: c.id, nombre: c.nombre, deducibleDefault: c.deducible_default }));
}

// Factura que se leyó de un archivo (XML o PDF), o undefined si el archivo no tiene factura.
export async function getFacturaDeArchivo(archivoId: string): Promise<Factura | undefined> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("factura").select("id").eq("archivo_id", archivoId).maybeSingle();
  return data ? getFacturaPorId(data.id) : undefined;
}

// Totales por categoría de un cliente, solo de facturas aprobadas (RF-39, versión preliminar).
// Ingreso = factura emitida por el cliente; gasto = factura recibida por el cliente.
export type FilaCategoria = { tipo: "Ingreso" | "Gasto"; categoria: string; facturas: number; subtotal: number; ivaTrasladado: number };

export async function getResumenCategoriasCliente(clienteId: string): Promise<FilaCategoria[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("factura")
    .select("id, relacion, concepto(importe, categoria(nombre), impuesto(tipo, impuesto, importe))")
    .eq("cliente_id", clienteId)
    .eq("estado_revision", "clasificado");
  if (error) throw new Error(`No se pudo calcular el resumen: ${error.message}`);

  const mapa = new Map<string, FilaCategoria & { ids: Set<string> }>();
  for (const f of (data ?? []) as unknown as {
    id: string;
    relacion: string;
    concepto: { importe: string; categoria: { nombre: string } | null; impuesto: { tipo: string; impuesto: string; importe: string }[] }[];
  }[]) {
    const tipo: "Ingreso" | "Gasto" = f.relacion === "emitida" ? "Ingreso" : "Gasto";
    for (const c of f.concepto) {
      const categoria = c.categoria?.nombre ?? "Sin categoría";
      const clave = `${tipo}|${categoria}`;
      const fila = mapa.get(clave) ?? { tipo, categoria, facturas: 0, subtotal: 0, ivaTrasladado: 0, ids: new Set<string>() };
      fila.ids.add(f.id);
      fila.subtotal += Number(c.importe);
      fila.ivaTrasladado += c.impuesto
        .filter((i) => i.tipo === "trasladado" && i.impuesto === "IVA")
        .reduce((s, i) => s + Number(i.importe), 0);
      mapa.set(clave, fila);
    }
  }
  return [...mapa.values()]
    .map(({ ids, ...fila }) => ({ ...fila, facturas: ids.size }))
    .sort((a, b) => a.tipo.localeCompare(b.tipo) || b.subtotal - a.subtotal);
}

// O-14: cuántas facturas incluidas del periodo no tienen una consulta reciente al SAT.
export async function getSinConsultaSat(periodoId: string, horas: number): Promise<number> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("factura").select("estado_revision, fecha_consulta_sat").eq("periodo_id", periodoId).eq("estado_revision", "clasificado");
  if (error) throw new Error(`No se pudo leer la consulta al SAT del periodo: ${error.message}`);
  return sinConsultaReciente(data, new Date(), horas);
}
