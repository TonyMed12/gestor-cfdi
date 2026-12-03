import { Insignia } from "@/components/ui/Insignia";
import { textoConfianza } from "@/lib/confianza";
import type { ConfianzaArchivo } from "@/lib/confianza-datos";

// T5: porcentaje de confianza (el menor de los campos clave) y si la lectura se confirmó sola.
export function EtiquetaConfianza({ info, porConfirmar = false }: { info?: ConfianzaArchivo; porConfirmar?: boolean }) {
  const texto = info ? textoConfianza(info.minima, info.automatica && !porConfirmar) : null;
  if (!texto && !porConfirmar) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {porConfirmar && <Insignia tono="aviso">Por confirmar</Insignia>}
      {texto && (info?.automatica && !porConfirmar
        ? <Insignia tono="exito">{texto}</Insignia>
        : <span className="text-small text-text-muted">{texto}</span>)}
    </span>
  );
}
