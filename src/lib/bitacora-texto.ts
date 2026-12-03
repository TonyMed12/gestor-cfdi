// Detalle de la bitácora en palabras (D6). Para exportaciones y cierres de periodo, y para los cambios en un periodo
// cerrado (D4); lo demás se muestra como antes. Sin dependencias de Next, para probarlo solo (pruebas/bitacora-texto.test.mjs).
import { CAMPOS_CORREGIBLES, esCorregible, valorParaEditar } from "./correccion-lectura.ts";
import { NOMBRE_ROL } from "./usuarios.ts";

// Nombre de cada acción, para la pantalla y la exportación (D7).
export const ACCIONES: Record<string, string> = {
  subio: "Subió un archivo",
  aprobo: "Aprobó la clasificación",
  corrigio: "Corrigió la clasificación",
  rechazo: "Rechazó una factura", // filtro: en la base es "corrigio" con decision = rechazada (C-16)
  lectura: "Corrigió o confirmó una lectura",
  deducibilidad: "Cambió la deducibilidad",
  exporto: "Exportó",
  cerro_periodo: "Cerró un periodo",
  aviso_cliente: "Generó un aviso al cliente", // I2
  configuro: "Cambió la configuración", // I3, F3
  elimino_cliente: "Eliminó los datos de un cliente", // D5
  restablecio_contrasena: "Restableció una contraseña", // T3
  cambio_rol: "Cambió el rol de una persona", // T3
  asigno_archivo: "Asignó un archivo sin cliente", // T4
  descarto_archivo: "Descartó un archivo sin cliente", // T4
  confirmo_automaticamente: "Confirmación automática", // T5
  edito_cliente: "Cambió los datos de un cliente", // T8
  reconsulto_sat: "Volvió a consultar al SAT", // T15
  reintento_lectura: "Reintentó una lectura",
  genero_enlace: "Generó un enlace de envío",
  cambio_categoria: "Cambió una categoría",
  cambio_clave: "Cambió la categoría de claves del SAT",
  cambio_regla: "Cambió una regla de clasificación",
  creo_usuario: "Creó un usuario",
  aprobo_automaticamente: "Aprobación automática", // O-17
  devolvio_a_revision: "Devolvió una factura a revisión",
  quito_app_codigos: "Quitó la app de códigos de una persona", // O-06
  cambio_dos_pasos: "Cambió la verificación en dos pasos",
};

// T10: "Corrigió o rechazó" agrupa varias cosas en la base; en cada fila se dice cuál fue (la confirmación de una
// lectura no es ni corrección ni rechazo).
export function nombreAccion(accion: string, detalle?: unknown): string {
  const d = (detalle ?? {}) as Record<string, unknown>;
  if (accion === "corrigio") {
    if (d.lectura === "confirmada") return "Confirmó una lectura";
    if (d.lectura === "correccion") return "Corrigió una lectura";
    if (d.decision === "rechazada") return "Rechazó una factura";
    if ("deducible" in d) return "Cambió la deducibilidad";
    return "Corrigió la clasificación";
  }
  return ACCIONES[accion] ?? accion;
}

const FORMATOS: Record<string, string> = { csv: "CSV", xlsx: "Excel", pdf: "PDF" };

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const mes = (mesAnio: unknown) => {
  const m = typeof mesAnio === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mesAnio) : null;
  return m ? `${MESES[Number(m[2]) - 1]} ${m[1]}` : "un periodo";
};
const facturas = (n: unknown) => (typeof n === "number" ? (n === 1 ? "1 factura" : `${n} facturas`) : null);

