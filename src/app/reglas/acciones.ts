"use server";

import { revalidatePath } from "next/cache";
import { anotarAccion } from "@/lib/bitacora";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { cambiosPorRegla, leerPalabras, motivoDeReglaInvalida, type ReglaPropia, type TipoDeRegla } from "@/lib/clasificacion/propias";
import { mapaClaveCategoria, mapaReglasEmisor } from "@/lib/datos";
import { getLimiteEfectivo } from "@/lib/configuracion-datos";
import { REGLAS_BASE } from "@/lib/reglas-base-claves";
import { getReglasGuardadas, getReglasPropias } from "@/lib/reglas-propias-datos";
import { getHistorialDeReglas } from "@/lib/reglas-aprendidas-datos";

const RFC_VALIDO = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

async function personaDecisora() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." } as const;

  const { data: yo } = await supabase
    .from("usuario")
    .select("despacho_id, rol")
    .eq("id", user.id)
    .maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden crear reglas." } as const;
  }
  return { supabase, despacho_id: yo.despacho_id as string };
}

// Toda factura cuya contraparte tenga ese RFC se clasifica en la categoría elegida.
export async function guardarReglaEmisor(
  rfc: string,
  categoriaId: string,
): Promise<{ error?: string }> {
  const limpio = rfc.trim().toUpperCase();
  if (!RFC_VALIDO.test(limpio)) return { error: "El RFC no tiene un formato válido." };
  if (!categoriaId) return { error: "Falta elegir una categoría." };

  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  // H3: la regla aplica a todos los clientes: su categoría debe ser del despacho, no la propia de un cliente.
  const { data: delDespacho } = await yo.supabase
    .from("categoria").select("id").eq("id", categoriaId).is("cliente_id", null).maybeSingle();
  if (!delDespacho) return { error: "La categoría debe ser del despacho, no propia de un cliente." };

  const { error } = await yo.supabase
    .from("regla_emisor")
    .upsert(
      { despacho_id: yo.despacho_id, rfc: limpio, categoria_id: categoriaId },
      { onConflict: "despacho_id,rfc" },
    );
  if (error) return { error: "No se pudo guardar la regla." };
  // CL-12: guardarla a mano la deja confirmada. Sin el script 66 estas columnas no existen y no pasa nada.
  await yo.supabase.from("regla_emisor").update({ origen: "contador", correcciones: 0 }).eq("despacho_id", yo.despacho_id).eq("rfc", limpio);

  await anotarAccion(yo.supabase, "cambio_regla", { rfc: limpio, cambio: "regla guardada" });
  revalidatePath("/reglas");
  revalidatePath("/bandeja");
  return {};
}

export async function eliminarReglaEmisor(rfc: string): Promise<{ error?: string }> {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };

  const { error } = await yo.supabase
    .from("regla_emisor")
    .delete()
    .eq("despacho_id", yo.despacho_id)
    .eq("rfc", rfc);
  if (error) return { error: "No se pudo borrar la regla." };
  await anotarAccion(yo.supabase, "cambio_regla", { rfc, cambio: "regla borrada" });

  revalidatePath("/reglas");
  revalidatePath("/bandeja");
  return {};
}

// CL-11: reglas propias del despacho (por palabras, por clave y palabras o por prefijo de clave).
export type DatosDeRegla = { tipo: string; prefijo: string; palabras: string; excluye: string; categoriaId: string };

async function prepararRegla(d: DatosDeRegla) {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error } as const;
  if (!["palabra", "concepto", "prefijo"].includes(d.tipo)) return { error: "Falta elegir el tipo de regla." } as const;
  const { data: categoria } = await yo.supabase
    .from("categoria").select("nombre").eq("id", d.categoriaId || "00000000-0000-0000-0000-000000000000")
    .is("cliente_id", null).maybeSingle();
  const tipo = d.tipo as TipoDeRegla;
  const regla: ReglaPropia = {
    tipo,
    prefijo: tipo === "palabra" ? "" : d.prefijo.trim(),
    palabras: tipo === "prefijo" ? [] : leerPalabras(d.palabras),
    excluye: tipo === "prefijo" ? [] : leerPalabras(d.excluye),
    categoria: (categoria?.nombre as string | undefined) ?? "",
  };
  const motivo = motivoDeReglaInvalida(regla);
  return motivo ? ({ error: motivo } as const) : ({ ...yo, regla } as const);
}

const FACTURAS_DE_PRUEBA = 1000;
const MUESTRA = 20;

