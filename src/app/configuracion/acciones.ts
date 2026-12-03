"use server";

import { leerTope } from "@/lib/aprobacion-automatica";
import { revalidatePath } from "next/cache";
import { CRITERIO_ANOMALIAS, leerLimiteEfectivo } from "@/lib/anomalias";
import { registrarAccion } from "@/lib/bitacora";
import { decodificar69b, leerLista69b, URL_LISTA_69B } from "@/lib/lista-69b";
import { politicaDelDespacho } from "@/lib/politica-confianza";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { REGIMENES } from "@/lib/clasificacion/regimen";

type Resultado = { ok: boolean; texto: string };

const MAX_BYTES_LISTA = 30 * 1024 * 1024; // el archivo oficial pesa unos 5 MB

// El permiso se comprueba en el servidor: solo el administrador cambia la configuración (RLS también lo impide).
async function administradorActual() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." } as const;
  const { data: yo } = await supabase.from("usuario").select("rol, activo, despacho_id").eq("id", user.id).maybeSingle();
  if (!yo?.activo || yo.rol !== "administrador") {
    return { error: "Solo el administrador puede cambiar la configuración." } as const;
  }
  return { supabase, despachoId: yo.despacho_id as string };
}

// La bitácora no debe impedir el cambio: si falta ejecutar el script 38, el cambio queda hecho y se avisa en el registro.
async function anotar(supabase: Awaited<ReturnType<typeof supabaseServidor>>, detalle: Record<string, unknown>) {
  try {
    await registrarAccion(supabase, "configuro", detalle);
  } catch (e) {
    console.error("Configuración sin registro en bitácora:", e instanceof Error ? e.message : e);
  }
}

// I3: límite de pagos en efectivo que dispara la alerta en la bandeja y en la revisión.
export async function guardarLimiteEfectivo(datos: FormData): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  const leido = leerLimiteEfectivo(String(datos.get("limite") ?? ""));
  if ("error" in leido) return { ok: false, texto: leido.error };

  const { data: actual } = await sesion.supabase
    .from("configuracion_despacho").select("limite_efectivo").eq("despacho_id", sesion.despachoId).maybeSingle();
  const anterior = actual ? Number(actual.limite_efectivo) : CRITERIO_ANOMALIAS.limiteEfectivoPorDefecto;
  const { data, error } = await sesion.supabase
    .from("configuracion_despacho")
    .upsert({ despacho_id: sesion.despachoId, limite_efectivo: leido.limite }, { onConflict: "despacho_id" })
    .select("despacho_id");
  if (error || !data?.length) {
    console.error("guardarLimiteEfectivo:", error?.message);
    return { ok: false, texto: "No se pudo guardar el límite. Si es la primera vez que se usa, debe avisarse a quien administra la instalación: falta actualizar la base de datos." };
  }
  if (anterior !== leido.limite) await anotar(sesion.supabase, { tipo: "limite_efectivo", limite: leido.limite, anterior });
  revalidatePath("/configuracion");
  revalidatePath("/bandeja");
  return { ok: true, texto: `Límite guardado: $${leido.limite.toLocaleString("es-MX", { minimumFractionDigits: 2 })}.` };
}

// T5: interruptor de confirmación automática y umbral de confianza.
export async function guardarConfianza(datos: FormData): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  const auto = datos.get("auto") === "on";
  const texto = String(datos.get("umbral") ?? "").trim();
  const umbral = Number(texto);
  if (!/^\d{2,3}$/.test(texto) || umbral < 50 || umbral > 100) {
    return { ok: false, texto: "La confianza mínima debe ser un número entero de 50 a 100." };
  }
  const antes = await politicaDelDespacho(sesion.supabase, sesion.despachoId);
  const { data, error } = await sesion.supabase
    .from("configuracion_despacho")
    .upsert({ despacho_id: sesion.despachoId, confirmar_auto: auto, umbral_confianza: umbral }, { onConflict: "despacho_id" })
    .select("despacho_id");
  if (error || !data?.length) {
    console.error("guardarConfianza:", error?.message);
    return { ok: false, texto: "No se pudo guardar. Debe avisarse a quien administra el sistema." };
  }
  if (antes.auto !== auto || antes.umbral !== umbral) {
    await anotar(sesion.supabase, { tipo: "confianza", auto, umbral });
  }
  revalidatePath("/configuracion");
  return { ok: true, texto: auto ? `Confirmación automática encendida al ${umbral} %.` : "Confirmación automática apagada." };
}

