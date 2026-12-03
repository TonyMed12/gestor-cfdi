"use client";

import { useRef, useState } from "react";
import { cambiarReglaPropia, guardarReglaPropia, probarReglaPropia, type DatosDeRegla, type ResultadoDePrueba } from "./acciones";
import { IconoBasura, IconoMas } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, ErrorCampo } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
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
      {prueba && (
        <Aviso tono="info" resultado titulo={`Cambiarían ${prueba.pendientes} conceptos pendientes de ${prueba.revisadas} revisados`}>
          <p className="m-0">
            Se revisan las facturas más recientes. Conceptos ya aprobados que se propondrían distinto: {prueba.aprobados}; conservan su categoría.
          </p>
          {Boolean(prueba.muestra?.length) && (
            <ul className="m-0 mt-2 flex list-disc flex-col gap-1 pl-5">
              {prueba.muestra?.map((m, i) => (
                <li key={i}>
                  {m.descripcion} <span className="font-mono">({m.clave})</span>, {m.emisor}: de «{m.antes}» a «{m.despues}»
                </li>
              ))}
            </ul>
          )}
        </Aviso>
      )}
    </form>
  );
}

function Acciones({ regla }: { regla: ReglaGuardada }) {
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function cambiar(cambio: "activar" | "desactivar" | "borrar") {
    setError("");
    setEnviando(true);
    const r = await cambiarReglaPropia(regla.id, cambio);
    setEnviando(false);
    if (r.error) return cambio === "borrar" ? setError(r.error) : avisar(r.error);
    setConfirmando(false);
    avisar(cambio === "borrar" ? "Se borró la regla." : cambio === "activar" ? "Se activó la regla." : "Se desactivó la regla.");
  }

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Boton variante="sutil" tamano="sm" disabled={enviando} onClick={() => cambiar(regla.activa ? "desactivar" : "activar")}>
        {regla.activa ? "Desactivar" : "Activar"}
      </Boton>
      <Boton variante="peligro-sutil" tamano="sm" icono={<IconoBasura size={16} />}
        onClick={() => { setError(""); setConfirmando(true); }}>
        Borrar
      </Boton>
      <DialogoConfirmacion abierto={confirmando} titulo="¿Borrar la regla?" textoConfirmar="Sí, borrar la regla" peligro
        cargando={enviando} error={error} alConfirmar={() => cambiar("borrar")} alCancelar={() => setConfirmando(false)}>
        <p className="m-0">Los conceptos pendientes volverán a clasificarse sin ella.</p>
      </DialogoConfirmacion>
    </div>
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
                  {puedeEditar && <Td alinear="derecha"><Acciones regla={r} /></Td>}
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </>
  );
}
