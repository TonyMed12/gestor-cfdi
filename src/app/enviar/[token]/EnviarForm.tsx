"use client";

import { useState } from "react";
import { SubidorXml } from "@/components/SubidorXml";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda } from "@/components/ui/Ayuda";
import { subirXmlPorEnlace } from "@/app/clientes/[clienteId]/acciones";
import { PASO_CONTRASENA } from "./pasos";

export function EnviarForm({ token }: { token: string }) {
  const [recibidos, setRecibidos] = useState(0); // archivos que sí llegaron en el último envío

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
        <span>Por este enlace se envían los archivos XML de tus facturas.</span>
        <Ayuda titulo="El archivo XML de una factura" etiqueta="¿Cuál es el XML?">
          Cada factura llega en dos archivos: un PDF, que es el que se imprime, y un XML, que es el que vale ante el
          SAT. Quien te factura te manda los dos, casi siempre por correo. Aquí va el XML: su nombre termina en &quot;.xml&quot;.
        </Ayuda>
      </div>
      <SubidorXml
        enviar={async (datos) => {
          setRecibidos(0);
          const respuesta = await subirXmlPorEnlace(token, datos);
          if (!respuesta.error) setRecibidos(respuesta.resultados.filter((r) => r.bien).length);
          return respuesta;
        }}
        pista="Hasta 20 archivos XML por envío, de máximo 20 MB cada uno."
        pasosPrevios={[PASO_CONTRASENA]}
      />
      {recibidos > 0 && (
        <Aviso tono="info" titulo="Tu contador ya tiene lo que enviaste">
          No necesitas hacer nada más. Puedes enviar más archivos o cerrar esta página.
        </Aviso>
      )}
    </>
  );
}
