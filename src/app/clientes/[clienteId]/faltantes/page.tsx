import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getDatosAviso } from "@/lib/avisos-datos";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { ETIQUETA_FALTANTE, fechaEnPalabras } from "@/lib/faltantes";
import { AvisoCliente } from "./AvisoCliente";

export const metadata = { title: `Faltantes del cliente · ${NOMBRE_APP}` };

const esUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

// I1: lista de faltantes de un cliente con su motivo. I2: el aviso para el cliente con esa lista y sus archivos ilegibles.
export default async function FaltantesClientePage({ params }: { params: Promise<{ clienteId: string }> }) {
  const { clienteId } = await params;
  const [datos, perfil] = await Promise.all([esUuid(clienteId) ? getDatosAviso(clienteId) : undefined, getPerfil()]);
  if (!datos) notFound();
  const { cliente, faltantes, ilegibles, aviso, fallos } = datos;
  // I2: solo administrador y contador contactan al cliente (como con el enlace de envío, G9).
  const puedeAvisar = perfil?.rol === "administrador" || perfil?.rol === "contador";

  return (
    <AppShell active="/clientes">
      <header className="flex flex-col gap-1">
        <span className="text-sm text-text-muted">
          <Link href="/dashboard">Tablero</Link> / <Link href={`/clientes/${cliente.id}`}>{cliente.razonSocial}</Link>
        </span>
        <h1 className="m-0 text-[30px] font-bold">Faltantes de {cliente.razonSocial}</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Documentos que aún no están en el repositorio: facturas leídas de PDF sin su XML, comprobantes relacionados
          cuyo original no ha llegado y facturas PPD sin complemento de pago.
        </p>
      </header>

      {fallos.length > 0 && (
        <p role="status" className="m-0 rounded-lg border border-border bg-warn-soft px-4 py-2.5 text-sm text-warn-soft-text">
          La lista puede estar incompleta: no se pudo consultar una parte ({fallos.join(", ")}).
        </p>
      )}

      <section className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[720px] border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-text-muted">
              <th className="px-5 py-3.5 font-semibold">Tipo</th>
              <th className="px-3 py-3.5 font-semibold">Motivo</th>
              <th className="px-3 py-3.5 font-semibold">Folio fiscal que falta</th>
              <th className="px-3 py-3.5 font-semibold">Fecha</th>
              <th className="px-5 py-3.5"><span className="sr-only">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            {faltantes.map((f) => (
              <tr key={`${f.tipo}-${f.facturaId}-${f.uuid}`} className="border-t border-[#EEF1F4] align-top">
                <td className="px-5 py-3.5 font-semibold whitespace-nowrap">{ETIQUETA_FALTANTE[f.tipo] ?? f.tipo}</td>
                <td className="px-3 py-3.5">{f.motivo}</td>
                <td className="px-3 py-3.5 font-mono text-[13px] break-all">{f.tipo === "ppd_sin_pago" ? "Complemento de pago" : (f.uuid ?? "—")}</td>
                <td className="px-3 py-3.5 whitespace-nowrap">{fechaEnPalabras(f.fecha)}</td>
                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                  {f.archivoId ? (
                    <Link href={`/clientes/${cliente.id}/archivos/${f.archivoId}`} className="text-sm font-semibold">Ver factura</Link>
                  ) : f.facturaId ? (
                    <Link href={`/revision/${f.facturaId}`} className="text-sm font-semibold">Ver factura</Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {faltantes.length === 0 && (
          <p className="m-0 px-5 py-8 text-center text-sm text-text-muted">A este cliente no le falta ningún documento.</p>
        )}
      </section>

      {ilegibles.length > 0 && (
        <section className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-6">
          <h2 className="m-0 text-lg font-semibold">Archivos que no se pudieron leer ({ilegibles.length})</h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
            {ilegibles.map((a) => (
              <li key={a.archivoId}>{a.paraCliente}</li>
            ))}
          </ul>
          <span className="text-[13px] text-text-muted">
            Así se le dice al cliente. El motivo técnico de cada archivo está en su repositorio.
          </span>
        </section>
      )}

      {aviso && puedeAvisar && <AvisoCliente clienteId={cliente.id} asunto={aviso.asunto} texto={aviso.texto} />}
      {aviso && !puedeAvisar && (
        <p role="note" className="m-0 rounded-lg border border-border bg-[#F6F8FA] px-3.5 py-3 text-sm">
          <span className="font-semibold">Solo consulta.</span> El aviso al cliente lo generan el administrador o el contador.
        </p>
      )}
    </AppShell>
  );
}
