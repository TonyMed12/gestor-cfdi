"use client";

import { useRef, useState } from "react";
import { cambiarReglaDeMonto, guardarReglaDeMonto, probarReglaDeMonto, type DatosDeMonto, type ResultadoDePrueba } from "./acciones";
import { AccionesDeRegla, AvisoDePrueba } from "./Comunes";
import { IconoMas } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, ErrorCampo } from "@/components/ui/Campo";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import { enPesos, NOMBRE_DE_CONDICION } from "@/lib/clasificacion/montos";
import type { MontoGuardado } from "@/lib/reglas-propias-datos";

type Opcion = { id: string; nombre: string };

const leer = (form: HTMLFormElement): DatosDeMonto => {
  const d = new FormData(form);
  const texto = (campo: string) => String(d.get(campo) ?? "");
  return { origenId: texto("origen"), condicion: texto("condicion"), monto: texto("monto"), destinoId: texto("destino") };
};

function FormMonto({ opciones }: { opciones: Opcion[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState<"" | "probar" | "guardar">("");
  const [prueba, setPrueba] = useState<ResultadoDePrueba | null>(null);
  const categorias = opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>);

  async function probar() {
    if (!form.current) return;
    setError("");
    setPrueba(null);
    setOcupado("probar");
    const r = await probarReglaDeMonto(leer(form.current));
    setOcupado("");
    if (r.error) return setError(r.error);
    setPrueba(r);
  }

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const elemento = e.currentTarget;
    setError("");
    setOcupado("guardar");
    const r = await guardarReglaDeMonto(leer(elemento));
    setOcupado("");
    if (r.error) return setError(r.error);
    avisar("Se guardó la regla.");
    setPrueba(null);
    elemento.reset();
  }

  return (
    <form ref={form} onSubmit={guardar} onChange={() => setPrueba(null)} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <CampoSeleccion id="monto-origen" name="origen" etiqueta="Cuando se proponga" required defaultValue="" claseCampo="min-w-[240px] flex-1">
          <option value="" disabled>Elegir una categoría</option>
          {categorias}
        </CampoSeleccion>
        <CampoSeleccion id="monto-condicion" name="condicion" etiqueta="Y el importe sea" defaultValue="menor" claseCampo="w-full sm:w-[220px]">
          {Object.entries(NOMBRE_DE_CONDICION).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </CampoSeleccion>
        <CampoTexto id="monto-importe" name="monto" etiqueta="Monto en pesos" required inputMode="decimal" maxLength={15}
          className="font-mono tabular-nums" claseCampo="w-full sm:w-[200px]" />
        <CampoSeleccion id="monto-destino" name="destino" etiqueta="Proponer entonces" required defaultValue="" claseCampo="min-w-[240px] flex-1">
          <option value="" disabled>Elegir una categoría</option>
          {categorias}
        </CampoSeleccion>
      </div>
      {error && <ErrorCampo>{error}</ErrorCampo>}
      <div className="flex flex-wrap gap-3">
        <Boton type="button" variante="secundario" onClick={probar} cargando={ocupado === "probar"} textoCargando="Probando…" disabled={ocupado !== ""}>
          Probar
        </Boton>
        <Boton type="submit" cargando={ocupado === "guardar"} textoCargando="Guardando…" disabled={ocupado !== ""} icono={<IconoMas size={16} />}>
          Guardar regla
        </Boton>
      </div>
      {prueba && <AvisoDePrueba prueba={prueba} />}
    </form>
  );
}

export function ReglasPorMonto({ reglas, opciones, puedeEditar }: { reglas: MontoGuardado[]; opciones: Opcion[]; puedeEditar: boolean }) {
  return (
    <>
      {puedeEditar && (
        <Tarjeta titulo="Nueva regla por monto"
          descripcion="Sirve para distinguir gasto de inversión. El importe es el de cada concepto, en pesos. No cambia una clave asignada a mano ni una regla por emisor. El umbral debe validarlo el contador.">
          <FormMonto opciones={opciones} />
        </Tarjeta>
      )}
      <Tarjeta titulo={`Reglas por monto (${reglas.length})`} relleno={false}>
        {reglas.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-text-soft">Aún no hay reglas por monto; el importe no cambia la categoría propuesta.</p>
        ) : (
          <Tabla etiqueta="Reglas por monto" minAncho={640}>
            <thead>
              <tr>
                <Th>Cuando se proponga</Th>
                <Th>Importe</Th>
                <Th>Proponer</Th>
                <Th>Estado</Th>
                {puedeEditar && <ThAcciones texto="Acciones" />}
              </tr>
            </thead>
            <tbody>
              {reglas.map((r) => (
                <Fila key={r.id}>
                  <Td>{r.categoria}</Td>
                  <Td>{NOMBRE_DE_CONDICION[r.condicion]} {enPesos(r.monto)}</Td>
                  <Td>{r.destino}</Td>
                  <Td>{r.activa ? "Activa" : "Desactivada"}</Td>
                  {puedeEditar && (
                    <Td alinear="derecha">
                      <AccionesDeRegla activa={r.activa} alCambiar={(cambio) => cambiarReglaDeMonto(r.id, cambio)} />
                    </Td>
                  )}
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </>
  );
}
