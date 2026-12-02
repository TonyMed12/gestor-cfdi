import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { VERSION_AVISO } from "@/lib/aviso-privacidad";
import { NOMBRE_APP } from "@/lib/config";
import { getCliente, getPerfil } from "@/lib/datos";
import { DIAS_VIGENCIA_EXPORTACION, exportacionVigente } from "@/lib/eliminacion";
import { fechaLarga, retencionPorAnio } from "@/lib/retencion";
import { supabaseServidor } from "@/lib/supabase-servidor";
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

  return (
    <AppShell active="/clientes">
      <header className="flex flex-col gap-1">
        <span className="text-sm text-text-muted">
          <Link href="/clientes">Clientes</Link> / <Link href={`/clientes/${cliente.id}`}>{cliente.razonSocial}</Link> / Datos
        </span>
        <h1 className="m-0 text-[30px] font-bold">Datos de {cliente.razonSocial}</h1>
        <span className="font-mono text-sm text-text-muted">{cliente.rfc}</span>
      </header>

      <section className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-6">
        <h2 className="m-0 text-lg font-semibold">Aviso de privacidad</h2>
        {aviso?.aviso_version ? (
          <p className="m-0 text-[15px]">
            Aceptó la versión <strong>{aviso.aviso_version}</strong>
            {aviso.aviso_aceptado_en ? ` el ${fechaHora(aviso.aviso_aceptado_en)}` : ""}
            {quienAcepto?.nombre ? `; lo registró ${quienAcepto.nombre}` : ""}.
            {aviso.aviso_version !== VERSION_AVISO && ` La versión vigente es ${VERSION_AVISO}: hay que pedir la aceptación de nuevo.`}
          </p>
        ) : (
          <p className="m-0 text-[15px]">
            No hay aceptación registrada del aviso de privacidad (el cliente se dio de alta antes de que se pidiera).
          </p>
        )}
        <p className="m-0 text-sm text-text-muted">
          <Link href="/privacidad">Ver el aviso de privacidad</Link>
          {esAdmin && <> · <Link href="/arco">Solicitudes ARCO</Link></>}
        </p>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-lg font-semibold">Retención de cinco años</h2>
          <p className="m-0 text-sm text-text-muted">
            Cada factura se conserva cinco años contados desde el 30 de abril del año siguiente al de su emisión (fecha
            límite de la declaración anual). Antes de esa fecha no se puede borrar, salvo que el cliente lo pida al
            terminar la relación.
          </p>
        </div>
        {retencion.length === 0 ? (
          <p className="m-0 text-sm text-text-muted">Este cliente aún no tiene facturas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-text-muted">
                  <th className="py-2 pr-3 font-semibold">Año de emisión</th>
                  <th className="px-3 py-2 text-right font-semibold">Facturas</th>
                  <th className="px-3 py-2 font-semibold">Conservar hasta</th>
                  <th className="py-2 pl-3 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {retencion.map((r) => (
                  <tr key={r.anio} className="border-t border-[#EEF1F4]">
                    <td className="py-2 pr-3">{r.anio}</td>
                    <td className="px-3 py-2 text-right">{r.facturas.toLocaleString("es-MX")}</td>
                    <td className="px-3 py-2">{fechaLarga(r.vence)}</td>
                    <td className="py-2 pl-3">{r.enRetencion ? "En retención" : "Retención vencida"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {puedeExportar && (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold">Exportar todos los datos</h2>
            <p className="m-0 text-sm text-text-muted">
              Un archivo ZIP con las facturas y sus conceptos (CSV y Excel), el resumen de cada periodo, los archivos
              originales{esAdmin ? " y la bitácora del cliente" : ""}. Puede tardar varios minutos si hay muchos archivos.
              La exportación queda en la bitácora.
            </p>
          </div>
          <a
            href={`/clientes/${cliente.id}/datos/exportar`}
            download
            className="inline-flex h-11 w-fit items-center rounded-lg bg-accent px-5 text-sm font-semibold text-white no-underline hover:bg-accent-hover"
          >
            Descargar exportación completa (ZIP)
          </a>
          {esAdmin && (
            <p className="m-0 text-sm text-text-muted">
              {ultima
                ? `Última exportación completa: ${fechaHora(ultima.ocurrido_en)}${ultima.usuario?.nombre ? `, por ${ultima.usuario.nombre}` : ""}.${
                    ultima.detalle?.archivos_faltantes
                      ? ` ${ultima.detalle.archivos_faltantes} archivo(s) no se pudieron leer del almacenamiento (están listados en LEEME.txt).`
                      : ""
                  }${vigente ? "" : ` Ya pasaron más de ${DIAS_VIGENCIA_EXPORTACION} días: para eliminar hay que exportar de nuevo.`}`
                : "Aún no hay una exportación completa de este cliente."}
            </p>
          )}
        </section>
      )}

      {esAdmin && (
        <section className="flex flex-col gap-4 rounded-xl border border-[#B42318] bg-surface p-6">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold">Eliminar los datos del cliente</h2>
            <p className="m-0 text-sm text-text-muted">
              Borra al cliente con sus archivos, facturas, periodos (también los cerrados), categorías propias y reglas.
              No se puede deshacer. Requiere una exportación completa de los últimos {DIAS_VIGENCIA_EXPORTACION} días,
              sin archivos ni cambios posteriores. En la bitácora queda quién lo hizo, cuándo, el motivo y cuánto se
              borró.
              {enRetencion > 0 &&
                ` Hay ${enRetencion.toLocaleString("es-MX")} factura(s) en retención de cinco años: solo se borran si el cliente lo pidió al terminar la relación.`}
            </p>
          </div>
          <EliminarDatos
            clienteId={cliente.id}
            razonSocial={cliente.razonSocial}
            rfc={cliente.rfc}
            facturasEnRetencion={enRetencion}
            puedeEliminar={vigente}
          />
        </section>
      )}
    </AppShell>
  );
}
