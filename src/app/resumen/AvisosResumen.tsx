import Link from "next/link";
import { getPpdSinComplemento } from "@/lib/datos-pagos";
import type { FacturaExportable } from "@/lib/exportar-resumen";
import { dinero, equivalenteEnPesos } from "@/lib/formato";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" });

// Avisos del resumen de un periodo:
//   - C9: facturas PPD del periodo sin complemento de pago en el repositorio del cliente (pide atención).
//   - L7: facturas en otra moneda que entraron convertidas a pesos, con su moneda original y su tipo de cambio (informa).
export async function AvisosResumen({
  clienteId,
  periodoId,
  facturas,
  fuera,
}: {
  clienteId: string;
  periodoId: string;
  facturas: FacturaExportable[];
  fuera: string[]; // ids de las facturas excluidas del resumen
}) {
  const excluidas = new Set(fuera);
  const convertidas = facturas.filter((f) => f.moneda !== "MXN" && !excluidas.has(f.id));
  const ppd = await getPpdSinComplemento({ clienteId, periodoId });
  if (convertidas.length === 0 && ppd.length === 0) return null;

  return (
    <>
      {ppd.length > 0 && (
        <Aviso
          tono="aviso"
          titulo={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              {ppd.length === 1 ? "1 factura PPD sin complemento de pago" : `${ppd.length} facturas PPD sin complemento de pago`}
              <AyudaTermino termino="ppd" />
            </span>
          }
        >
          <p className="m-0">
            Son facturas de este periodo que se pagan después o en parcialidades y aún no tienen complemento de pago en
            el repositorio del cliente. Pídeselos y súbelos: el aviso se quita solo. No cambia las cifras.
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {ppd.map((f) => (
              <li key={f.facturaId}>
                <Link href={`/revision/${f.facturaId}`} className="inline-flex min-h-8 flex-wrap items-center gap-x-1.5">
                  <span>{fecha(f.fecha)} · {f.contraparte} ·</span>
                  <span className="font-mono tabular-nums">{dinero(f.total, f.moneda)}</span>
                  <span className="font-mono text-small text-text-muted">{f.uuid}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Aviso>
      )}
      {convertidas.length > 0 && (
        <Aviso
          tono="info"
          titulo={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              {convertidas.length === 1 ? "1 factura en otra moneda, convertida a pesos" : `${convertidas.length} facturas en otra moneda, convertidas a pesos`}
              <AyudaTermino termino="tipoCambio" />
            </span>
          }
        >
          <p className="m-0">Están incluidas en las cifras, convertidas con el tipo de cambio de su fecha.</p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {convertidas.map((f) => {
              const recibida = f.relacion === "recibida";
              return (
                <li key={f.id}>
                  <Link href={`/revision/${f.id}`} className="inline-flex min-h-8 flex-wrap items-center gap-x-1.5">
                    <span>
                      {fecha(f.fecha)} · {(recibida ? f.nombreEmisor : f.nombreReceptor) ?? (recibida ? f.rfcEmisor : f.rfcReceptor)} ·
                    </span>
                    <span className="font-mono tabular-nums">{dinero(String(f.total), f.moneda)}</span>
                    <span>=</span>
                    <span className="font-mono font-semibold tabular-nums">{equivalenteEnPesos(f.total, f.moneda, f.tipoCambio)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Aviso>
      )}
    </>
  );
}
