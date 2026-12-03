"use client";

import { useState } from "react";
import { confirmarReglaAprendida, decidirSugerencia } from "./acciones";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import type { HistorialDeReglas } from "@/lib/reglas-aprendidas-datos";

export function ReglasAprendidas({ historial, puedeEditar }: { historial: HistorialDeReglas; puedeEditar: boolean }) {
  const [enviando, setEnviando] = useState("");
  const { sugerencias, aprendidas, desactivadas } = historial;
  if (!historial.disponible) return null;

  async function hacer(clave: string, accion: () => Promise<{ error?: string }>, exito: string) {
    setEnviando(clave);
    const r = await accion();
    setEnviando("");
    avisar(r.error ?? exito);
  }

  return (
    <>
      {desactivadas.length > 0 && (
        <Aviso tono="aviso" titulo="Reglas aprendidas que se desactivaron">
          <p className="m-0">Se corrigieron en dos facturas, así que ya no se aplican ni se vuelven a sugerir.</p>
          <ul className="m-0 mt-1 list-disc pl-5">
            {desactivadas.map((d) => (
              <li key={`${d.rfc}${d.categoria}`}><span className="font-mono">{d.rfc}</span>: «{d.categoria}»</li>
            ))}
          </ul>
        </Aviso>
      )}
      <Tarjeta titulo={`Reglas sugeridas por el historial (${sugerencias.length})`} relleno={false}>
        {sugerencias.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-text-soft">
            Aparecen cuando las últimas 5 facturas de un emisor se aprueban en la misma categoría sin corregirla.
          </p>
        ) : (
          <Tabla etiqueta="Reglas sugeridas" minAncho={480}>
            <thead>
              <tr>
                <Th>Emisor</Th>
                <Th>Categoría de las últimas 5 facturas</Th>
                {puedeEditar && <ThAcciones texto="Acciones" />}
              </tr>
            </thead>
            <tbody>
              {sugerencias.map((s) => (
                <Fila key={s.rfc}>
                  <Td>{s.nombre} <span className="font-mono">{s.rfc}</span></Td>
                  <Td>{s.categoria}</Td>
                  {puedeEditar && (
                    <Td alinear="derecha">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Boton tamano="sm" variante="secundario" disabled={enviando !== ""}
                          onClick={() => hacer(s.rfc, () => decidirSugerencia(s.rfc, s.categoriaId, "crear"), "Se creó la regla.")}>
                          Crear regla
                        </Boton>
                        <Boton tamano="sm" variante="sutil" disabled={enviando !== ""}
                          onClick={() => hacer(s.rfc, () => decidirSugerencia(s.rfc, s.categoriaId, "ignorar"), "No se volverá a sugerir.")}>
                          Ignorar
                        </Boton>
                      </div>
                    </Td>
                  )}
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
      {aprendidas.length > 0 && (
        <Tarjeta titulo={`Reglas aprendidas sin confirmar (${aprendidas.length})`} relleno={false}>
          <Tabla etiqueta="Reglas aprendidas sin confirmar" minAncho={480}>
            <thead>
              <tr>
                <Th>RFC del emisor</Th>
                <Th>Categoría</Th>
                <Th>Facturas corregidas</Th>
                {puedeEditar && <ThAcciones texto="Acción" />}
              </tr>
            </thead>
            <tbody>
              {aprendidas.map((r) => (
                <Fila key={r.rfc}>
                  <Td mono>{r.rfc}</Td>
                  <Td>{r.categoria}</Td>
                  <Td>{r.correcciones} de 2</Td>
                  {puedeEditar && (
                    <Td alinear="derecha">
                      <Boton tamano="sm" variante="secundario" disabled={enviando !== ""}
                        onClick={() => hacer(r.rfc, () => confirmarReglaAprendida(r.rfc), "Se confirmó la regla.")}>
                        Confirmar
                      </Boton>
                    </Td>
                  )}
                </Fila>
              ))}
            </tbody>
          </Tabla>
        </Tarjeta>
      )}
    </>
  );
}
