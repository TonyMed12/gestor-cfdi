"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { descargarLista69b, importarLista69b } from "./acciones";

const campo = "h-[46px] rounded-lg border border-[#8A96A3] bg-surface px-3.5 text-[15px]";
const botonSecundario = "h-[46px] rounded-lg border border-[#C9D1DA] bg-surface px-4 text-sm font-semibold disabled:opacity-60";

// F3: importar la lista 69-B del SAT, subiendo el CSV oficial o descargándolo de la dirección oficial.
export function FormLista69b() {
  const router = useRouter();
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState<"" | "archivo" | "descarga">("");

  async function terminar(r: { ok: boolean; texto: string }) {
    setResultado(r);
    setEnviando("");
    if (r.ok) router.refresh();
  }

  async function subir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setResultado(null);
    setEnviando("archivo");
    const r = await importarLista69b(new FormData(form));
    if (r.ok) form.reset();
    await terminar(r);
  }

  async function descargar() {
    setResultado(null);
    setEnviando("descarga");
    await terminar(await descargarLista69b());
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={subir} className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-[260px] flex-1 flex-col gap-2">
          <label htmlFor="archivo-69b" className="text-sm font-semibold">Archivo CSV de la lista (Listado_Completo_69-B.csv)</label>
          <input id="archivo-69b" name="archivo" type="file" accept=".csv,text/csv" required className="text-sm" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="fecha-69b" className="text-sm font-semibold">Fecha de la lista (solo si el archivo no la trae)</label>
          <input id="fecha-69b" name="fecha" type="date" className={campo} />
        </div>
        <button
          type="submit"
          disabled={enviando !== ""}
          className="h-[46px] rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
        >
          {enviando === "archivo" ? "Importando…" : "Importar archivo"}
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={descargar} disabled={enviando !== ""} className={botonSecundario}>
          {enviando === "descarga" ? "Descargando del SAT…" : "Descargar del SAT e importar"}
        </button>
        <span className="text-[13px] text-text-muted">
          Toma el archivo de la dirección oficial del SAT. Si el SAT no responde, descárgalo a mano y súbelo aquí.
        </span>
      </div>
      {resultado && (
        <p role={resultado.ok ? "status" : "alert"} className={`m-0 text-sm ${resultado.ok ? "text-accent-soft-text" : "text-[#B42318]"}`}>
          {resultado.texto}
        </p>
      )}
    </div>
  );
}
