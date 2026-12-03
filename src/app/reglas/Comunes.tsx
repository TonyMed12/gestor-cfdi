"use client";

import { useState } from "react";
import type { ResultadoDePrueba } from "./acciones";
import { IconoBasura } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";

// Lo que devuelve «Probar» en cualquier tipo de regla.
export function AvisoDePrueba({ prueba }: { prueba: ResultadoDePrueba }) {
  return (
    <Aviso tono="info" resultado titulo={`Cambiarían ${prueba.pendientes} conceptos pendientes de ${prueba.revisadas} revisados`}>
      <p className="m-0">
        Se revisan las facturas más recientes. Conceptos ya aprobados que se propondrían distinto: {prueba.aprobados}; conservan su categoría.
      </p>
      {Boolean(prueba.muestra?.length) && (
        <ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5">
          {prueba.muestra?.map((m, i) => (
            <li key={i}>
              {m.descripcion} <span className="font-mono">({m.clave})</span>, {m.emisor}: de «{m.antes}» a «{m.despues}»
            </li>
          ))}
        </ul>
      )}
    </Aviso>
  );
}

export type Cambio = "activar" | "desactivar" | "borrar";

export function AccionesDeRegla({ activa, alCambiar }: { activa: boolean; alCambiar: (cambio: Cambio) => Promise<{ error?: string }> }) {
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function cambiar(cambio: Cambio) {
    setError("");
    setEnviando(true);
    const r = await alCambiar(cambio);
    setEnviando(false);
    if (r.error) return cambio === "borrar" ? setError(r.error) : avisar(r.error);
    setConfirmando(false);
    avisar(cambio === "borrar" ? "Se borró la regla." : cambio === "activar" ? "Se activó la regla." : "Se desactivó la regla.");
  }

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Boton variante="sutil" tamano="sm" disabled={enviando} onClick={() => cambiar(activa ? "desactivar" : "activar")}>
        {activa ? "Desactivar" : "Activar"}
      </Boton>
      <Boton variante="peligro-sutil" tamano="sm" icono={<IconoBasura size={16} />}
        onClick={() => { setError(""); setConfirmando(true); }}>
        Borrar
      </Boton>
      <DialogoConfirmacion abierto={confirmando} titulo="¿Borrar la regla?" textoConfirmar="Sí, borrar la regla" peligro
        cargando={enviando} error={error} alConfirmar={() => cambiar("borrar")} alCancelar={() => setConfirmando(false)}>
        <p className="m-0">Los conceptos pendientes volverán a clasificarse sin ella.</p>
      </DialogoConfirmacion>
    </div>
  );
}