// T15: lo que se muestra en la columna "Detalle". Nunca datos crudos: si no hay una descripción propia, una frase
// con la acción y el cliente.
export function textoDetalle(accion: string, detalle: Record<string, unknown> | null, clientes: Map<string, string> = new Map()): string {
  const propio = describirDetalle(accion, detalle, clientes);
  if (propio) return propio;
  if (!detalle) return "—";
  const cliente = typeof detalle.cliente_id === "string" ? clientes.get(detalle.cliente_id) : undefined;
  const texto = (v: unknown) => (typeof v === "string" && v ? v : null);
  const n = detalle.conceptos_corregidos;
  const partes = [
    detalle.decision === "rechazada" ? "Factura rechazada" : null,
    typeof n === "number" && n > 0 ? (n === 1 ? "1 concepto corregido" : `${n} conceptos corregidos`) : null,
    texto(detalle.motivo) && `Motivo: ${detalle.motivo}`,
    typeof detalle.deducible === "string" ? `Deducibilidad: ${{ si: "deducible", no: "no deducible" }[detalle.deducible] ?? "según la categoría"}` : null,
    texto(detalle.nombre), texto(detalle.rfc) && `RFC ${detalle.rfc}`, texto(detalle.clave) && `Clave ${detalle.clave}`,
    typeof detalle.claves === "number" ? `${detalle.claves} claves` : null,
    texto(detalle.cambio), texto(detalle.archivo), texto(detalle.resultado),
  ].filter(Boolean);
  const base = partes.length ? partes.join(" · ") : nombreAccion(accion, detalle);
  return cliente ? `${base} (${cliente})` : base;
}

