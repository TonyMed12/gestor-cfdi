"use server";

import { mensajeDevolver } from "@/lib/aprobacion-automatica";
import { revalidatePath } from "next/cache";
import { reglaSugerida, type ReglaOfrecida } from "@/lib/regla-sugerida";
import { seClasifica } from "@/lib/clasificacion/naturaleza";
import { filasDeTraza } from "@/lib/clasificacion/traza";
import type { Factura } from "@/lib/types";
import { registrarAccion } from "@/lib/bitacora";
import { getCategorias, getFacturaPorId } from "@/lib/datos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { leerMotivoCierre, mensajeErrorCierre } from "@/lib/cierre";

// Rol de quien está en sesión, o null si no hay sesión.
async function rolEnSesion(): Promise<string | null> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  return (yo?.rol as string | undefined) ?? null;
}

// Solo administrador y contador deciden. RLS limita la factura a su despacho.
// También dice si la factura es de un periodo cerrado (D4): entonces cualquier decisión pide un motivo.
async function permisoDecidir(facturaId: string) {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." } as const;
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden clasificar facturas." } as const;
  }
  const { data: factura } = await supabase
    .from("factura").select("id, archivo_id, periodo(estado, mes_anio)").eq("id", facturaId).maybeSingle();
  if (!factura) return { error: "No se encontró la factura." } as const;
  const periodo = factura.periodo as unknown as { estado: string; mes_anio: string } | null;
  return {
    supabase,
    userId: user.id,
    archivoId: factura.archivo_id as string,
    periodoCerrado: periodo?.estado === "cerrado" ? periodo.mes_anio : null,
  };
}

// En un periodo cerrado, el motivo es obligatorio y va en la bitácora junto con la decisión (D4, RN-07).
// La base solo acepta el cambio si encuentra ese registro (supabase/22-cierre-de-periodo.sql).
function motivoSiCerrado(
  periodoCerrado: string | null,
  motivoCierre: string | undefined,
): { error: string; requiereMotivo: true } | { detalle: Record<string, string> } {
  if (!periodoCerrado) return { detalle: {} };
  const leido = leerMotivoCierre(motivoCierre);
  if ("error" in leido) return { error: leido.error, requiereMotivo: true };
  return { detalle: { motivo_periodo_cerrado: leido.motivo, periodo_cerrado: periodoCerrado } };
}

// Aprueba la clasificación: fija la categoría de cada concepto y la factura queda "Aprobada".
// `corregidas` trae conceptoId → categoriaId para los conceptos que el contador cambió.
// En un periodo cerrado necesita `motivoCierre` (D4).
export async function aprobarFactura(
  facturaId: string,
  corregidas: Record<string, string> = {},
  motivoCierre?: string,
): Promise<{ error?: string; requiereMotivo?: boolean; ofrecerRegla?: ReglaOfrecida }> {
  const factura = Object.keys(corregidas).length > 0 ? await getFacturaPorId(facturaId) : undefined;
  const resultado = await aprobar(facturaId, corregidas, {}, motivoCierre);
  if (resultado.error || !factura) return resultado;
  return { ...resultado, ofrecerRegla: await reglaQueOfrecer(factura, corregidas) };
}

// T21 (RF-37): si el contador corrigió la categoría de un gasto y el emisor no tiene regla, se le puede ofrecer
// crearla. Solo se ofrece: guardarla la decide la persona (guardarReglaEmisor, con su validación y su bitácora).
async function reglaQueOfrecer(factura: Factura, corregidas: Record<string, string>): Promise<ReglaOfrecida | undefined> {
  const categorias = await getCategorias(); // solo las del despacho: una regla no usa categorías de un cliente
  const supabase = await supabaseServidor();
  const { data: existente, error } = await supabase.from("regla_emisor").select("rfc").eq("rfc", factura.emisorRfc).maybeSingle();
  if (error || existente) return undefined;
  return reglaSugerida(factura, corregidas, categorias);
}

