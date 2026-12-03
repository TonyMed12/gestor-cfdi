import { registrarAccion } from "@/lib/bitacora";
import { nombresDeClientes, todosLosRegistros } from "@/lib/bitacora-consulta";
import { getPerfil } from "@/lib/datos";
import { csvBitacora, nombreCsvBitacora, type RegistroBitacora } from "@/lib/exportar-bitacora";
import { leerFiltrosBitacora } from "@/lib/filtros-bitacora";
import { supabaseServidor } from "@/lib/supabase-servidor";

// Descarga de la bitácora en CSV (D7, RF-47): /bitacora/exportar. Solo el administrador.
// La base también lo impide: solo el administrador puede leer la bitácora, y solo la de su despacho (RLS).
export async function GET(peticion: Request) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") {
    return new Response("Solo el administrador puede descargar la bitácora.", { status: 403 });
  }
  const supabase = await supabaseServidor();

  // T15: la descarga respeta los filtros de la pantalla (sin filtros, toda la bitácora).
  const filtros = leerFiltrosBitacora(Object.fromEntries(new URL(peticion.url).searchParams));
  let registros: RegistroBitacora[];
  try {
    registros = await todosLosRegistros(supabase, filtros);
  } catch {
    return new Response("No se pudo leer la bitácora. Es necesario intentarlo de nuevo.", { status: 500 });
  }
  const nombres = await nombresDeClientes(supabase, registros);

  // D6: esta descarga también queda en la bitácora. Primero se registra; si no se puede, no se entrega.
  try {
    await registrarAccion(supabase, "exporto", { tipo: "bitacora", formato: "csv", registros: registros.length });
  } catch {
    return new Response("No se pudo registrar la exportación en la bitácora. Es necesario intentarlo de nuevo.", { status: 500 });
  }

  return new Response(csvBitacora(registros, nombres), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreCsvBitacora(new Date())}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
