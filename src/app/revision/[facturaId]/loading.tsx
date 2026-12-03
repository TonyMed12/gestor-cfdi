import { EsqueletoApp } from "@/components/ui/Esqueleto";

// Se muestra mientras la pantalla carga sus datos.
export default function Cargando() {
  return <EsqueletoApp tarjetas={2} filas={0} ancho="completo" />;
}