// Aprobación de una factura. `detalle` agrega datos a la bitácora (por ejemplo, que fue en lote).
async function aprobar(
  facturaId: string,
  corregidas: Record<string, string>,
  detalle: Record<string, unknown> = {},
  motivoCierre?: string,
  leida?: Factura, // en lote ya se leyó: no se vuelve a pedir
): Promise<{ error?: string; requiereMotivo?: boolean }> {
  const permiso = await permisoDecidir(facturaId);
  if ("error" in permiso) return { error: permiso.error };
  const cierre = motivoSiCerrado(permiso.periodoCerrado, motivoCierre);
  if ("error" in cierre) return cierre;

  const factura = leida ?? (await getFacturaPorId(facturaId));
  if (!factura) return { error: "No se encontró la factura." };
  // RN-06: una lectura de PDF o foto sin confirmar no se aprueba; primero se confirma en el detalle del archivo.
  if (factura.estadoRevision === "por_confirmar") {
    return { error: "Esta factura se leyó de un PDF o una foto y falta confirmar su lectura. Debe confirmarse en el detalle del archivo y después aprobarse." };
  }
  // Categorías del despacho y las propias del cliente (RLS de la sesión).
  const categorias = await getCategorias(factura.clienteId);
  const idPorNombre = new Map(categorias.map((c) => [c.nombre, c.id]));
  const nombrePorId = new Map(categorias.map((c) => [c.id, c.nombre]));
  const permitidas = new Set(categorias.map((c) => c.id));
  for (const categoriaId of Object.values(corregidas)) {
    if (!permitidas.has(categoriaId)) return { error: "Categoría no válida." };
  }

  // Todos los conceptos deben tener categoría antes de aprobar. Solo se escriben los de esta factura.
  const fijados: { conceptoId: string; categoriaId: string }[] = [];
  for (const c of factura.conceptos) {
    if (!c.id || !seClasifica(factura.tipoComprobante)) continue; // pagos y traslados: se aprueban sin categoría
    const categoriaId = corregidas[c.id] ?? (c.categoria ? idPorNombre.get(c.categoria) : undefined);
    if (!categoriaId) return { error: `Falta la categoría del concepto "${c.descripcion}".` };
    fijados.push({ conceptoId: c.id, categoriaId });
  }

  // Primero la bitácora: si no se puede registrar, no se cambia nada.
  try {
    await registrarAccion(
      permiso.supabase,
      Object.keys(corregidas).length > 0 ? "corrigio" : "aprobo",
      { conceptos_corregidos: Object.keys(corregidas).length, ...detalle, ...cierre.detalle },
      facturaId,
    );
  } catch {
    return { error: "No se pudo registrar la decisión. Es necesario intentarlo de nuevo." };
  }

  const admin = supabaseAdmin();
  const conceptoPorId = new Map(factura.conceptos.filter((c) => c.id).map((c) => [c.id as string, c]));
  const historial: { concepto_id: string; categoria_anterior: string | null; categoria_nueva: string; cambiado_por: string }[] = [];
  // Una sola escritura por categoría.
  const porCategoria = new Map<string, string[]>();
  for (const f of fijados) porCategoria.set(f.categoriaId, [...(porCategoria.get(f.categoriaId) ?? []), f.conceptoId]);
  for (const [categoriaId, ids] of porCategoria) {
    const { error } = await admin
      .from("concepto").update({ categoria_id: categoriaId })
      .in("id", ids).eq("factura_id", facturaId);
    if (error) return { error: mensajeErrorCierre(error) ?? "No se pudo guardar la clasificación." };
  }
  for (const f of fijados) {
    // Solo cuenta como reclasificación si el contador cambió la categoría que se veía.
    const anterior = conceptoPorId.get(f.conceptoId)?.categoria ?? null;
    const nueva = nombrePorId.get(f.categoriaId) ?? "";
    if (f.conceptoId in corregidas && anterior !== nueva) {
      historial.push({ concepto_id: f.conceptoId, categoria_anterior: anterior, categoria_nueva: nueva, cambiado_por: permiso.userId });
    }
  }
  if (historial.length > 0) await admin.from("clasificacion_historial").insert(historial);
  const { error } = await permiso.supabase
    .from("factura").update({ estado_revision: "clasificado" }).eq("id", facturaId);
  if (error) return { error: mensajeErrorCierre(error) ?? "No se pudo aprobar la factura." };
  // Traza de la decisión (9.1). En una factura ya aprobada no hay propuesta nueva; sin el script 71 no se guarda.
  if (factura.estadoRevision !== "clasificado") {
    const elegidas = new Map(fijados.map((f) => [f.conceptoId, nombrePorId.get(f.categoriaId) ?? ""]));
    const traza = filasDeTraza(factura.conceptos, elegidas);
    if (traza.length > 0) await admin.from("clasificacion_concepto").insert(traza);
  }
  // La vista de clientes cuenta por estado del archivo: también debe cambiar.
  await admin.from("archivo").update({ estado: "clasificado" }).eq("id", permiso.archivoId);

  revalidatePath("/bandeja");
  revalidatePath(`/revision/${facturaId}`);
  revalidatePath("/resumen");
  return {};
}

