import { EsqueletoApp } from "@/components/ui/Esqueleto";

// Se muestra mientras la pantalla carga sus datos.
export default function Cargando() {
  return <EsqueletoApp cifras={4} filas={6} />;
}
