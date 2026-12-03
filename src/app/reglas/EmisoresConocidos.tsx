"use client";

import { useState } from "react";
import { eliminarEmisorConocido, guardarEmisorConocido } from "./acciones";
import { IconoBasura, IconoMas } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, Casilla, ErrorCampo } from "@/components/ui/Campo";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import type { EmisorConocido } from "@/lib/emisores-conocidos-datos";

type Opcion = { id: string; nombre: string };

function FormEmisor({ opciones }: { opciones: Opcion[] }) {
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    setError("");
    setEnviando(true);
    const r = await guardarEmisorConocido(String(d.get("rfc")), String(d.get("nombre")), String(d.get("categoria")), d.get("verificado") === "on");
    setEnviando(false);
    if (r.error) return setError(r.error);
    avisar("Se guardó el emisor.");
    form.reset();
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <CampoTexto id="conocido-rfc" name="rfc" etiqueta="RFC" required maxLength={13} autoComplete="off" spellCheck={false}
          className="font-mono uppercase" claseCampo="w-full sm:w-[220px]" />
        <CampoTexto id="conocido-nombre" name="nombre" etiqueta="Nombre del emisor" required maxLength={150} claseCampo="min-w-[240px] flex-1" />
        <CampoSeleccion id="conocido-categoria" name="categoria" etiqueta="Categoría" required defaultValue="" claseCampo="min-w-[240px] flex-1">
          <option value="" disabled>Elegir una categoría</option>
          {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </CampoSeleccion>
      </div>
      <Casilla name="verificado" etiqueta="El RFC se verificó contra un CFDI o una constancia del emisor" />
      {error && <ErrorCampo>{error}</ErrorCampo>}
      <Boton type="submit" cargando={enviando} textoCargando="Guardando…" icono={<IconoMas size={16} />} className="self-start">
        Agregar emisor
      </Boton>
    </form>
  );
}

export function EmisoresConocidos({ emisores, opciones, puedeEditar }: { emisores: EmisorConocido[]; opciones: Opcion[]; puedeEditar: boolean }) {
  const [enviando, setEnviando] = useState("");

  async function borrar(rfc: string) {
    setEnviando(rfc);
    const r = await eliminarEmisorConocido(rfc);
    setEnviando("");
    avisar(r.error ?? `Se borró el emisor ${rfc}.`);
  }

  return (
    <Tarjeta titulo={`Emisores conocidos (${emisores.length})`}
      descripcion="Proveedores habituales de varios clientes (luz, teléfono, bancos, gasolineras). Una regla por emisor propia gana sobre este catálogo.">
      {puedeEditar && <FormEmisor opciones={opciones} />}
      {emisores.length === 0 ? (
        <p className="m-0 text-sm text-text-soft">Aún no hay emisores en el catálogo.</p>
      ) : (
        <Tabla etiqueta="Emisores conocidos" minAncho={560}>
          <thead>
            <tr>
              <Th>Emisor</Th>
              <Th>Categoría</Th>
              <Th>Verificado</Th>
              {puedeEditar && <ThAcciones texto="Acción" />}
            </tr>
          </thead>
          <tbody>
            {emisores.map((e) => (
              <Fila key={e.rfc}>
                <Td>{e.nombre} <span className="font-mono">{e.rfc}</span></Td>
                <Td>{e.categoria}</Td>
                <Td>{new Date(e.verificadoEn).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" })}</Td>
                {puedeEditar && (
                  <Td alinear="derecha">
                    <Boton variante="peligro-sutil" tamano="sm" icono={<IconoBasura size={16} />} disabled={enviando !== ""} onClick={() => borrar(e.rfc)}>
                      Borrar
                    </Boton>
                  </Td>
                )}
              </Fila>
            ))}
          </tbody>
        </Tabla>
      )}
    </Tarjeta>
  );
}
