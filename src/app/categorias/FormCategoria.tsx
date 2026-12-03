"use client";

import { useState } from "react";
import { guardarCategoria } from "./acciones";
import { IconoMas } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, Casilla, ErrorCampo } from "@/components/ui/Campo";
import { avisar } from "@/components/ui/Toast";
import type { Categoria } from "@/lib/datos";

// Sin categoría = formulario de alta; con categoría = edición de esa fila.
export function FormCategoria({ categoria, todas = [] }: { categoria?: Categoria; todas?: Categoria[] }) {
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const nombre = String(new FormData(form).get("nombre") ?? "").trim();
    setError("");
    setEnviando(true);
    const resultado = await guardarCategoria(new FormData(form));
    setEnviando(false);
    if (resultado.error) {
      setError(resultado.error);
      return;
    }
    avisar(categoria ? `Se guardó la categoría "${nombre}".` : `Se agregó la categoría "${nombre}".`);
    if (!categoria) form.reset();
  }

  const id = categoria?.id ?? "nueva";
  // Solo un nivel: pueden ser «de arriba» las que no cuelgan de otra, y una que ya tiene subcategorías no cuelga de nadie.
  const tieneHijas = todas.some((c) => categoria && c.padreId === categoria.id);
  const padres = tieneHijas ? [] : todas.filter((c) => !c.padreId && c.id !== categoria?.id);

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        {categoria && <input type="hidden" name="id" value={categoria.id} />}
        <CampoTexto
          id={`nombre-${id}`}
          name="nombre"
          etiqueta={categoria ? "Nombre de la categoría" : "Nombre"}
          required
          maxLength={60}
          defaultValue={categoria?.nombre ?? ""}
          placeholder="Por ejemplo: Papelería"
          claseCampo="min-w-[240px] flex-1"
        />
        {categoria?.padreId && <input type="hidden" name="teniaPadre" value="si" />}
        {padres.length > 0 && (
          <CampoSeleccion id={`padre-${id}`} name="padre" etiqueta="Subcategoría de" opcional
            defaultValue={categoria?.padreId ?? ""} claseCampo="min-w-[220px]">
            <option value="">Ninguna</option>
            {padres.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </CampoSeleccion>
        )}
        <Casilla
          name="deducible"
          defaultChecked={categoria ? categoria.deducibleDefault : true}
          etiqueta="Deducible por defecto"
        />
        {categoria?.porcentajeDeducible != null && <input type="hidden" name="teniaPorcentaje" value="si" />}
        <CampoTexto
          id={`porcentaje-${id}`}
          name="porcentaje"
          etiqueta="Porcentaje deducible"
          opcional
          inputMode="decimal"
          maxLength={6}
          defaultValue={categoria?.porcentajeDeducible ?? ""}
          placeholder="100"
          claseCampo="w-[180px]"
        />
        <Boton
          type="submit"
          cargando={enviando}
          textoCargando="Guardando…"
          icono={categoria ? undefined : <IconoMas size={16} />}
        >
          {categoria ? "Guardar cambios" : "Agregar categoría"}
        </Boton>
      </div>
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </form>
  );
}
