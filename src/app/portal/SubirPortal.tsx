"use client";

import { useRouter } from "next/navigation";
import { SubidorXml } from "@/components/SubidorXml";
import { subirPorPortal } from "@/app/clientes/[clienteId]/acciones";

// Subida del portal del cliente (G8). Al terminar se vuelve a leer la lista para que vea el estado de lo que envió.
export function SubirPortal() {
  const router = useRouter();
  return (
    <SubidorXml
      enviar={async (datos) => {
        const respuesta = await subirPorPortal(datos);
        router.refresh();
        return respuesta;
      }}
      etiqueta="Seleccionar archivos"
      pista="Hasta 20 archivos por envío: XML, PDF, JPG o PNG de hasta 20 MB cada uno."
      aceptar=".xml,.pdf,.jpg,.jpeg,.png,application/xml,text/xml,application/pdf,image/jpeg,image/png"
    />
  );
}
