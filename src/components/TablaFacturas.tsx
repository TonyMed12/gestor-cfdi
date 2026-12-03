import Link from "next/link";
import { clasesBoton } from "@/components/ui/Boton";
import { InsigniaEstado } from "@/components/ui/Insignia";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import type { FacturaListado } from "@/lib/datos";
import { dinero, equivalenteEnPesos } from "@/lib/formato";

// Tabla de facturas para listados (búsqueda por folio, facturas de un periodo).
// Cada fila lleva al detalle de la factura (pantalla de revisión).
export function TablaFacturas({
  facturas,
  mostrarCliente = true,
}: {
  facturas: FacturaListado[];
  mostrarCliente?: boolean;
}) {
  return (
    <Tabla etiqueta="Facturas" minAncho={mostrarCliente ? 1040 : 880}>
      <thead>
        <tr>
          <Th>Folio fiscal</Th>
          {mostrarCliente && <Th>Cliente</Th>}
          <Th>Emisor / receptor</Th>
          <Th>Fecha</Th>
          <Th alinear="derecha">Total</Th>
          <Th>Estado</Th>
          <ThAcciones texto="Acción" />
        </tr>
      </thead>
      <tbody>
        {facturas.map((r) => (
          <Fila key={r.id}>
            <Td mono className="text-small whitespace-nowrap">
              {r.uuid}
            </Td>
            {mostrarCliente && (
              <Td>
                <Link href={`/clientes/${r.clienteId}`} className="text-sm">
                  {r.cliente}
                </Link>
              </Td>
            )}
            <Td>
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold">{r.contraparte}</span>
                <span className="text-small text-text-muted">
                  {r.relacion === "recibida" ? "Recibida" : "Emitida"} ·{" "}
                  <span className="font-mono">{r.contraparteRfc}</span>
                </span>
              </div>
            </Td>
            <Td className="whitespace-nowrap">
              {new Date(r.fecha).toLocaleDateString("es-MX", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "America/Mexico_City",
              })}
            </Td>
            <Td alinear="derecha" numero>
              {dinero(r.total, r.moneda)}
              {equivalenteEnPesos(Number(r.total), r.moneda, r.tipoCambio) && (
                <span className="block text-small text-text-muted">≈ {equivalenteEnPesos(Number(r.total), r.moneda, r.tipoCambio)}</span>
              )}
            </Td>
            <Td>
              <div className="flex flex-col items-start gap-1">
                <InsigniaEstado tipo="revision" estado={r.estadoRevision} />
                {r.estadoSat && <InsigniaEstado tipo="sat" estado={r.estadoSat} />}
              </div>
            </Td>
            <Td alinear="derecha">
              <Link
                href={`/revision/${r.id}`}
                aria-label={`Ver la factura ${r.uuid}`}
                className={clasesBoton({ variante: "sutil", tamano: "sm" })}
              >
                Ver factura
              </Link>
            </Td>
          </Fila>
        ))}
      </tbody>
    </Tabla>
  );
}
