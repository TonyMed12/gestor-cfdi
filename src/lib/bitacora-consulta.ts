import type { SupabaseClient } from "@supabase/supabase-js";
import { clientesEnDetalles, textoDetalle } from "./bitacora-texto";
import type { RegistroBitacora } from "./exportar-bitacora";
import { coincideRegistro, finDelDia, inicioDelDia, type FiltrosBitacora } from "./filtros-bitacora";
import { describirPagina, paginaDe, rangoDePagina } from "./paginacion";

const POR_LOTE = 1000; // Supabase entrega como máximo 1000 filas por consulta
const COLUMNAS = "accion, detalle, ocurrido_en, usuario(nombre), factura(uuid_fiscal, nombre_emisor, cliente_id)";

function consulta(db: SupabaseClient, f: FiltrosBitacora, opciones?: { count: "exact" }) {
  let c = db.from("bitacora").select(COLUMNAS, opciones);
  if (f.persona) c = c.eq("usuario_id", f.persona);
  // C-16: "corrigio" agrupa varias cosas en la base; cada opción del filtro devuelve solo lo que dice su nombre.
  if (f.accion === "rechazo") c = c.eq("accion", "corrigio").eq("detalle->>decision", "rechazada");
  else if (f.accion === "lectura") c = c.eq("accion", "corrigio").not("detalle->>lectura", "is", null);
  else if (f.accion === "deducibilidad") c = c.eq("accion", "corrigio").is("detalle->>decision", null).is("detalle->>lectura", null).not("detalle->>deducible", "is", null);
  else if (f.accion === "corrigio") c = c.eq("accion", "corrigio").is("detalle->>decision", null).is("detalle->>lectura", null).is("detalle->>deducible", null);
  else if (f.accion) c = c.eq("accion", f.accion);
  if (f.desde) c = c.gte("ocurrido_en", inicioDelDia(f.desde));
  if (f.hasta) c = c.lte("ocurrido_en", finDelDia(f.hasta));
  return c.order("ocurrido_en", { ascending: false }).order("id", { ascending: false });
}

export async function nombresDeClientes(db: SupabaseClient, registros: RegistroBitacora[]): Promise<Map<string, string>> {
  const ids = clientesEnDetalles(registros.map((r) => r.detalle));
  const nombres = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("clientes").select("id, razon_social").in("id", ids.slice(i, i + 200));
    for (const c of data ?? []) nombres.set(c.id as string, c.razon_social as string);
  }
  return nombres;
}

// Todos los registros que cumplen los filtros (para la exportación y para filtrar por cliente o texto).
export async function todosLosRegistros(db: SupabaseClient, f: FiltrosBitacora): Promise<RegistroBitacora[]> {
  const registros: RegistroBitacora[] = [];
  for (let desde = 0; ; desde += POR_LOTE) {
    const { data, error } = await consulta(db, f).range(desde, desde + POR_LOTE - 1);
    if (error) throw new Error(`No se pudo leer la bitácora: ${error.message}`);
    registros.push(...(data as unknown as RegistroBitacora[]));
    if (data.length < POR_LOTE) break;
  }
  if (!f.cliente && !f.texto) return registros;
  const nombres = await nombresDeClientes(db, registros);
  return registros.filter((r) =>
    coincideRegistro(f, r, textoDetalle(r.accion, r.detalle, nombres) + (r.factura ? ` ${r.factura.nombre_emisor} ${r.factura.uuid_fiscal}` : "")),
  );
}

export async function paginaDeBitacora(db: SupabaseClient, f: FiltrosBitacora, pedida: number) {
  if (f.cliente || f.texto) {
    const todos = await todosLosRegistros(db, f);
    const pagina = describirPagina(pedida, todos.length);
    return { pagina, filas: paginaDe(todos, pagina.pagina) };
  }
  // Sin esos dos filtros, la base cuenta y entrega solo la página.
  const { count, error: errorConteo } = await consulta(db, f, { count: "exact" }).limit(1);
  if (errorConteo) throw new Error(`No se pudo leer la bitácora: ${errorConteo.message}`);
  const pagina = describirPagina(pedida, count ?? 0);
  const { desde, hasta } = rangoDePagina(pagina.pagina);
  const { data, error } = await consulta(db, f).range(desde, hasta);
  if (error) throw new Error(`No se pudo leer la bitácora: ${error.message}`);
  return { pagina, filas: (data ?? []) as unknown as RegistroBitacora[] };
}
