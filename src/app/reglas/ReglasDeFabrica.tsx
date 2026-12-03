"use client";

import { useState } from "react";
import { cambiarReglaDeFabrica } from "./acciones";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import type { ReglaDeFabrica } from "@/lib/reglas-de-fabrica-datos";

const MAXIMO = 30;
const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Se busca por el inicio de la clave o por el nombre de la categoría. Sin búsqueda se listan solo las apagadas.
function filtrar(reglas: ReglaDeFabrica[], buscar: string) {
  if (!buscar) return reglas.filter((r) => r.apagada);
  return /^\d+$/.test(buscar)
    ? reglas.filter((r) => r.patron.startsWith(buscar))
    : reglas.filter((r) => plano(r.categoria ?? "").includes(plano(buscar)));
}

export function ReglasDeFabrica({ reglas, buscar, puedeEditar }: { reglas: ReglaDeFabrica[]; buscar: string; puedeEditar: boolean }) {
  const [enviando, setEnviando] = useState(0);
  const halladas = filtrar(reglas, buscar);

  async function cambiar(r: ReglaDeFabrica) {
    setEnviando(r.id);
    const resultado = await cambiarReglaDeFabrica(r.id, !r.apagada);
    setEnviando(0);
    avisar(resultado.error ?? (r.apagada ? `Se encendió la regla ${r.patron}.` : `Se apagó la regla ${r.patron}.`));
  }

  return (
    <Tarjeta titulo={`Reglas que trae el sistema (${reglas.length})`}
      descripcion="Por clave exacta y por inicio de clave. No se editan; cada despacho puede apagar las que no le sirvan.">
      <form className="flex flex-wrap items-start gap-3">
        <CampoTexto id="fabrica" name="fabrica" etiqueta="Buscar por clave o categoría" defaultValue={buscar} maxLength={60}
          ayuda="Sin búsqueda se muestran las apagadas." claseCampo="min-w-[240px] flex-1" />
        <Boton type="submit" variante="secundario" className="mt-[26px]">Buscar</Boton>
      </form>
      {halladas.length === 0 ? (
        <p className="m-0 text-sm text-text-soft">{buscar ? "Ninguna regla coincide." : "No hay reglas apagadas."}</p>
      ) : (
        <>
          <Tabla etiqueta="Reglas que trae el sistema" minAncho={480}>
            <thead>
              <tr>
                <Th>Clave o inicio</Th>
                <Th>Categoría</Th>
                <Th>Estado</Th>
                {puedeEditar && <ThAcciones texto="Acción" />}
              </tr>
            </thead>
            <tbody>
              {halladas.slice(0, MAXIMO).map((r) => (
                <Fila key={r.id}>
                  <Td mono>{r.patron}{r.tipo === "prefijo" ? "…" : ""}</Td>
                  <Td>{r.categoria ?? "Sin sugerencia"}</Td>
                  <Td>{r.apagada ? "Apagada" : "Encendida"}</Td>
                  {puedeEditar && (
                    <Td alinear="derecha">
                      <Boton variante="sutil" tamano="sm" disabled={enviando !== 0} onClick={() => cambiar(r)}>
                        {r.apagada ? "Encender" : "Apagar"}
                      </Boton>
                    </Td>
                  )}
                </Fila>
              ))}
            </tbody>
          </Tabla>
          {halladas.length > MAXIMO && (
            <p className="m-0 text-sm text-text-soft">Se muestran {MAXIMO} de {halladas.length}; conviene afinar la búsqueda.</p>
          )}
        </>
      )}
    </Tarjeta>
  );
}
