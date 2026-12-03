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
        <span>Por este enlace se envían las facturas: de preferencia el XML; también se aceptan PDF e imágenes (JPG, PNG).</span>
        <Ayuda titulo="El archivo XML de una factura" etiqueta="¿Cuál es el XML?">
          Cada factura llega en dos archivos: un PDF, que es el que se imprime, y un XML, que es el que vale ante el SAT. El emisor envía ambos, casi siempre por correo. Si se tiene el XML, es mejor enviarlo (su nombre termina en &quot;.xml&quot;); si solo hay PDF o foto, también se puede enviar y el contador confirma los datos leídos.
        </Ayuda>
      </div>
      <SubidorXml
        enviar={async (datos) => {
          setRecibidos(0);
          const respuesta = await subirXmlPorEnlace(token, datos);
          if (!respuesta.error) setRecibidos(respuesta.resultados.filter((r) => r.bien).length);
          return respuesta;
        }}
        etiqueta="Elegir archivos"
        aceptar=".xml,.pdf,.jpg,.jpeg,.png,application/xml,text/xml,application/pdf,image/jpeg,image/png"
        pista="Hasta 20 archivos por envío (XML, PDF, JPG o PNG), de máximo 20 MB cada uno."
        pasosPrevios={[PASO_CONTRASENA]}
      />
      {recibidos > 0 && (
        <Aviso tono="info" titulo="El contador ya tiene lo enviado">
          No se requiere nada más. Pueden enviarse más archivos o cerrarse esta página.
        </Aviso>
      )}
    </>
  );
}
