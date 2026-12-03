"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconoDescargar, IconoSubir } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { Campo, CampoTexto } from "@/components/ui/Campo";
import { descargarLista69b, importarLista69b } from "./acciones";

// F3: importar la lista 69-B del SAT, subiendo el CSV oficial o descargándolo de la dirección oficial.
export function FormLista69b({ urlOficial }: { urlOficial?: string }) {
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
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-4">
        <section aria-labelledby="lista-opcion-1" className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-4">
          <div className="flex flex-col gap-1">
            <h3 id="lista-opcion-1" className="m-0 text-body font-semibold">Opción 1: traerla del SAT</h3>
            <p className="m-0 text-sm text-text-muted">
              La aplicación descarga el archivo de la dirección oficial y lo importa. Es lo más rápido. Puede tardar
              hasta un minuto.
            </p>
          </div>
          <Boton
            variante="secundario"
            onClick={descargar}
            disabled={enviando !== ""}
            cargando={enviando === "descarga"}
            textoCargando="Descargando del SAT…"
            icono={<IconoDescargar size={16} />}
          >
            Descargar del SAT e importar
          </Boton>
          <p className="m-0 text-small text-text-muted">Si el SAT no responde, se usa la opción 2.</p>
        </section>

        <form onSubmit={subir} aria-labelledby="lista-opcion-2" className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-4">
          <div className="flex flex-col gap-1">
            <h3 id="lista-opcion-2" className="m-0 text-body font-semibold">Opción 2: subir el archivo</h3>
            <p className="m-0 text-sm text-text-muted">
              El archivo &quot;Listado_Completo_69-B.csv&quot; se descarga del portal del SAT y se sube aquí.
              {urlOficial && (
                <>
                  {" "}Dirección oficial: <span className="font-mono text-small break-all">{urlOficial}</span>
                </>
              )}
            </p>
          </div>
          <Campo id="archivo-69b" etiqueta="Archivo CSV de la lista">
            <input
              id="archivo-69b"
              name="archivo"
              type="file"
              accept=".csv,text/csv"
              required
              className="w-full text-sm file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-border-strong file:bg-surface file:px-3.5 file:text-sm file:font-semibold file:text-text"
            />
          </Campo>
          <CampoTexto
            id="fecha-69b"
            name="fecha"
            type="date"
            etiqueta="Fecha de la lista"
            opcional
            ayuda="Solo hace falta si el archivo no trae su fecha; en ese caso la aplicación lo avisa."
            claseCampo="w-full sm:w-[220px]"
          />
          <Boton
            type="submit"
            disabled={enviando !== ""}
            cargando={enviando === "archivo"}
            textoCargando="Importando…"
            icono={<IconoSubir size={16} />}
          >
            Importar archivo
          </Boton>
        </form>
      </div>
      <BandaResultado
        ok={resultado?.ok ? resultado.texto : undefined}
        error={resultado && !resultado.ok ? resultado.texto : undefined}
      />
    </div>
  );
}
