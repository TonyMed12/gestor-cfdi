import { BotonEnlace } from "@/components/ui/Boton";
import { MarcoPublico } from "@/components/ui/MarcoPublico";

export const metadata = { title: "Página no encontrada" };

export default function NoEncontrada() {
  return (
    <MarcoPublico titulo="No encontramos esa página" descripcion="La dirección no existe o ya no está disponible." centrado>
      <div className="flex flex-wrap gap-2">
        <BotonEnlace href="/dashboard">Ir al tablero</BotonEnlace>
        <BotonEnlace href="/login" variante="secundario">
          Iniciar sesión
        </BotonEnlace>
      </div>
    </MarcoPublico>
  );
}
