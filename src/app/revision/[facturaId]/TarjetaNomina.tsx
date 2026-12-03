import { Tarjeta } from "@/components/ui/Tarjeta";
import { dinero } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase-servidor";

// T24 (RF-10): lo que trae el complemento de nómina. Solo lectura.
export async function TarjetaNomina({ facturaId }: { facturaId: string }) {
  const supabase = await supabaseServidor();
  const { data: n } = await supabase.from("nomina").select("*").eq("factura_id", facturaId).maybeSingle();
  if (!n) return null;
  const pesos = (v: number | string | null) => (v === null ? "—" : dinero(String(v), "MXN"));
  const datos: [string, string][] = [
    ["Persona que recibe", [n.nombre_receptor, n.rfc_receptor].filter(Boolean).join(" · ") || "—"],
    ["Número de empleado y puesto", [n.num_empleado, n.puesto].filter(Boolean).join(" · ") || "—"],
    ["Fecha de pago", n.fecha_pago],
    ["Periodo pagado", `del ${n.fecha_inicial} al ${n.fecha_final}`],
    ["Días pagados", String(Number(n.dias_pagados))],
    ["Total de percepciones", pesos(n.total_percepciones)],
    ["Total de deducciones", pesos(n.total_deducciones)],
  ];
  return (
    <Tarjeta titulo="Datos de la nómina">
      <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
        {datos.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="flex flex-col">
            <dt className="text-small text-text-muted">{etiqueta}</dt>
            <dd className="m-0">{valor}</dd>
          </div>
        ))}
      </dl>
    </Tarjeta>
  );
}