export type ResultadoLote = {
  error?: string;
  aprobadas: { id: string; descripcion: string }[];
  noAprobadas: { id: string; descripcion: string; motivo: string }[];
};

// No se exporta: un archivo "use server" solo puede exportar funciones asíncronas.
const MAXIMO_FACTURAS_EN_LOTE = 100;

// Aprueba varias facturas de la bandeja (A6). Solo se aprueban las que siguen por revisar y tienen
// todos sus conceptos clasificados; las demás se informan con su motivo y no cambian.
// Cada aprobación es igual que aprobar una por una: con las categorías propuestas y su registro en la bitácora.
export async function aprobarFacturasEnLote(facturaIds: string[]): Promise<ResultadoLote> {
  const unicas = [...new Set(facturaIds)];
  if (unicas.length === 0) return { error: "Debe seleccionarse al menos una factura.", aprobadas: [], noAprobadas: [] };
  if (unicas.length > MAXIMO_FACTURAS_EN_LOTE) {
    return { error: `Pueden seleccionarse como máximo ${MAXIMO_FACTURAS_EN_LOTE} facturas a la vez.`, aprobadas: [], noAprobadas: [] };
  }
  const esUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!unicas.every((id) => esUuid.test(id))) return { error: "Hay una factura no válida.", aprobadas: [], noAprobadas: [] };
  // G7: el rol se revisa una vez, antes de recorrer las facturas, con un mensaje claro.
  const rol = await rolEnSesion();
  if (rol !== "administrador" && rol !== "contador") {
    return { error: "Solo el administrador o el contador pueden aprobar facturas.", aprobadas: [], noAprobadas: [] };
  }

  const resultado: ResultadoLote = { aprobadas: [], noAprobadas: [] };
  for (const id of unicas) {
    const factura = await getFacturaPorId(id);
    if (!factura) {
      resultado.noAprobadas.push({ id, descripcion: "Factura", motivo: "No se encontró la factura." });
      continue;
    }
    const descripcion = `${factura.relacion === "recibida" ? factura.emisorNombre : factura.receptorNombre} · $${factura.total.toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;
    if (factura.estadoRevision !== "por_revisar") {
      resultado.noAprobadas.push({ id, descripcion, motivo: "Ya no está por revisar." });
      continue;
    }
    // D4: en un periodo cerrado se aprueba desde la revisión, con su motivo; en lote no hay dónde escribirlo.
    if (factura.periodoCerrado) {
      resultado.noAprobadas.push({
        id,
        descripcion,
        motivo: "Su periodo está cerrado: debe aprobarse desde su revisión, con el motivo del cambio.",
      });
      continue;
    }
    const sinCategoria = seClasifica(factura.tipoComprobante) ? factura.conceptos.filter((c) => !c.categoria).length : 0;
    if (sinCategoria > 0) {
      resultado.noAprobadas.push({
        id,
        descripcion,
        motivo: sinCategoria === 1 ? "Tiene 1 concepto sin categoría." : `Tiene ${sinCategoria} conceptos sin categoría.`,
      });
      continue;
    }
    const r = await aprobar(id, {}, { en_lote: true }, undefined, factura);
    if (r.error) resultado.noAprobadas.push({ id, descripcion, motivo: r.error });
    else resultado.aprobadas.push({ id, descripcion });
  }
  revalidatePath("/bandeja");
  return resultado;
}

// Marca una factura recibida como deducible, no deducible o según la categoría (A7).
// Se decide en la revisión, antes de aprobar: una factura aprobada o rechazada ya no cambia.
export async function guardarDeducible(
  facturaId: string,
  valor: "categoria" | "si" | "no",
): Promise<{ error?: string }> {
  if (!["categoria", "si", "no"].includes(valor)) return { error: "Opción no válida." };
  const permiso = await permisoDecidir(facturaId);
  if ("error" in permiso) return { error: permiso.error };

  const { data: factura } = await permiso.supabase
    .from("factura").select("relacion, estado_revision, deducible").eq("id", facturaId).maybeSingle();
  if (!factura) return { error: "No se encontró la factura." };
  if (factura.relacion !== "recibida") return { error: "Solo una factura recibida (gasto) puede ser deducible." };
  if (factura.estado_revision !== "por_revisar") {
    return { error: "La factura ya no está por revisar: su deducibilidad no se puede cambiar." };
  }
  const deducible = valor === "categoria" ? null : valor === "si";
  if (factura.deducible === deducible) return {};

  try {
    await registrarAccion(permiso.supabase, "corrigio", { deducible: valor, antes: factura.deducible }, facturaId);
  } catch {
    return { error: "No se pudo registrar el cambio. Es necesario intentarlo de nuevo." };
  }
  const { error } = await permiso.supabase.from("factura").update({ deducible }).eq("id", facturaId);
  if (error) return { error: "No se pudo guardar la deducibilidad." };

  revalidatePath(`/revision/${facturaId}`);
  return {};
}

// Rechaza la factura: sale de la clasificación y del resumen, con un motivo (RF-40).
// En un periodo cerrado necesita además `motivoCierre` (D4).
export async function rechazarFactura(
  facturaId: string,
  motivo: string,
  motivoCierre?: string,
): Promise<{ error?: string; requiereMotivo?: boolean }> {
  const texto = motivo.trim();
  if (!texto) return { error: "El motivo del rechazo es obligatorio." };
  if (texto.length > 200) return { error: "El motivo no puede pasar de 200 caracteres." };

  const permiso = await permisoDecidir(facturaId);
  if ("error" in permiso) return { error: permiso.error };
  const cierre = motivoSiCerrado(permiso.periodoCerrado, motivoCierre);
  if ("error" in cierre) return cierre;

  try {
    await registrarAccion(permiso.supabase, "corrigio", { decision: "rechazada", motivo: texto, ...cierre.detalle }, facturaId);
  } catch {
    return { error: "No se pudo registrar la decisión. Es necesario intentarlo de nuevo." };
  }
  const { error } = await permiso.supabase
    .from("factura")
    .update({ estado_revision: "excluido", motivo_exclusion: texto })
    .eq("id", facturaId);
  if (error) return { error: mensajeErrorCierre(error) ?? "No se pudo rechazar la factura." };
  // Igual que una factura excluida desde XML: el archivo queda con error y el motivo.
  await supabaseAdmin().from("archivo")
    .update({ estado: "error", motivo_error: `Rechazada: ${texto}` }).eq("id", permiso.archivoId);

  revalidatePath("/bandeja");
  revalidatePath(`/revision/${facturaId}`);
  revalidatePath("/resumen");
  return {};
}

// O-17: regresa a "Por revisar" una factura aprobada automáticamente. La base comprueba permiso, motivo, que sea
// automática y que el periodo esté abierto, y anota la bitácora.
export async function devolverARevision(facturaId: string, motivo: string): Promise<{ error?: string }> {
  const rol = await rolEnSesion();
  if (rol !== "administrador" && rol !== "contador") return { error: mensajeDevolver("42501") };
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("devolver_a_revision", { p_factura: facturaId, p_motivo: motivo });
  if (error) return { error: mensajeDevolver(error.code) };
  revalidatePath("/bandeja");
  revalidatePath("/bandeja/automaticas");
  revalidatePath(`/revision/${facturaId}`);
  revalidatePath("/resumen");
  return {};
}
