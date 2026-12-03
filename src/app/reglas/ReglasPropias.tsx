"use client";

import { useRef, useState } from "react";
import { cambiarReglaPropia, guardarReglaPropia, probarReglaPropia, type DatosDeRegla, type ResultadoDePrueba } from "./acciones";
import { AccionesDeRegla, AvisoDePrueba } from "./Comunes";
import { IconoMas } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, ErrorCampo } from "@/components/ui/Campo";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import { NOMBRE_DE_TIPO, type TipoDeRegla } from "@/lib/clasificacion/propias";
import type { ReglaGuardada } from "@/lib/reglas-propias-datos";

type Opcion = { id: string; nombre: string };

const leer = (form: HTMLFormElement): DatosDeRegla => {
  const d = new FormData(form);
  const texto = (campo: string) => String(d.get(campo) ?? "");
  return { tipo: texto("tipo"), prefijo: texto("prefijo"), palabras: texto("palabras"), excluye: texto("excluye"), categoriaId: texto("categoria") };
};

function FormReglaPropia({ opciones }: { opciones: Opcion[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [tipo, setTipo] = useState<TipoDeRegla>("palabra");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState<"" | "probar" | "guardar">("");
  const [prueba, setPrueba] = useState<ResultadoDePrueba | null>(null);

  async function probar() {
    if (!form.current) return;
    setError("");
    setPrueba(null);
    setOcupado("probar");
    const r = await probarReglaPropia(leer(form.current));
    setOcupado("");
    if (r.error) return setError(r.error);
    setPrueba(r);
  }

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const elemento = e.currentTarget;
    setError("");
    setOcupado("guardar");
    const r = await guardarReglaPropia(leer(elemento));
    setOcupado("");
    if (r.error) return setError(r.error);
    avisar("Se guardó la regla.");
    setPrueba(null);
    elemento.reset();
    setTipo("palabra");
  }

  return (
    <form ref={form} onSubmit={guardar} onChange={() => setPrueba(null)} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <CampoSeleccion id="propia-tipo" name="tipo" etiqueta="Tipo" value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoDeRegla)} claseCampo="min-w-[240px]">
          {Object.entries(NOMBRE_DE_TIPO).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </CampoSeleccion>
        {tipo !== "palabra" && (
          <CampoTexto id="propia-prefijo" name="prefijo" etiqueta="Inicio de la clave del SAT"
            ayuda={tipo === "prefijo" ? "2, 4 o 6 dígitos. Gana el prefijo más largo." : "De 2 a 8 dígitos."}
            inputMode="numeric" maxLength={8} required className="font-mono" claseCampo="w-full sm:w-[240px]" />
        )}
        <CampoSeleccion id="propia-categoria" name="categoria" etiqueta="Categoría" required defaultValue="" claseCampo="min-w-[240px] flex-1">
          <option value="" disabled>Elegir una categoría</option>
          {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </CampoSeleccion>
      </div>
      {tipo !== "prefijo" && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
          <CampoTexto id="propia-palabras" name="palabras" etiqueta="Palabras" ayuda="Separadas por comas; basta una. Pueden ser frases."
            required maxLength={300} claseCampo="min-w-[240px] flex-1" />
          <CampoTexto id="propia-excluye" name="excluye" etiqueta="Excepto si aparece" opcional ayuda="Separadas por comas."
            maxLength={300} claseCampo="min-w-[240px] flex-1" />
        </div>
      )}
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

const condicion = (r: ReglaGuardada) =>
  [
    r.prefijo && `Clave ${r.prefijo}…`,
    r.palabras.length > 0 && `Palabras: ${r.palabras.join(", ")}`,
    r.excluye.length > 0 && `Excepto: ${r.excluye.join(", ")}`,
  ].filter(Boolean).join(" · ");

export function ReglasPropias({ reglas, opciones, puedeEditar }: { reglas: ReglaGuardada[]; opciones: Opcion[]; puedeEditar: boolean }) {
  return (
    <>
      {puedeEditar && (
        <Tarjeta titulo="Nueva regla por palabras o por clave">
          <FormReglaPropia opciones={opciones} />
        </Tarjeta>
      )}
      <Tarjeta titulo={`Reglas por palabras o por clave (${reglas.length})`} relleno={false}>
        {reglas.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-text-soft">Aún no hay reglas propias; solo aplican las que trae el sistema.</p>
        ) : (
          <Tabla etiqueta="Reglas por palabras o por clave" minAncho={560}>
            <thead>
              <tr>
                <Th>Tipo</Th>
                <Th>Cuándo aplica</Th>
                <Th>Categoría</Th>
                <Th>Estado</Th>
                {puedeEditar && <ThAcciones texto="Acciones" />}
              </tr>
            </thead>
            <tbody>
              {reglas.map((r) => (
                <Fila key={r.id}>
                  <Td>{NOMBRE_DE_TIPO[r.tipo]}</Td>
                  <Td>{condicion(r)}</Td>
                  <Td>{r.categoria}</Td>
                  <Td>{r.activa ? "Activa" : "Desactivada"}</Td>
                  {puedeEditar && (
                    <Td alinear="derecha"><AccionesDeRegla activa={r.activa} alCambiar={(cambio) => cambiarReglaPropia(r.id, cambio)} /></Td>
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
