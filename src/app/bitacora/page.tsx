import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { IconoBitacora, IconoDescargar } from "@/components/Iconos";
import { Paginacion } from "@/components/Paginacion";
import { Aviso } from "@/components/ui/Aviso";
import { BotonEnlace, clasesBoton } from "@/components/ui/Boton";
import { clasesControl } from "@/components/ui/Campo";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { nombresDeClientes, paginaDeBitacora } from "@/lib/bitacora-consulta";
import { ACCIONES, nombreAccion, textoDetalle } from "@/lib/bitacora-texto";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { leerFiltrosBitacora } from "@/lib/filtros-bitacora";
import { leerPagina } from "@/lib/paginacion";
import { supabaseServidor } from "@/lib/supabase-servidor";

export const metadata = { title: `Bitácora · ${NOMBRE_APP}` };

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

export default async function BitacoraPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") {
    return (
      <AppShell active="/bitacora">
        <EncabezadoPagina titulo="Bitácora" descripcion="Registro de las acciones realizadas, con la persona y la fecha en que se hicieron." />
        <Aviso tono="info" titulo="Solo el administrador puede consultar la bitácora">
          Si necesitas revisar un registro, pídeselo al administrador de tu despacho.
        </Aviso>
      </AppShell>
    );
  }

  const supabase = await supabaseServidor();
  const parametros = await searchParams;
  const filtros = leerFiltrosBitacora(parametros);
  const filtrando = Object.keys(filtros).length > 0;
  // De 10 en 10 como los demás listados (B4).
  const { pagina, filas } = await paginaDeBitacora(supabase, filtros, leerPagina(parametros.pagina));
  // D6: nombres de los clientes del detalle (RLS: solo los tuyos). Las listas de los filtros, igual.
  const [nombres, { data: personas }, { data: clientes }] = await Promise.all([
    nombresDeClientes(supabase, filas),
    supabase.from("usuario").select("id, nombre").order("nombre"),
    supabase.from("clientes").select("id, razon_social").order("razon_social"),
  ]);
  const consulta = new URLSearchParams(filtros as Record<string, string>).toString();

  return (
    <AppShell active="/bitacora">
      <EncabezadoPagina
        contexto={perfil.despacho}
        titulo="Bitácora"
        descripcion="Registro de las acciones realizadas, con persona y fecha. No puede modificarse ni borrarse; lo más reciente aparece primero."
        acciones={
          // D7 y T15: la bitácora (con los filtros puestos) en CSV (solo el administrador, igual que esta página).
          <BotonEnlace href={`/bitacora/exportar${consulta ? `?${consulta}` : ""}`} download variante="secundario" icono={<IconoDescargar size={16} />}>
            Exportar a CSV
          </BotonEnlace>
        }
      />

      <Tarjeta etiqueta="Filtros de la bitácora">
        <form action="/bitacora" method="get" className="flex flex-wrap items-end gap-3">
          <Filtro nombre="persona" etiqueta="Persona" valor={filtros.persona} opciones={(personas ?? []).map((p) => [p.id, p.nombre])} />
          <Filtro nombre="accion" etiqueta="Acción" valor={filtros.accion} opciones={Object.entries(ACCIONES)} />
          <Filtro nombre="cliente" etiqueta="Cliente" valor={filtros.cliente} opciones={(clientes ?? []).map((c) => [c.id, c.razon_social])} />
          {(["desde", "hasta"] as const).map((campo) => (
            <label key={campo} className="flex flex-col gap-1 text-sm font-semibold">
              {campo === "desde" ? "Desde" : "Hasta"}
              <input type="date" name={campo} defaultValue={filtros[campo]} className={clasesControl({ compacto: true })} />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Texto en el detalle
            <input type="search" name="texto" defaultValue={filtros.texto} maxLength={80} className={clasesControl({ compacto: true })} />
          </label>
          <button type="submit" className={clasesBoton({ tamano: "sm" })}>Filtrar</button>
          {filtrando && <Link href="/bitacora" className={clasesBoton({ variante: "sutil", tamano: "sm" })}>Quitar filtros</Link>}
        </form>
      </Tarjeta>

      <Tarjeta etiqueta="Registros de la bitácora" relleno={false}>
        {filas.length === 0 ? (
          <EstadoVacio
            icono={<IconoBitacora size={22} />}
            titulo={filtrando ? "Ningún registro con esos filtros" : "Aún no hay acciones registradas"}
            descripcion="Cada carga, aprobación, corrección o exportación quedará registrada con el nombre de la persona y la hora."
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
                const usuario = r.usuario;
                const factura = r.factura;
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
                      {textoDetalle(r.accion, r.detalle, nombres)}
                    </Td>
                  </Fila>
                );
              })}
            </tbody>
          </Tabla>
        )}
        {filas.length > 0 && (
          <div className="border-t border-border">
            <Paginacion ruta="/bitacora" parametros={filtros} pagina={pagina} nombre="registros" />
          </div>
        )}
      </Tarjeta>
    </AppShell>
  );
}

function Filtro({ nombre, etiqueta, valor, opciones }: { nombre: string; etiqueta: string; valor?: string; opciones: string[][] }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {etiqueta}
      <select name={nombre} defaultValue={valor ?? ""} className={clasesControl({ compacto: true })}>
        <option value="">Todos</option>
        {opciones.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
      </select>
    </label>
  );
}
