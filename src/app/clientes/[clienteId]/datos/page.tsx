import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoDescargar } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { VERSION_AVISO } from "@/lib/aviso-privacidad";
import { NOMBRE_APP } from "@/lib/config";
import { getCliente, getPerfil } from "@/lib/datos";
import { DIAS_VIGENCIA_EXPORTACION, exportacionVigente } from "@/lib/eliminacion";
import { fechaLarga, retencionPorAnio } from "@/lib/retencion";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { PestanasCliente } from "../PestanasCliente";
import { EliminarDatos } from "./EliminarDatos";

export const metadata = { title: `Datos del cliente · ${NOMBRE_APP}` };

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

// Datos del cliente (D5, L5, L4): aceptación del aviso de privacidad, retención de sus facturas, exportación completa
// y eliminación de sus datos. La exportación la hacen el administrador y el contador; eliminar, solo el administrador.
export default async function DatosClientePage({ params }: { params: Promise<{ clienteId: string }> }) {
  const { clienteId } = await params;
  const [cliente, perfil] = await Promise.all([getCliente(clienteId), getPerfil()]);
  if (!cliente) notFound();
  const esAdmin = perfil?.rol === "administrador";
  const puedeExportar = esAdmin || perfil?.rol === "contador";
  const supabase = await supabaseServidor();

  // L4: qué versión del aviso aceptó, cuándo y quién lo registró. Si falta el script 40, se muestra como pendiente.
  const { data: aviso } = await supabase
    .from("clientes").select("aviso_version, aviso_aceptado_en, aviso_aceptado_por").eq("id", cliente.id).maybeSingle();
  const { data: quienAcepto } = aviso?.aviso_aceptado_por
    ? await supabase.from("usuario").select("nombre").eq("id", aviso.aviso_aceptado_por).maybeSingle()
    : { data: null };

  // L5: fechas de emisión de todas sus facturas, por lotes (Supabase entrega 1000 filas por consulta).
  const fechas: string[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("factura").select("emitido_en").eq("cliente_id", cliente.id).order("emitido_en").order("id").range(desde, desde + 999);
    if (error) throw new Error(`No se pudieron leer las facturas: ${error.message}`);
    fechas.push(...data.map((f) => f.emitido_en as string));
    if (data.length < 1000) break;
  }
  const retencion = retencionPorAnio(fechas);
  const enRetencion = retencion.filter((r) => r.enRetencion).reduce((s, r) => s + r.facturas, 0);

  // D5: la última exportación completa (solo el administrador lee la bitácora).
  const { data: exportaciones } = esAdmin
    ? await supabase
        .from("bitacora").select("ocurrido_en, detalle, usuario(nombre)")
        .eq("accion", "exporto").eq("detalle->>tipo", "datos_cliente")
        .eq("detalle->>cliente_id", cliente.id).eq("detalle->>completa", "true")
        .order("ocurrido_en", { ascending: false }).limit(1)
    : { data: null };
  const ultima = exportaciones?.[0] as
    | { ocurrido_en: string; detalle: { archivos_faltantes?: number } | null; usuario: { nombre: string } | null }
    | undefined;
  const vigente = ultima ? exportacionVigente(ultima.ocurrido_en) : false;

  const textoUltima = ultima
    ? `Última exportación completa: ${fechaHora(ultima.ocurrido_en)}${ultima.usuario?.nombre ? `, por ${ultima.usuario.nombre}` : ""}.${
        ultima.detalle?.archivos_faltantes
          ? ` ${ultima.detalle.archivos_faltantes === 1 ? "1 archivo no se pudo" : `${ultima.detalle.archivos_faltantes} archivos no se pudieron`} leer del almacenamiento (están en la lista de LEEME.txt).`
          : ""
      }${vigente ? "" : ` Ya pasaron más de ${DIAS_VIGENCIA_EXPORTACION} días: para eliminar hay que exportar de nuevo.`}`
    : "Aún no hay una exportación completa de este cliente.";
  const avisoAlDia = aviso?.aviso_version === VERSION_AVISO;

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        migas={[
          { etiqueta: "Clientes", href: "/clientes" },
          { etiqueta: cliente.razonSocial, href: `/clientes/${cliente.id}` },
          { etiqueta: "Datos" },
        ]}
        titulo={`Datos de ${cliente.razonSocial}`}
        descripcion="Consulta su aviso de privacidad y cuánto tiempo hay que conservar sus facturas; exporta todo lo suyo o elimínalo al terminar la relación."
      >
        <span className="font-mono">{cliente.rfc}</span>
      </EncabezadoPagina>

      <PestanasCliente clienteId={cliente.id} activa="ajustes" conAjustes={puedeExportar} />

      {!puedeExportar && (
        <Aviso tono="info" titulo="Solo consulta">
          La exportación la hacen el administrador o el contador, y solo el administrador puede eliminar los datos de un
          cliente.
        </Aviso>
      )}

      <Tarjeta
        titulo="Aviso de privacidad"
        acciones={
          aviso?.aviso_version ? (
            avisoAlDia ? (
              <Insignia tono="exito">Aceptado</Insignia>
            ) : (
              <Insignia tono="aviso">Aceptó una versión anterior</Insignia>
            )
          ) : (
            <Insignia tono="aviso">Sin aceptación registrada</Insignia>
          )
        }
      >
        {aviso?.aviso_version ? (
          <p className="m-0 text-body">
            Aceptó la versión <strong>{aviso.aviso_version}</strong>
            {aviso.aviso_aceptado_en ? ` el ${fechaHora(aviso.aviso_aceptado_en)}` : ""}
            {quienAcepto?.nombre ? `; lo registró ${quienAcepto.nombre}` : ""}.
            {aviso.aviso_version !== VERSION_AVISO && ` La versión vigente es ${VERSION_AVISO}: hay que pedir la aceptación de nuevo.`}
          </p>
        ) : (
          <p className="m-0 text-body">
            No hay aceptación registrada del aviso de privacidad (el cliente se dio de alta antes de que se pidiera).
          </p>
        )}
        <p className="m-0 text-sm text-text-muted">
          <Link href="/privacidad">Ver el aviso de privacidad</Link>
          {esAdmin && <> · <Link href="/arco">Solicitudes ARCO</Link></>}
        </p>
      </Tarjeta>

      <Tarjeta
        titulo="Retención de cinco años"
        descripcion="Cada factura se conserva cinco años contados desde el 30 de abril del año siguiente al de su emisión (fecha límite de la declaración anual). Antes de esa fecha no se puede borrar, salvo que el cliente lo pida al terminar la relación."
        relleno={false}
      >
        {retencion.length === 0 ? (
          <EstadoVacio
            compacto
            titulo="Este cliente aún no tiene facturas"
            descripcion="Cuando lleguen, aquí verás hasta cuándo hay que conservar las de cada año."
          />
        ) : (
          <Tabla etiqueta="Retención de facturas por año de emisión" minAncho={520}>
            <thead>
              <tr>
                <Th>Año de emisión</Th>
                <Th alinear="derecha">Facturas</Th>
                <Th>Conservar hasta</Th>
                <Th>Estado</Th>
              </tr>
            </thead>
            <tbody>
              {retencion.map((r) => (
                <Fila key={r.anio}>
                  <Td numero>{r.anio}</Td>
                  <Td alinear="derecha" numero>{r.facturas.toLocaleString("es-MX")}</Td>
                  <Td>{fechaLarga(r.vence)}</Td>
                  <Td>
                    {r.enRetencion ? <Insignia tono="info">En retención</Insignia> : <Insignia tono="neutro">Retención vencida</Insignia>}
                  </Td>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      {puedeExportar && (
        <Tarjeta
          titulo="Exportar todos los datos"
          descripcion={`Un archivo ZIP con las facturas y sus conceptos (CSV y Excel), el resumen de cada periodo, los archivos originales${esAdmin ? " y la bitácora del cliente" : ""}. Puede tardar varios minutos si hay muchos archivos. La exportación queda en la bitácora.`}
        >
          <div>
            <BotonEnlace href={`/clientes/${cliente.id}/datos/exportar`} download icono={<IconoDescargar size={16} />}>
              Descargar exportación completa (ZIP)
            </BotonEnlace>
          </div>
          {esAdmin && <p className="m-0 text-sm text-text-muted">{textoUltima}</p>}
        </Tarjeta>
      )}

      {esAdmin && (
        <>
          <Aviso tono="aviso" titulo="Zona de cuidado: eliminar los datos del cliente">
            Borra al cliente con sus archivos, facturas, periodos (también los cerrados), categorías propias y reglas. No se
            puede deshacer. Requiere una exportación completa de los últimos {DIAS_VIGENCIA_EXPORTACION} días, sin archivos
            ni cambios posteriores. En la bitácora queda quién lo hizo, cuándo, el motivo y cuánto se borró.
            {enRetencion > 0 &&
              ` Hay ${enRetencion === 1 ? "1 factura" : `${enRetencion.toLocaleString("es-MX")} facturas`} en retención de cinco años: solo se borran si el cliente lo pidió al terminar la relación.`}
          </Aviso>
          <EliminarDatos
            clienteId={cliente.id}
            razonSocial={cliente.razonSocial}
            rfc={cliente.rfc}
            facturasEnRetencion={enRetencion}
            puedeEliminar={vigente}
            diasVigencia={DIAS_VIGENCIA_EXPORTACION}
            ultimaExportacion={textoUltima}
          />
        </>
      )}
    </AppShell>
  );
}
