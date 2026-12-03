import { AppShell } from "@/components/AppShell";
import { IconoBasura } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { describirConteos, type ConteosEliminacion } from "@/lib/eliminacion";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { ReintentarArchivos } from "./ReintentarArchivos";

export const metadata = { title: `Clientes eliminados · ${NOMBRE_APP}` };

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

const MIGAS = [{ etiqueta: "Clientes", href: "/clientes" }, { etiqueta: "Eliminados" }];

type Eliminacion = {
  id: string;
  rfc: string;
  razon_social: string;
  a_solicitud_del_cliente: boolean;
  motivo: string | null;
  facturas_en_retencion: number;
  conteos: ConteosEliminacion | null;
  rutas_pendientes: string[] | null;
  estado: "en_curso" | "datos_borrados" | "terminada";
  iniciada_en: string;
  archivos_borrados: number | null;
  usuario: { nombre: string } | null;
};

// Registro de los clientes cuyos datos se eliminaron (D5, RF-50). Solo el administrador (también por RLS).
// La constancia de cada eliminación está además en la bitácora.
export default async function ClientesEliminadosPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") {
    return (
      <AppShell active="/clientes">
        <EncabezadoPagina
          migas={MIGAS}
          titulo="Clientes eliminados"
          descripcion="Registro de los clientes cuyos datos fueron eliminados."
        />
        <Aviso
          tono="info"
          titulo="Solo el administrador puede consultar este registro"
          accion={
            <BotonEnlace href="/clientes" variante="secundario" tamano="sm">
              Volver a clientes
            </BotonEnlace>
          }
        >
          Cualquier dato de un cliente eliminado debe solicitarse al administrador del despacho.
        </Aviso>
      </AppShell>
    );
  }
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("eliminacion_cliente")
    .select("id, rfc, razon_social, a_solicitud_del_cliente, motivo, facturas_en_retencion, conteos, rutas_pendientes, estado, iniciada_en, archivos_borrados, usuario(nombre)")
    .order("iniciada_en", { ascending: false })
    .limit(200);
  const eliminaciones = (data ?? []) as unknown as Eliminacion[];
  const aMedias = eliminaciones.filter((e) => e.estado !== "terminada").length;

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        migas={MIGAS}
        titulo="Clientes eliminados"
        descripcion="Clientes eliminados al terminar la relación, con la persona responsable y el motivo. De ellos solo quedan este registro y la bitácora."
      />

      {error ? (
        <Aviso tono="error" titulo="No se pudo leer el registro">
          Es necesario volver a cargar la página. Si es la primera vez que se usa, debe avisarse a quien administra la instalación: falta actualizar la base de datos.
        </Aviso>
      ) : (
        <>
          {aMedias > 0 && (
            <Aviso
              tono="aviso"
              titulo={
                aMedias === 1
                  ? "Una eliminación quedó a medias: faltan archivos por borrar"
                  : `${aMedias} eliminaciones quedaron a medias: faltan archivos por borrar`
              }
            >
              Los datos ya no están en la base, pero algunos archivos originales siguen en el almacenamiento. Se eliminan con &quot;Borrar los archivos pendientes&quot; en su fila.
            </Aviso>
          )}
          <Tarjeta titulo={`Registro de eliminaciones (${eliminaciones.length})`} relleno={false}>
            {eliminaciones.length === 0 ? (
              <EstadoVacio
                icono={<IconoBasura size={22} />}
                titulo="No se ha eliminado ningún cliente"
                descripcion="Cuando se eliminen los datos de un cliente desde &quot;Ajustes y datos&quot; de su ficha, quedará aquí la constancia."
              />
            ) : (
              <Tabla etiqueta="Clientes eliminados" minAncho={880}>
                <thead>
                  <tr>
                    <Th>Cliente</Th>
                    <Th>Cuándo y quién</Th>
                    <Th>Motivo</Th>
                    <Th>Qué se borró</Th>
                    <Th>Archivos originales</Th>
                  </tr>
                </thead>
                <tbody>
                  {eliminaciones.map((e) => (
                    <Fila key={e.id} className="align-top">
                      <Td className="align-top">
                        <span className="block font-semibold">{e.razon_social}</span>
                        <span className="font-mono text-small text-text-muted">{e.rfc}</span>
                      </Td>
                      <Td className="align-top">
                        <span className="block whitespace-nowrap">{fechaHora(e.iniciada_en)}</span>
                        <span className="text-small text-text-muted">{e.usuario?.nombre ?? "—"}</span>
                      </Td>
                      <Td className="align-top text-sm">
                        {e.a_solicitud_del_cliente ? "A solicitud del cliente. " : ""}
                        {e.motivo ?? (e.a_solicitud_del_cliente ? "" : "—")}
                        {e.facturas_en_retencion > 0 && (
                          <span className="block text-small text-text-muted">
                            {e.facturas_en_retencion === 1
                              ? "1 factura estaba"
                              : `${e.facturas_en_retencion.toLocaleString("es-MX")} facturas estaban`}{" "}
                            en retención de cinco años.
                          </span>
                        )}
                      </Td>
                      <Td className="align-top text-sm">{describirConteos(e.conteos)}</Td>
                      <Td className="align-top text-sm">
                        {e.estado === "terminada" ? (
                          <span className="flex flex-col items-start gap-1.5">
                            <Insignia tono="exito">Borrados</Insignia>
                            <span className="text-small text-text-muted">
                              {(e.archivos_borrados ?? 0).toLocaleString("es-MX")} del almacenamiento
                            </span>
                          </span>
                        ) : (
                          <span className="flex flex-col items-start gap-2">
                            <Insignia tono="aviso">
                              Faltan {(e.rutas_pendientes?.length ?? 0).toLocaleString("es-MX")} por borrar
                            </Insignia>
                            <ReintentarArchivos eliminacionId={e.id} cliente={e.razon_social} />
                          </span>
                        )}
                      </Td>
                    </Fila>
                  ))}
                </tbody>
              </Tabla>
            )}
          </Tarjeta>
        </>
      )}
    </AppShell>
  );
}
