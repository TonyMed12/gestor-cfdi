import { PestanasEnlace } from "@/components/ui/Pestanas";

export type SeccionCliente = "archivos" | "recibir" | "periodos" | "faltantes" | "ajustes";

// Secciones de un cliente. Las muestran su ficha (Archivos, Recibir facturas, Ajustes y datos) y sus páginas
// de periodos y de faltantes, para pasar de una a otra sin volver atrás.
// "Ajustes y datos" solo se ofrece a quien puede usarla (administrador y contador); el permiso real lo revisa cada acción.
export function PestanasCliente({
  clienteId,
  activa,
  conAjustes,
  faltantes,
}: {
  clienteId: string;
  activa: SeccionCliente;
  conAjustes: boolean;
  faltantes?: number; // si se conoce, cuántos documentos faltan
}) {
  const base = `/clientes/${clienteId}`;
  const pestanas = [
    { href: base, etiqueta: "Archivos", activa: activa === "archivos" },
    { href: `${base}?vista=recibir`, etiqueta: "Recibir facturas", activa: activa === "recibir" },
    { href: `${base}/periodos`, etiqueta: "Periodos", activa: activa === "periodos" },
    { href: `${base}/faltantes`, etiqueta: "Faltantes", activa: activa === "faltantes", cuenta: faltantes },
    ...(conAjustes ? [{ href: `${base}?vista=ajustes`, etiqueta: "Ajustes y datos", activa: activa === "ajustes" }] : []),
  ];
  return <PestanasEnlace etiqueta="Secciones del cliente" pestanas={pestanas} />;
}
