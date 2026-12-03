import type { Anomalia } from "@/lib/anomalias";
import { Insignia } from "@/components/ui/Insignia";

// Lo que pide atención en una factura de la bandeja, en su fila: cada alerta con su nombre (insignia) y su motivo.
//   - I3: anomalías (monto atípico, repetida con otro folio, efectivo sobre el límite).
//   - F3: emisor en la lista 69-B del SAT.
//   - C9: PPD sin complemento de pago.
//   - L7: factura en otra moneda sin tipo de cambio.
// Son avisos: no bloquean ni aprueban. La explicación de cada término está en la ayuda de la tarjeta
// (dentro de una tabla el panel de ayuda se recorta).
export function AlertasFila({
  alertas,
  aviso69b,
  ppdSinComplemento = false,
  faltaTipoCambio = false,
}: {
  alertas?: Anomalia[];
  aviso69b?: { titulo: string; aclarado: boolean } | null;
  ppdSinComplemento?: boolean;
  faltaTipoCambio?: boolean;
}) {
  const lista: { clave: string; titulo: string; motivo: string; tono: "aviso" | "info" }[] = [];
  if (faltaTipoCambio) {
    lista.push({
      clave: "tipo-cambio",
      titulo: "Falta el tipo de cambio",
      motivo: "Está en otra moneda: sin tipo de cambio queda excluida del resumen. Debe capturarse al revisarla.",
      tono: "aviso",
    });
  }
  if (ppdSinComplemento) {
    lista.push({
      clave: "ppd",
      titulo: "PPD sin complemento de pago",
      motivo: "Se paga después o en parcialidades y aún no llega su complemento de pago.",
      tono: "aviso",
    });
  }
  if (aviso69b) {
    lista.push({
      clave: "69b",
      titulo: aviso69b.aclarado ? "Emisor en la lista 69-B (aclarado)" : "Emisor en la lista 69-B",
      motivo: aviso69b.aclarado
        ? "El emisor aclaró su situación ante el SAT; se muestra solo como referencia."
        : "Conviene revisar el soporte de la operación antes de aprobarla.",
      tono: aviso69b.aclarado ? "info" : "aviso",
    });
  }
  for (const a of alertas ?? []) {
    lista.push({ clave: a.tipo, titulo: a.titulo, motivo: a.motivo, tono: "aviso" });
  }
  if (lista.length === 0) return null;

  return (
    <ul aria-label="Alertas de esta factura" className="m-0 mt-2 flex max-w-[440px] list-none flex-col gap-1.5 p-0">
      {lista.map((a) => (
        <li key={a.clave} className="flex flex-col items-start gap-0.5">
          <Insignia tono={a.tono} className="whitespace-normal">
            {a.titulo}
          </Insignia>
          <span className="text-small text-text-muted">{a.motivo}</span>
        </li>
      ))}
    </ul>
  );
}
