"use client";

import { useRef, useState } from "react";
import { guardarReglaDeUso, probarReglaDeUso, restaurarReglaDeUso, type ResultadoDePrueba } from "./acciones";
import { AvisoDePrueba } from "./Comunes";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, ErrorCampo } from "@/components/ui/Campo";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import { CATEGORIA_POR_USO, USOS_EDITABLES } from "@/lib/clasificacion/uso-cfdi";
import type { UsoGuardado } from "@/lib/reglas-propias-datos";

type Opcion = { id: string; nombre: string };

const leer = (form: HTMLFormElement) => {
  const d = new FormData(form);
  return [String(d.get("uso") ?? ""), String(d.get("categoria") ?? "")] as const;
};

function FormUso({ opciones }: { opciones: Opcion[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState<"" | "probar" | "guardar">("");
  const [prueba, setPrueba] = useState<ResultadoDePrueba | null>(null);

  async function probar() {
    if (!form.current) return;
    setError("");
    setPrueba(null);
    setOcupado("probar");
    const r = await probarReglaDeUso(...leer(form.current));
    setOcupado("");
    if (r.error) return setError(r.error);
    setPrueba(r);
  }

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const elemento = e.currentTarget;
    setError("");
    setOcupado("guardar");
    const r = await guardarReglaDeUso(...leer(elemento));
    setOcupado("");
    if (r.error) return setError(r.error);
    avisar("Se guardó la regla.");
    setPrueba(null);
    elemento.reset();
  }

  return (
    <form ref={form} onSubmit={guardar} onChange={() => setPrueba(null)} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <CampoSeleccion id="uso-clave" name="uso" etiqueta="Uso del CFDI" required defaultValue="" claseCampo="min-w-[280px]">
          <option value="" disabled>Elegir un uso</option>
          {Object.entries(USOS_EDITABLES).map(([uso, nombre]) => <option key={uso} value={uso}>{uso} · {nombre}</option>)}
        </CampoSeleccion>
        <CampoSeleccion id="uso-categoria" name="categoria" etiqueta="Categoría que sugiere" required defaultValue="" claseCampo="min-w-[240px] flex-1">
          <option value="" disabled>Elegir una categoría</option>
          <option value="ninguna">Ninguna: no sugerir por este uso</option>
          {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </CampoSeleccion>
      </div>
      {error && <ErrorCampo>{error}</ErrorCampo>}
      <div className="flex flex-wrap gap-3">
        <Boton type="button" variante="secundario" onClick={probar} cargando={ocupado === "probar"} textoCargando="Probando…" disabled={ocupado !== ""}>
          Probar
        </Boton>
        <Boton type="submit" cargando={ocupado === "guardar"} textoCargando="Guardando…" disabled={ocupado !== ""}>
          Guardar regla
        </Boton>
      </div>
      {prueba && <AvisoDePrueba prueba={prueba} />}
    </form>
  );
}

export function ReglasPorUso({ reglas, opciones, puedeEditar }: { reglas: UsoGuardado[]; opciones: Opcion[]; puedeEditar: boolean }) {
  const [enviando, setEnviando] = useState("");
  const delDespacho = new Map(reglas.map((r) => [r.uso, r]));

  async function restaurar(uso: string) {
    setEnviando(uso);
    const r = await restaurarReglaDeUso(uso);
    setEnviando("");
    avisar(r.error ?? `El uso ${uso} volvió a la regla del sistema.`);
  }

  return (
    <>
      {puedeEditar && (
        <Tarjeta titulo="Cambiar un uso del CFDI"
          descripcion="El uso lo declara quien recibe la factura. Solo aplica a gastos y cede ante una clave asignada a mano, una regla por emisor o por clave.">
          <FormUso opciones={opciones} />
        </Tarjeta>
      )}
      <Tarjeta titulo="Categoría que sugiere cada uso" relleno={false}>
        <Tabla etiqueta="Reglas por uso del CFDI" minAncho={560}>
          <thead>
            <tr>
              <Th>Uso</Th>
              <Th>Categoría</Th>
              <Th>Origen</Th>
              {puedeEditar && <ThAcciones texto="Acción" />}
            </tr>
          </thead>
          <tbody>
            {Object.entries(USOS_EDITABLES).map(([uso, nombre]) => {
              const propia = delDespacho.get(uso);
              const categoria = propia ? propia.categoria : CATEGORIA_POR_USO[uso];
              return (
                <Fila key={uso}>
                  <Td><span className="font-mono">{uso}</span> · {nombre}</Td>
                  <Td>{categoria ?? "Sin sugerencia"}</Td>
                  <Td>{propia ? "Del despacho" : "Del sistema"}</Td>
                  {puedeEditar && (
                    <Td alinear="derecha">
                      {propia && (
                        <Boton variante="sutil" tamano="sm" disabled={enviando !== ""} onClick={() => restaurar(uso)}>
                          Restaurar
                        </Boton>
                      )}
                    </Td>
                  )}
                </Fila>
              );
            })}
          </tbody>
        </Tabla>
      </Tarjeta>
    </>
  );
}