// Guarda la lista ya leída: reemplaza la del despacho en un solo paso (supabase/36-lista-69b.sql).
async function guardarLista(
  sesion: { supabase: Awaited<ReturnType<typeof supabaseServidor>> },
  bytes: Uint8Array,
  fechaManual: string,
  origen: "archivo" | "descarga",
): Promise<Resultado> {
  const lista = leerLista69b(decodificar69b(bytes));
  if ("error" in lista) return { ok: false, texto: lista.error };
  const fecha = lista.fecha ?? (/^\d{4}-\d{2}-\d{2}$/.test(fechaManual) ? fechaManual : null);
  if (!fecha) {
    return { ok: false, texto: "El archivo no dice de qué fecha es la lista. Es necesario indicar la fecha de la lista y subirlo de nuevo." };
  }
  const { data, error } = await sesion.supabase.rpc("reemplazar_lista_69b", { p_fecha: fecha, p_filas: lista.filas });
  if (error) {
    console.error("reemplazar_lista_69b:", error.message);
    return {
      ok: false,
      texto: error.code === "LB001"
        ? "Solo el administrador puede importar la lista 69-B."
        : "No se pudo guardar la lista. Si es la primera vez que se usa, debe avisarse a quien administra la instalación: falta actualizar la base de datos.",
    };
  }
  await anotar(sesion.supabase, { tipo: "lista_69b", origen, fecha_lista: fecha, contribuyentes: Number(data ?? lista.filas.length) });
  revalidatePath("/configuracion");
  const notas = [
    lista.descartadas > 0 ? `${lista.descartadas} filas sin RFC (información suprimida por el SAT) no se importaron` : "",
    lista.repetidas > 0 ? `${lista.repetidas} RFC venían repetidos y quedó su última fila` : "",
  ].filter(Boolean);
  return {
    ok: true,
    texto: `Lista con corte al ${fecha} importada: ${Number(data ?? lista.filas.length).toLocaleString("es-MX")} contribuyentes.${notas.length ? ` ${notas.join("; ")}.` : ""}`,
  };
}

// F3: el administrador sube el CSV oficial de la lista 69-B.
export async function importarLista69b(datos: FormData): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  const archivo = datos.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, texto: "Falta elegir el archivo CSV de la lista 69-B." };
  if (archivo.size > MAX_BYTES_LISTA) return { ok: false, texto: "El archivo pasa de 30 MB: no parece la lista 69-B." };
  return guardarLista(sesion, new Uint8Array(await archivo.arrayBuffer()), String(datos.get("fecha") ?? ""), "archivo");
}

// F3: descarga la lista de la dirección oficial del SAT (o de SAT_URL_LISTA_69B) y la importa.
// La dirección no la escribe el usuario: sale del código o de la configuración del servidor.
export async function descargarLista69b(): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  const url = process.env.SAT_URL_LISTA_69B || URL_LISTA_69B;
  let bytes: Uint8Array;
  try {
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(60_000), cache: "no-store" });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    bytes = new Uint8Array(await respuesta.arrayBuffer());
  } catch (e) {
    console.error("descargarLista69b:", e instanceof Error ? e.message : e);
    return { ok: false, texto: "No se pudo descargar la lista del SAT. Puede descargarse a mano del portal del SAT y subirse aquí." };
  }
  if (bytes.length > MAX_BYTES_LISTA) return { ok: false, texto: "Lo que se descargó pasa de 30 MB: no parece la lista 69-B." };
  return guardarLista(sesion, bytes, "", "descarga");
}