// `clientes`: id → razón social, para mostrar el nombre en lugar del id.
export function describirDetalle(
  accion: string,
  detalle: Record<string, unknown> | null,
  clientes: Map<string, string> = new Map(),
): string | null {
  if (!detalle) return null;
  const cliente = typeof detalle.cliente_id === "string" ? clientes.get(detalle.cliente_id) : undefined;
  const de = cliente ? ` de ${cliente}` : "";

  // D7: la bitácora también registra cuando se descarga a sí misma.
  if (accion === "exporto" && detalle.tipo === "bitacora") {
    const n = typeof detalle.registros === "number" ? detalle.registros : null;
    return `Bitácora en CSV${n === null ? "" : n === 1 ? " (1 registro)" : ` (${n} registros)`}`;
  }
  // I2: aviso de faltantes e ilegibles. "Generó" no es "envió": sin servicio de correo no se sabe si se mandó.
  if (accion === "aviso_cliente") {
    const medios: Record<string, string> = { copiar: "texto copiado", correo: "abierto en el correo", whatsapp: "abierto en WhatsApp", proveedor: "enviado por correo" };
    const n = (v: unknown, uno: string, varios: string) => (typeof v === "number" && v > 0 ? `${v} ${v === 1 ? uno : varios}` : null);
    const cuenta = [n(detalle.faltantes, "faltante", "faltantes"), n(detalle.ilegibles, "ilegible", "ilegibles")].filter(Boolean).join(" y ");
    const medio = typeof detalle.medio === "string" ? (medios[detalle.medio] ?? detalle.medio) : null;
    return `Aviso${cliente ? ` para ${cliente}` : ""}${cuenta ? `: ${cuenta}` : ""}${medio ? ` (${medio})` : ""}`;
  }
  // T3: administración de usuarios. El detalle nunca lleva la contraseña.
  if (accion === "restablecio_contrasena") return `Contraseña temporal nueva para ${String(detalle.nombre ?? "una persona")}`;
  // O-17: aprobación automática, su interruptor y la devolución a revisión.
  const enPesos = (v: unknown) => (typeof v === "number" ? `$${v.toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "sin dato");
  if (accion === "aprobo_automaticamente") {
    return `El sistema aprobó la factura${de}: ${enPesos(detalle.total_pesos)}, dentro del tope de ${enPesos(detalle.tope)}`;
  }
  if (accion === "devolvio_a_revision") return `Regresó a "Por revisar"${de} · Motivo: ${String(detalle.motivo ?? "sin dato")}`;
  if (accion === "configuro" && detalle.tipo === "aprobacion_auto") {
    return `Aprobación automática ${detalle.activa === true ? "encendida" : "apagada"} · tope ${enPesos(detalle.tope)}`;
  }
  if (accion === "quito_app_codigos") return `Se quitó la app de códigos de ${String(detalle.nombre ?? "una persona")}`;
  if (accion === "cambio_dos_pasos") {
    return `${String(detalle.nombre ?? "Una persona")}: verificación en dos pasos ${detalle.exigir === true ? "obligatoria" : "opcional"}`;
  }
  if (accion === "cambio_rol") {
    const rol = (r: unknown) => NOMBRE_ROL[String(r)] ?? "sin dato";
    return `${String(detalle.nombre ?? "Una persona")}: de ${rol(detalle.rol_anterior)} a ${rol(detalle.rol_nuevo)}`;
  }
  // T4: archivos de la bandeja de entrada.
  if (accion === "asigno_archivo") {
    return `${String(detalle.archivo ?? "Archivo")}${cliente ? ` → ${cliente}` : ""}${typeof detalle.resultado === "string" ? ` · ${detalle.resultado}` : ""}`;
  }
  if (accion === "descarto_archivo") return `${String(detalle.archivo ?? "Archivo")} · Motivo: ${String(detalle.motivo ?? "sin dato")}`;
  // T5: confirmación automática y su interruptor.
  if (accion === "confirmo_automaticamente") {
    return `El sistema confirmó la lectura${de}${typeof detalle.confianza === "number" ? ` con ${detalle.confianza} % de confianza` : ""}${typeof detalle.umbral === "number" ? ` (mínimo ${detalle.umbral} %)` : ""}`;
  }
  if (accion === "configuro" && detalle.tipo === "confianza") {
    return `Confirmación automática ${detalle.auto === true ? "encendida" : "apagada"} · confianza mínima ${String(detalle.umbral)} %`;
  }
  if (accion === "edito_cliente") {
    return `${cliente ?? "Cliente"}: ${Array.isArray(detalle.cambios) ? `cambió ${detalle.cambios.join(", ")}` : "datos actualizados"}`;
  }
  // I3 y F3: cambios en /configuracion.
  if (accion === "configuro" && detalle.tipo === "regimen_cliente") {
    const cliente = typeof detalle.cliente_id === "string" ? clientes.get(detalle.cliente_id) : undefined;
    return `Régimen fiscal ${detalle.regimen ? `${detalle.regimen}` : "sin capturar"}${cliente ? ` (${cliente})` : ""}`;
  }
  if (accion === "configuro" && detalle.tipo === "limite_efectivo") {
    const pesos = (v: unknown) => (typeof v === "number" ? `$${v.toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : null);
    const anterior = pesos(detalle.anterior);
    return `Límite de efectivo: ${pesos(detalle.limite) ?? "sin dato"}${anterior ? ` (antes ${anterior})` : ""}`;
  }
  if (accion === "configuro" && detalle.tipo === "lista_69b") {
    const n = typeof detalle.contribuyentes === "number" ? `${detalle.contribuyentes.toLocaleString("es-MX")} contribuyentes` : null;
    const origen = detalle.origen === "descarga" ? "descargada del SAT" : "archivo subido";
    return `Lista 69-B${typeof detalle.fecha_lista === "string" ? ` con corte al ${detalle.fecha_lista}` : ""}${n ? `: ${n}` : ""} (${origen})`;
  }
  // D5: exportación de todos los datos de un cliente (se registra al empezar y al terminar la descarga).
  if (accion === "exporto" && detalle.tipo === "datos_cliente") {
    if (detalle.completa !== true) return `Datos completos${de}: inició la exportación`;
    const cuantas = facturas(detalle.facturas);
    const archivos = typeof detalle.archivos === "number" ? `${detalle.archivos} archivo(s)` : null;
    const faltan = typeof detalle.archivos_faltantes === "number" && detalle.archivos_faltantes > 0
      ? `${detalle.archivos_faltantes} sin poder leerse` : null;
    const partes = [cuantas, archivos, faltan].filter(Boolean).join(", ");
    return `Datos completos${de}: exportación terminada${partes ? ` (${partes})` : ""}`;
  }
  // D5 y L5: constancia de la eliminación. El cliente ya no existe: su nombre y RFC van en el detalle.
  if (accion === "elimino_cliente" && detalle.tipo === "eliminacion_cliente") {
    const conteos = (detalle.conteos ?? {}) as Record<string, unknown>;
    const cuantas = facturas(conteos.facturas);
    const retencion = typeof detalle.facturas_en_retencion === "number" && detalle.facturas_en_retencion > 0
      ? ` · ${detalle.facturas_en_retencion} en retención de cinco años, borradas a solicitud del cliente` : "";
    const motivo = typeof detalle.motivo === "string" && detalle.motivo ? ` · Motivo: ${detalle.motivo}` : "";
    return `${String(detalle.razon_social ?? "Cliente")} (RFC ${String(detalle.rfc ?? "")})${cuantas ? ` · ${cuantas}` : ""}${retencion}${motivo}`;
  }
  if (accion === "elimino_cliente" && detalle.tipo === "factura_periodo_cerrado") {
    return `Factura ${String(detalle.uuid_fiscal ?? "")} de un periodo cerrado (${mes(detalle.periodo_cerrado)}) · ${String(detalle.motivo_periodo_cerrado ?? "")}`;
  }
  // M6: archivo que el cliente subió por su enlace (sin cuenta).
  if (accion === "subio" && detalle.origen === "enlace") {
    return `Por el enlace del cliente${cliente ? ` ${cliente}` : ""}: ${String(detalle.archivo ?? "archivo")}${typeof detalle.resultado === "string" ? ` · ${detalle.resultado}` : ""}`;
  }
  if (accion === "exporto" && typeof detalle.formato === "string") {
    const formato = FORMATOS[detalle.formato] ?? detalle.formato;
    const cuantas = facturas(detalle.facturas);
    const estado = detalle.estado_periodo === "cerrado" ? ", periodo cerrado" : "";
    return `Resumen de ${mes(detalle.mes_anio)}${de} en ${formato}${cuantas ? ` (${cuantas}${estado})` : ""}`;
  }
  if (accion === "cerro_periodo") {
    const cuantas = facturas(detalle.facturas);
    // C-15: el desglose coincide con el resumen que quedó fijo.
    const n = (v: number, uno: string, varios: string) => `${v} ${v === 1 ? uno : varios}`;
    const desglose = typeof detalle.incluidas === "number" && typeof detalle.excluidas === "number"
      ? `: ${n(detalle.incluidas, "incluida", "incluidas")} y ${n(detalle.excluidas, "excluida", "excluidas")}` : "";
    const sinSat = typeof detalle.motivo_sin_sat === "string" ? ` · Cerrado con la consulta al SAT pendiente · Motivo: ${detalle.motivo_sin_sat}` : "";
    return `${mes(detalle.mes_anio).replace(/^./, (c) => c.toUpperCase())}${de}${cuantas ? ` · ${cuantas}${desglose}` : ""}${sinSat}`;
  }
  // E6 y M3: corrección de un dato leído de un PDF o una imagen, y confirmación de esa lectura
  // (corregir_lectura y confirmar_lectura, supabase/32-correccion-de-lectura.sql).
  if (accion === "corrigio" && detalle.lectura === "correccion") {
    const campo = typeof detalle.campo === "string" ? detalle.campo : "";
    const etiqueta = esCorregible(campo) ? CAMPOS_CORREGIBLES[campo].etiqueta : campo || "un dato";
    const valor = (v: unknown) => (typeof v === "string" && v !== "" ? `"${valorParaEditar(campo, v)}"` : "sin dato");
    const motivo = typeof detalle.motivo_periodo_cerrado === "string"
      ? ` · Periodo cerrado · Motivo: ${detalle.motivo_periodo_cerrado}` : "";
    return `Corrigió un dato leído del documento · ${etiqueta}: de ${valor(detalle.anterior)} a ${valor(detalle.nuevo)}${motivo}`;
  }
  if (accion === "corrigio" && detalle.lectura === "confirmada") {
    return "Confirmó la lectura del documento: la factura pasó a \"Por revisar\"";
  }
  if (typeof detalle.motivo_periodo_cerrado === "string") {
    return `Periodo cerrado (${mes(detalle.periodo_cerrado)}) · Motivo: ${detalle.motivo_periodo_cerrado}`;
  }
  return null; // se muestra como siempre
}

// Ids de clientes que aparecen en los detalles, para buscar sus nombres de una vez.
export const clientesEnDetalles = (detalles: (Record<string, unknown> | null)[]): string[] => [
  ...new Set(
    detalles.flatMap((d) =>
      typeof d?.cliente_id === "string" && /^[0-9a-f-]{36}$/i.test(d.cliente_id) ? [d.cliente_id] : [],
    ),
  ),
];
