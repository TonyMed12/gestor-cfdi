import { getAnomalias } from "@/lib/anomalias-datos";
import { buscarEn69b } from "@/lib/configuracion-datos";
import { getFacturaDeArchivo } from "@/lib/datos";
import { avisoLista69b } from "@/lib/lista-69b";
import type { Factura } from "@/lib/types";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";

// Avisos de una factura para quien la revisa (componente de servidor): emisor en la lista 69-B (F3) y anomalías (I3).
// Son avisos: no bloquean ni aprueban nada. Se usa en la revisión y en el detalle del archivo.
// Orden: primero la lista 69-B (es del emisor y pesa más), luego las alertas de la propia factura.
export async function AvisosFactura({ factura }: { factura: Factura }) {
  const [en69b, anomalias] = await Promise.all([buscarEn69b(factura.emisorRfc), getAnomalias([factura])]);
  const alertas = anomalias.get(factura.id) ?? [];
  if (!en69b && alertas.length === 0) return null;
  const aviso69b = en69b ? avisoLista69b(en69b) : null;

  return (
    <section aria-label="Alertas de esta factura" className="flex flex-col gap-2.5">
      {aviso69b && (
        <Aviso
          tono={aviso69b.aclarado ? "info" : "aviso"}
          titulo={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              {aviso69b.titulo}
              <AyudaTermino termino="lista69b" />
            </span>
          }
        >
          <p className="m-0">{aviso69b.texto}</p>
        </Aviso>
      )}
      {alertas.map((a) => (
        <Aviso
          key={a.tipo}
          tono="aviso"
          titulo={`Alerta: ${a.titulo}`}
          accion={
            a.facturaRelacionadaId ? (
              <BotonEnlace href={`/revision/${a.facturaRelacionadaId}`} variante="secundario" tamano="sm">
                Ver la otra factura
              </BotonEnlace>
            ) : undefined
          }
        >
          <p className="m-0">{a.motivo}</p>
        </Aviso>
      ))}
      {alertas.length > 0 && (
        <p className="m-0 flex flex-wrap items-center gap-x-1 text-small text-text-muted">
          Las alertas son avisos para revisar: no cambian el estado de la factura.
          <AyudaTermino termino="alertaFactura" />
        </p>
      )}
    </section>
  );
}

// Lo mismo, a partir del archivo (detalle del CFDI). Si el archivo no tiene factura leída, no muestra nada.
export async function AvisosDeArchivo({ archivoId }: { archivoId: string }) {
  const factura = await getFacturaDeArchivo(archivoId);
  return factura ? <AvisosFactura factura={factura} /> : null;
}