export type ResultadoDePrueba = {
  error?: string;
  revisadas?: number; // conceptos
  pendientes?: number; // cambiarían de propuesta
  aprobados?: number; // se propondrían distinto, pero conservan su categoría
  muestra?: { descripcion: string; clave: string; emisor: string; antes: string; despues: string }[];
};

// «Probar»: qué conceptos ya guardados cambiarían de categoría, sin guardar nada.
export async function probarReglaPropia(d: DatosDeRegla): Promise<ResultadoDePrueba> {
  const p = await prepararRegla(d);
  if ("error" in p) return { error: p.error };

  const [{ data, error }, porClave, porEmisor, guardadas, limiteEfectivo, fabrica] = await Promise.all([
    p.supabase
      .from("factura")
      .select("relacion, tipo_comprobante, estado_revision, rfc_emisor, nombre_emisor, rfc_receptor, uso_cfdi, forma_pago, total, moneda, concepto(clave_prod_serv, descripcion)")
      .neq("estado_revision", "excluido")
      .order("emitido_en", { ascending: false })
      .limit(FACTURAS_DE_PRUEBA),
    mapaClaveCategoria(),
    mapaReglasEmisor(),
    getReglasGuardadas(),
    getLimiteEfectivo(),
    getReglasPropias(),
  ]);
  if (error) return { error: "No se pudieron leer los conceptos guardados." };

  const conceptos = (data as unknown as {
    relacion: "emitida" | "recibida"; tipo_comprobante: string; estado_revision: string; rfc_emisor: string;
    nombre_emisor: string; rfc_receptor: string; uso_cfdi: string; forma_pago: string; total: string; moneda: string;
    concepto: { clave_prod_serv: string; descripcion: string }[];
  }[]).flatMap((f) =>
    f.concepto.map((c) => ({
      emisor: f.nombre_emisor,
      descripcion: c.descripcion,
      clave: c.clave_prod_serv,
      aprobado: f.estado_revision === "clasificado",
      entrada: {
        clave: c.clave_prod_serv, descripcion: c.descripcion, relacion: f.relacion, tipoComprobante: f.tipo_comprobante,
        usoCfdi: f.uso_cfdi, formaPago: f.forma_pago, totalEnPesos: f.moneda === "MXN" ? Number(f.total) : undefined,
        limiteEfectivo, manual: porClave.get(c.clave_prod_serv), base: (fabrica.base ?? REGLAS_BASE)[c.clave_prod_serv],
        deEmisor: porEmisor.get(f.relacion === "recibida" ? f.rfc_emisor : f.rfc_receptor),
      },
    })),
  );
  const cambios = cambiosPorRegla(conceptos, guardadas.filter((r) => r.activa), p.regla, fabrica);
  const pendientes = cambios.filter((c) => !c.concepto.aprobado);
  return {
    revisadas: conceptos.length,
    pendientes: pendientes.length,
    aprobados: cambios.length - pendientes.length,
    muestra: pendientes.slice(0, MUESTRA).map(({ concepto, antes, despues }) => ({
      descripcion: concepto.descripcion, clave: concepto.clave, emisor: concepto.emisor,
      antes: antes ?? "Sin clasificar", despues: despues ?? "Sin clasificar",
    })),
  };
}

function actualizarPantallas() {
  revalidatePath("/reglas");
  revalidatePath("/bandeja");
}

export async function guardarReglaPropia(d: DatosDeRegla): Promise<{ error?: string }> {
  const p = await prepararRegla(d);
  if ("error" in p) return { error: p.error };
  const { regla } = p;
  const { error } = await p.supabase.from("regla_clasificacion").insert({
    despacho_id: p.despacho_id, tipo: regla.tipo, patron: regla.prefijo || null,
    palabras: regla.palabras, excluye: regla.excluye, categoria_id: d.categoriaId,
  });
  if (error) return { error: "No se pudo guardar la regla. Si es la primera, puede faltar el script 65 en la base." };
  await anotarAccion(p.supabase, "cambio_regla", { cambio: `regla propia guardada (${regla.categoria})` });
  actualizarPantallas();
  return {};
}

// Activa, desactiva o borra una regla propia.
export async function cambiarReglaPropia(id: string, cambio: "activar" | "desactivar" | "borrar"): Promise<{ error?: string }> {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  const tabla = yo.supabase.from("regla_clasificacion");
  const { data, error } = await (cambio === "borrar" ? tabla.delete() : tabla.update({ activa: cambio === "activar" }))
    .eq("id", id).select("id");
  if (error || !data?.length) return { error: "No se pudo cambiar la regla." };
  await anotarAccion(yo.supabase, "cambio_regla", { cambio: `regla propia: ${cambio}` });
  actualizarPantallas();
  return {};
}