// O-17: interruptor y tope de la aprobación automática.
export async function guardarAprobacionAutomatica(datos: FormData): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  const leido = leerTope(String(datos.get("tope") ?? ""));
  if ("error" in leido) return { ok: false, texto: leido.error };
  const activa = datos.get("activa") === "on";
  // Primero la bitácora: encender la aprobación automática nunca queda sin registro.
  try {
    await registrarAccion(sesion.supabase, "configuro", { tipo: "aprobacion_auto", activa, tope: leido.tope });
  } catch {
    return { ok: false, texto: "No se pudo anotar en la bitácora, así que no se cambió nada." };
  }
  const { data, error } = await sesion.supabase
    .from("configuracion_despacho")
    .upsert({ despacho_id: sesion.despachoId, aprobar_auto: activa, tope_auto: leido.tope }, { onConflict: "despacho_id" })
    .select("despacho_id");
  if (error || !data?.length) {
    console.error("guardarAprobacionAutomatica:", error?.message);
    return { ok: false, texto: "No se pudo guardar. Si es la primera vez que se usa, falta actualizar la base de datos (script 56)." };
  }
  revalidatePath("/configuracion");
  return { ok: true, texto: activa ? "La aprobación automática quedó encendida." : "La aprobación automática quedó apagada." };
}

// Tope de deducción de automóviles; con el monto vacío queda sin tope. Cada captura se agrega, no se edita.
export async function guardarTopeAutomovil(datos: FormData): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  const leer = (campo: string) => {
    const texto = String(datos.get(campo) ?? "").replace(/[$,\s]/g, "");
    return texto ? Number(texto) : null;
  };
  const monto = leer("monto");
  const renta = leer("renta");
  if ([monto, renta].some((n) => n !== null && !(Number.isFinite(n) && n > 0))) return { ok: false, texto: "Cada tope debe ser un número mayor que cero." };
  const sinTopes = monto === null && renta === null;
  const fecha = String(datos.get("desde") ?? "");
  if (!sinTopes && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, texto: "Falta la fecha desde la que aplican los topes." };
  const desde = sinTopes ? null : fecha;
  const { error } = await sesion.supabase
    .from("tope_automovil").insert({ despacho_id: sesion.despachoId, monto, renta_diaria: renta, desde });
  if (error) {
    console.error("guardarTopeAutomovil:", error.message);
    return { ok: false, texto: "No se pudo guardar. Si es la primera vez que se usa, falta actualizar la base de datos (scripts 72 y 73)." };
  }
  await anotar(sesion.supabase, { tipo: "tope_automovil", monto, renta_diaria: renta, desde });
  revalidatePath("/configuracion");
  revalidatePath("/resumen");
  return { ok: true, texto: sinTopes ? "Quedó sin topes de automóviles." : "Los topes de automóviles quedaron guardados." };
}

// CL-14: régimen fiscal de un cliente; vacío lo quita.
export async function guardarRegimenCliente(clienteId: string, regimen: string): Promise<Resultado> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "No hay permiso para hacer esto." };
  if (regimen && !Object.hasOwn(REGIMENES, regimen)) return { ok: false, texto: "Régimen no válido." };
  const { data, error } = await sesion.supabase
    .from("clientes").update({ regimen_fiscal: regimen || null }).eq("id", clienteId).select("razon_social");
  if (error || !data?.length) return { ok: false, texto: "No se pudo guardar el régimen. Puede faltar el script 67 en la base." };
  await anotar(sesion.supabase, { tipo: "regimen_cliente", cliente_id: clienteId, regimen: regimen || null });
  revalidatePath("/configuracion");
  revalidatePath("/resumen");
  return { ok: true, texto: `Régimen guardado para ${data[0].razon_social as string}.` };
}
