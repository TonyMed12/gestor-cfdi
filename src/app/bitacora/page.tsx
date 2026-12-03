import { AppShell } from "@/components/AppShell";
import { IconoBitacora, IconoDescargar } from "@/components/Iconos";
import { Paginacion } from "@/components/Paginacion";
import { Aviso } from "@/components/ui/Aviso";
import { BotonEnlace } from "@/components/ui/Boton";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { clientesEnDetalles, describirDetalle, nombreAccion } from "@/lib/bitacora-texto";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { describirPagina, leerPagina, rangoDePagina } from "@/lib/paginacion";
import { supabaseServidor } from "@/lib/supabase-servidor";

export const metadata = { title: `Bitácora · ${NOMBRE_APP}` };

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

export default async function BitacoraPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") {
    return (
      <AppShell active="/bitacora">
        <EncabezadoPagina titulo="Bitácora" descripcion="El registro de quién hizo cada acción y cuándo." />
        <Aviso tono="info" titulo="Solo el administrador puede consultar la bitácora">
          Si necesitas revisar un registro, pídeselo al administrador de tu despacho.
        </Aviso>
      </AppShell>
    );
  }

  const supabase = await supabaseServidor();
  // De 10 en 10 como los demás listados (B4). Primero cuántos registros hay, para ajustar una página que ya no existe; luego solo los de la página.
  const { count, error: errorConteo } = await supabase.from("bitacora").select("id", { count: "exact", head: true });
  if (errorConteo) throw new Error(`No se pudo leer la bitácora: ${errorConteo.message}`);
  const pagina = describirPagina(leerPagina((await searchParams).pagina), count ?? 0);
  const { desde, hasta } = rangoDePagina(pagina.pagina);
  const { data, error } = await supabase
    .from("bitacora")
    .select("accion, detalle, ocurrido_en, usuario(nombre), factura(uuid_fiscal, nombre_emisor)")
    .order("ocurrido_en", { ascending: false })
    .order("id", { ascending: false })
    .range(desde, hasta);
  if (error) throw new Error(`No se pudo leer la bitácora: ${error.message}`);

  // D6: nombres de los clientes de las exportaciones y cierres, para mostrar el detalle en palabras (RLS: solo los tuyos).
  const ids = clientesEnDetalles((data ?? []).map((r) => r.detalle as Record<string, unknown> | null));
  const { data: clientes } = ids.length
    ? await supabase.from("clientes").select("id, razon_social").in("id", ids)
    : { data: [] as { id: string; razon_social: string }[] };
  const nombres = new Map((clientes ?? []).map((c) => [c.id as string, c.razon_social as string]));
  const filas = data ?? [];

  return (
    <AppShell active="/bitacora">
      <EncabezadoPagina
        contexto={perfil.despacho}
        titulo="Bitácora"
        descripcion="Quién hizo cada acción y cuándo. Los registros no se pueden modificar ni borrar. Lo más reciente va primero."
        acciones={
          // D7: toda la bitácora en CSV (solo el administrador, igual que esta página).
          <BotonEnlace href="/bitacora/exportar" download variante="secundario" icono={<IconoDescargar size={16} />}>
            Exportar a CSV
          </BotonEnlace>
        }
      />

      <Tarjeta etiqueta="Registros de la bitácora" relleno={false}>
        {filas.length === 0 ? (
          <EstadoVacio
            icono={<IconoBitacora size={22} />}
            titulo="Aún no hay acciones registradas"
            descripcion="Cuando alguien suba, apruebe, corrija o exporte algo, quedará anotado aquí con su nombre y la hora."
          />
        ) : (
          // Solo la tabla se desplaza de lado; la paginación queda fija debajo.
          <Tabla etiqueta="Registros de la bitácora" minAncho={760}>
            <thead>
              <tr>
                <Th>Cuándo</Th>
                <Th>Quién</Th>
                <Th>Acción</Th>
                <Th>Factura</Th>
                <Th>Detalle</Th>
              </tr>
            </thead>
            <tbody>
              {filas.map((r, i) => {
                const usuario = r.usuario as unknown as { nombre: string } | null;
                const factura = r.factura as unknown as { uuid_fiscal: string; nombre_emisor: string | null } | null;
                return (
                  <Fila key={i} interactiva={false}>
                    <Td className="text-sm whitespace-nowrap">{fecha(r.ocurrido_en)}</Td>
                    <Td>{usuario?.nombre ?? "—"}</Td>
                    <Td className="font-medium">{nombreAccion(r.accion, r.detalle)}</Td>
                    <Td>
                      {factura ? (
                        <>
                          <span className="block">{factura.nombre_emisor ?? "—"}</span>
                          <span className="font-mono text-micro text-text-muted">{factura.uuid_fiscal}</span>
                        </>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </Td>
                    <Td atenuada className="text-small">
                      {describirDetalle(r.accion, r.detalle as Record<string, unknown> | null, nombres) ??
                        (r.detalle ? JSON.stringify(r.detalle) : "—")}
                    </Td>
                  </Fila>
                );
              })}
            </tbody>
          </Tabla>
        )}
        {filas.length > 0 && (
          <div className="border-t border-border">
            <Paginacion ruta="/bitacora" pagina={pagina} nombre="registros" />
          </div>
        )}
      </Tarjeta>
    </AppShell>
  );
}