// CL-12: sugerencias del historial. Nada se aplica sin que alguien la acepte.
export async function decidirSugerencia(rfc: string, categoriaId: string, decision: "crear" | "ignorar"): Promise<{ error?: string }> {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  // Se vuelve a calcular en el servidor: solo se decide sobre una sugerencia vigente.
  const { sugerencias } = await getHistorialDeReglas();
  if (!sugerencias.some((s) => s.rfc === rfc && s.categoriaId === categoriaId)) return { error: "La sugerencia ya no está vigente." };

  const fila = { despacho_id: yo.despacho_id, rfc, categoria_id: categoriaId };
  const { error } = decision === "crear"
    ? await yo.supabase.from("regla_emisor").insert({ ...fila, origen: "aprendida" })
    : await yo.supabase.from("regla_emisor_descartada").upsert({ ...fila, motivo: "ignorada" });
  if (error) return { error: "No se pudo guardar la decisión." };
  await anotarAccion(yo.supabase, "cambio_regla", { rfc, cambio: decision === "crear" ? "regla aprendida creada" : "sugerencia ignorada" });
  actualizarPantallas();
  return {};
}

export async function confirmarReglaAprendida(rfc: string): Promise<{ error?: string }> {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  const { data, error } = await yo.supabase
    .from("regla_emisor").update({ origen: "contador", correcciones: 0 })
    .eq("despacho_id", yo.despacho_id).eq("rfc", rfc).select("rfc");
  if (error || !data?.length) return { error: "No se pudo confirmar la regla." };
  await anotarAccion(yo.supabase, "cambio_regla", { rfc, cambio: "regla aprendida confirmada" });
  actualizarPantallas();
  return {};
}

// CL-13: catálogo de emisores conocidos. Solo entra un RFC que alguien declara haber verificado.
export async function guardarEmisorConocido(
  rfc: string, nombre: string, categoriaId: string, verificado: boolean,
): Promise<{ error?: string }> {
  const limpio = rfc.trim().toUpperCase();
  if (!RFC_VALIDO.test(limpio)) return { error: "El RFC no tiene un formato válido." };
  if (!nombre.trim()) return { error: "Falta el nombre del emisor." };
  if (!categoriaId) return { error: "Falta elegir una categoría." };
  if (!verificado) return { error: "Antes de guardarlo, el RFC debe verificarse contra un CFDI o una constancia del emisor." };

  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  const { data: { user } } = await yo.supabase.auth.getUser();
  const { error } = await yo.supabase.from("emisor_conocido").upsert(
    { despacho_id: yo.despacho_id, rfc: limpio, nombre: nombre.trim(), categoria_id: categoriaId, verificado_por: user?.id, verificado_en: new Date().toISOString() },
    { onConflict: "despacho_id,rfc" },
  );
  if (error) return { error: "No se pudo guardar el emisor. Si es el primero, puede faltar el script 67 en la base." };
  await anotarAccion(yo.supabase, "cambio_regla", { rfc: limpio, cambio: "emisor conocido guardado" });
  actualizarPantallas();
  return {};
}

export async function eliminarEmisorConocido(rfc: string): Promise<{ error?: string }> {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  const { data, error } = await yo.supabase
    .from("emisor_conocido").delete().eq("despacho_id", yo.despacho_id).eq("rfc", rfc).select("rfc");
  if (error || !data?.length) return { error: "No se pudo borrar el emisor." };
  await anotarAccion(yo.supabase, "cambio_regla", { rfc, cambio: "emisor conocido borrado" });
  actualizarPantallas();
  return {};
}

// CL-11: apagar o volver a encender una regla de fábrica para este despacho.
export async function cambiarReglaDeFabrica(id: number, apagar: boolean): Promise<{ error?: string }> {
  const yo = await personaDecisora();
  if ("error" in yo) return { error: yo.error };
  const fila = { despacho_id: yo.despacho_id, regla_id: id };
  const { error } = apagar
    ? await yo.supabase.from("regla_base_apagada").upsert(fila, { onConflict: "despacho_id,regla_id", ignoreDuplicates: true })
    : await yo.supabase.from("regla_base_apagada").delete().eq("despacho_id", yo.despacho_id).eq("regla_id", id);
  if (error) return { error: "No se pudo cambiar la regla." };
  await anotarAccion(yo.supabase, "cambio_regla", { cambio: `regla de fábrica ${apagar ? "apagada" : "encendida"}` });
  actualizarPantallas();
  return {};
}
