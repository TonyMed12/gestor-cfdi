"use client";

import { useState } from "react";
import { eliminarReglaEmisor, guardarReglaEmisor } from "./acciones";
import { IconoBasura, IconoMas } from "@/components/Iconos";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, ErrorCampo } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";

type Opcion = { id: string; nombre: string };

export function FormRegla({ opciones }: { opciones: Opcion[] }) {
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = new FormData(form);
    setError("");
    setEnviando(true);
    const resultado = await guardarReglaEmisor(String(datos.get("rfc")), String(datos.get("categoria")));
    setEnviando(false);
    if (resultado.error) return setError(resultado.error);
    avisar(`Se guardó la regla del RFC ${String(datos.get("rfc")).toUpperCase()}.`);
    form.reset();
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <CampoTexto
          id="regla-rfc"
          name="rfc"
          etiqueta="RFC del emisor"
          extra={<AyudaTermino termino="rfc" />}
          ayuda="12 o 13 caracteres, sin espacios."
          required
          maxLength={13}
          placeholder="AAA010101AAA"
          autoComplete="off"
          spellCheck={false}
          className="font-mono uppercase"
          claseCampo="w-full sm:w-[220px]"
        />
        <CampoSeleccion
          id="regla-categoria"
          name="categoria"
          etiqueta="Categoría"
          ayuda="A dónde van los conceptos de sus facturas."
          required
          defaultValue=""
          claseCampo="min-w-[240px] flex-1"
        >
          <option value="" disabled>
            Elegir una categoría
          </option>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </CampoSeleccion>
        {/* El margen superior alinea el botón con los controles (la etiqueta mide 26 px con su separación). */}
        <Boton type="submit" cargando={enviando} textoCargando="Guardando…" icono={<IconoMas size={16} />} className="mt-[26px]">
          Agregar regla
        </Boton>
      </div>
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </form>
  );
}

export function BotonBorrarRegla({ rfc }: { rfc: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function borrar() {
    setError("");
    setEnviando(true);
    const resultado = await eliminarReglaEmisor(rfc);
    setEnviando(false);
    if (resultado.error) return setError(resultado.error);
    setConfirmando(false);
    avisar(`Se borró la regla del RFC ${rfc}.`);
  }

  return (
    <>
      <Boton
        variante="peligro-sutil"
        tamano="sm"
        onClick={() => {
          setError("");
          setConfirmando(true);
        }}
        aria-label={`Borrar la regla del RFC ${rfc}`}
        icono={<IconoBasura size={16} />}
      >
        Borrar
      </Boton>
      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`¿Borrar la regla del RFC ${rfc}?`}
        textoConfirmar="Sí, borrar la regla"
        peligro
        cargando={enviando}
        error={error}
        alConfirmar={borrar}
        alCancelar={() => setConfirmando(false)}
      >
        <p className="m-0">Las facturas de este emisor volverán a clasificarse por la clave de cada concepto.</p>
      </DialogoConfirmacion>
    </>
  );
}
