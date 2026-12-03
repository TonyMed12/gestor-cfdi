"use client";

import { sinPuntoFinal } from "@/lib/motivo";
import { ExplicacionClasificacion } from "@/components/ExplicacionClasificacion";
import { esCategoriaDeIngreso } from "@/lib/categorias-por-defecto";
import { ladoDeFactura, naturaleza } from "@/lib/clasificacion/naturaleza";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoCheck, IconoFlechaDerecha, IconoLapiz } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoArea, CampoSeleccion, clasesControl } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { AvisoAlEntrar } from "@/components/ui/DialogoAviso";
import { Insignia, InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { Pestanas } from "@/components/ui/Pestanas";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import { datosDeFactura, VistaFactura } from "@/components/ui/VistaFactura";
import { VistaPreviaArchivo } from "@/components/ui/VistaPreviaArchivo";
import { describir, FORMA_PAGO, METODO_PAGO, TIPO_COMPROBANTE } from "@/lib/catalogos-cfdi";
import { accionDeTecla, type AccionAtajo } from "@/lib/atajos-revision";
import { deduccionesDeFactura } from "@/lib/deducibilidad";
import { porcentajeDeducible } from "@/lib/clasificacion/deducible";
import type { ReglasFiscales } from "@/lib/deducible-datos";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/cierre";
import { dinero, equivalenteEnPesos, fechaHoraMx, mesDeFecha, nombreMes } from "@/lib/formato";
import { faltaTipoCambio } from "@/lib/tipo-cambio";
import type { Factura, OrigenClasificacion } from "@/lib/types";
import { guardarReglaEmisor } from "@/app/reglas/acciones";
import type { ReglaOfrecida } from "@/lib/regla-sugerida";
import { aprobarFactura, guardarDeducible, rechazarFactura } from "./acciones";
import { AyudaAtajos, Tecla } from "./Atajos";
import { AvisoPagos, TipoCambioFactura } from "./ExtrasFactura";

// De dónde salió la categoría propuesta. Las sugerencias son "automáticas" (docs/20-guia-de-diseno.md).
const etiquetaOrigen: Record<OrigenClasificacion, string> = {
  regla: "Clave asignada a mano",
  emisor: "Regla por emisor",
  base: "Regla base",
  division: "Sugerida por la clave del SAT",
  ia: "Sugerencia automática",
};

const MOTIVO_RECHAZO_MAXIMO = 200; // el mismo tope que valida rechazarFactura

type Categoria = { id: string; nombre: string; deducible: boolean; porcentaje?: number | null };
type Modo = "vista" | "corregir" | "rechazar";

type CambioCategoria = {
  categoria_anterior: string | null;
  categoria_nueva: string;
  cambiado_en: string;
  cambiado_por: string;
  concepto: string;
};

export function RevisionClient({ factura, categorias, historial, puedeDecidir, avisos, original, pendientes, reglas }: {
  reglas?: ReglasFiscales; // las mismas que usa el resumen
  avisos?: React.ReactNode; // F3 e I3: avisos de la lista 69-B y anomalías (AvisosFactura, componente de servidor)
  factura: Factura;
  categorias: Categoria[];
  historial: CambioCategoria[];
  // G7: solo el administrador y el contador aprueban, corrigen, rechazan o marcan la deducibilidad.
  // El auxiliar ve la factura en modo consulta (el servidor y la base también se lo impiden).
  puedeDecidir: boolean;
  // El archivo tal como se recibió, para verlo junto a los datos leídos. `obtenerUrl` firma una URL nueva cada vez.
  original?: { tipo: string; nombre: string; obtenerUrl: () => Promise<{ url?: string; error?: string }> };
  // Cuántas quedan por revisar, en qué lugar de la bandeja va esta y cuál sigue.
  pendientes?: { total: number; posicion?: number; siguienteId?: string };
}) {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("vista");
  // conceptoId → categoriaId, solo para los conceptos que el contador cambia.
  const [corregidas, setCorregidas] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState("");
  // D4: en un periodo cerrado, aprobar, corregir o rechazar pide el motivo del cambio (queda en la bitácora).
  const [motivoCierre, setMotivoCierre] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  // Qué decisión está pidiendo confirmación (diálogo).
  const [confirmando, setConfirmando] = useState<"aprobar" | "rechazar" | null>(null);

  const [verAtajos, setVerAtajos] = useState(false);
  // T21: regla por emisor que se ofrece después de corregir una categoría. Solo se crea si la persona la acepta.
  const [oferta, setOferta] = useState<ReglaOfrecida | null>(null);
  const [creandoRegla, setCreandoRegla] = useState(false);

  async function crearRegla() {
    if (!oferta) return;
    setCreandoRegla(true);
    const r = await guardarReglaEmisor(oferta.rfc, oferta.categoriaId);
    setCreandoRegla(false);
    if (r.error) return setError(r.error);
    avisar(`Se creó la regla: ${oferta.rfc} siempre a "${oferta.categoria}".`);
    setOferta(null);
  }

  const aprobada = factura.estadoRevision === "clasificado";
  const rechazada = factura.estadoRevision === "excluido";
  const idPorNombre = new Map(categorias.map((c) => [c.nombre, c.id]));
  const periodoCerrado = factura.periodoCerrado ?? null;
  const faltaMotivoCierre = Boolean(periodoCerrado) && motivoCierre.trim().length < MOTIVO_MINIMO;

  const valorCategoria = (conceptoId: string | undefined, categoria: string | undefined) =>
    (conceptoId && corregidas[conceptoId]) || (categoria ? idPorNombre.get(categoria) ?? "" : "");
  // Los pagos y traslados no se clasifican. La nómina que emite el cliente es un gasto, aunque sea emitida.
  const comprobante = naturaleza(factura.tipoComprobante, factura.relacion);
  const lado = ladoDeFactura(factura.tipoComprobante, factura.relacion);
  // Algún concepto sin categoría (contando lo que se esté corrigiendo): no se puede aprobar.
  const faltaCategoria = comprobante.clasifica && factura.conceptos.some((c) => !valorCategoria(c.id, c.categoria));

  async function aprobar() {
    setError("");
    setEnviando(true);
    const resultado = await aprobarFactura(factura.id, corregidas, periodoCerrado ? motivoCierre : undefined);
    setEnviando(false);
    setConfirmando(null);
    if (resultado.error) return setError(resultado.error);
    setModo("vista");
    setCambiandoCerrada(false);
    setCorregidas({});
    setOferta(resultado.ofrecerRegla ?? null);
    avisar(`Se aprobó la ${comprobante.clasifica ? "clasificación" : "factura"}. Quedó en la bitácora.`);
    router.refresh();
  }

  // Los selectores de categoría están en la tabla de conceptos: al entrar al modo de corrección,
  // la página lleva al primer selector.
  function irAConceptos() {
    const tabla = document.getElementById("conceptos");
    tabla?.scrollIntoView({ behavior: "smooth", block: "center" });
    tabla?.querySelector<HTMLSelectElement>("select")?.focus({ preventScroll: true });
  }

  function iniciarCorreccion() {
    setError("");
    setModo("corregir");
    // Espera a que se dibujen los selectores antes de llevar ahí la vista.
    requestAnimationFrame(() => requestAnimationFrame(irAConceptos));
  }

  function cancelarCorreccion() {
    setModo("vista");
    setCorregidas({});
    setError("");
  }

  // La alternativa de una clasificación dudosa se elige como cualquier corrección: se guarda al aprobar.
  function usarAlternativa(conceptoId: string, categoriaId: string) {
    setError("");
    setModo("corregir");
    setCorregidas((prev) => ({ ...prev, [conceptoId]: categoriaId }));
    // El botón desaparece al usarlo: el foco pasa al selector de ese concepto.
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`categoria-${conceptoId}`)?.focus()));
  }

  async function rechazar() {
    setError("");
    setEnviando(true);
    const resultado = await rechazarFactura(factura.id, motivo, periodoCerrado ? motivoCierre : undefined);
    setEnviando(false);
    setConfirmando(null);
    if (resultado.error) return setError(resultado.error);
    setModo("vista");
    setCambiandoCerrada(false);
    avisar("Se rechazó la factura. Quedó en la bitácora con su motivo.");
    router.refresh();
  }

  const ivaTrasladadoDe = (c: Factura["conceptos"][number]) =>
    c.impuestos.filter((i) => i.impuesto === "IVA" && i.tipo === "trasladado").reduce((s, i) => s + i.importe, 0);

  // Deducibilidad (A7): la marca de la factura gana sobre la de la categoría de cada concepto.
  // Con "Corregir", cuenta la categoría que el contador está eligiendo.
  const categoriaPorId = new Map(categorias.map((k) => [k.id, k]));
  const categoriaPorNombre = new Map(categorias.map((k) => [k.nombre, k]));
  const recibida = factura.relacion === "recibida";
  // C-14: en un periodo cerrado, una factura aprobada se puede cambiar si se pide expresamente y con motivo.
  const [cambiandoCerrada, setCambiandoCerrada] = useState(false);
  const aprobadaCerrada = aprobada && Boolean(periodoCerrado);
  const editable = puedeDecidir && ((!aprobada && !rechazada) || (aprobadaCerrada && cambiandoCerrada));
  const [marca, setMarca] = useState<boolean | null>(factura.deducible ?? null);
  const [guardandoMarca, setGuardandoMarca] = useState(false);
  const [errorMarca, setErrorMarca] = useState("");
  const cambioAPesos = factura.moneda === "MXN" ? 1 : factura.tipoCambio ?? 0;
  const porConcepto = factura.conceptos.map((c) => {
    const categoria = (c.id && corregidas[c.id] && categoriaPorId.get(corregidas[c.id])) ||
      (c.categoria ? categoriaPorNombre.get(c.categoria) : undefined);
    const neto = c.importe - (c.descuento ?? 0);
    const regla = reglas?.aplican
      ? porcentajeDeducible({
          marca, categoria: categoria?.nombre, deducibleCategoria: categoria?.deducible, porcentajeCategoria: categoria?.porcentaje,
          formaPago: factura.formaPago, usoCfdi: factura.usoCfdi, limiteEfectivo: reglas.limiteEfectivo, regimen: reglas.regimen,
          totalEnPesos: factura.total * cambioAPesos, topeAutomovil: reglas.tope, clave: c.claveProdServ, unidad: c.unidad,
          emitidoEn: factura.fechaEmision, unitarioEnPesos: (neto / (c.cantidad || 1)) * cambioAPesos,
        })
      : undefined;
    return {
      descripcion: c.descripcion, motivo: regla?.motivo,
      importe: neto, impuestos: c.impuestos, deducibleCategoria: categoria?.deducible, porcentaje: regla?.porcentaje,
    };
  });
  const deducciones = deduccionesDeFactura({
    relacion: factura.relacion, marca, conceptos: porConcepto, ivaPendiente: reglas?.ivaPendiente,
  });
  const recortados = porConcepto.filter((c) => c.porcentaje !== undefined && c.porcentaje < 100);
  const categoriasNoDeducibles = factura.conceptos.some((c) => c.categoria && categoriaPorNombre.get(c.categoria)?.deducible === false);

  async function cambiarMarca(valor: "categoria" | "si" | "no") {
    const anterior = marca;
    setMarca(valor === "categoria" ? null : valor === "si");
    setErrorMarca("");
    setGuardandoMarca(true);
    const resultado = await guardarDeducible(factura.id, valor);
    setGuardandoMarca(false);
    if (resultado.error) {
      setMarca(anterior);
      setErrorMarca(resultado.error);
    } else {
      avisar("Se guardó la deducibilidad de la factura.");
      router.refresh();
    }
  }

  // T9: atajos de teclado. Qué hace cada tecla se decide en src/lib/atajos-revision.ts.
  function ejecutarAtajo(accion: AccionAtajo) {
    if (accion === "ayuda") return setVerAtajos(true);
    if (accion === "siguiente") {
      if (pendientes?.siguienteId) router.push(`/revision/${pendientes.siguienteId}`);
      else avisar("No hay otra factura por revisar en la bandeja.");
      return;
    }
    if (enviando) return;
    if (accion === "corregir") {
      if (!comprobante.clasifica) return avisar("Este comprobante no lleva categoría.");
      if (modo !== "corregir") iniciarCorreccion();
    } else if (accion === "rechazar") {
      setError("");
      setModo("rechazar");
      requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("motivo-rechazo")?.focus()));
    } else if (modo !== "rechazar") {
      if (faltaCategoria) return avisar("Falta elegir categoría: se hace con \"Corregir categorías\".");
      if (faltaMotivoCierre) return avisar("Primero se requiere el motivo del cambio (periodo cerrado).");
      setError("");
      setConfirmando("aprobar");
    }
  }

  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat) return;
      const destino = e.target instanceof HTMLElement ? e.target : null;
      const accion = accionDeTecla({
        tecla: e.key,
        conModificador: e.ctrlKey || e.altKey || e.metaKey,
        escribiendo: Boolean(destino?.closest("input, textarea, select, [contenteditable=true]")),
        enDialogo: Boolean(document.querySelector("dialog[open]")),
        puedeDecidir,
        pendiente: !aprobada && !rechazada,
      });
      if (!accion) return;
      e.preventDefault();
      ejecutarAtajo(accion);
    }
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  });

  // --- Solo presentación ---
  // Un complemento de pago no tiene moneda (XXX): sus importes se muestran sin convertir.
  const sinMoneda = factura.moneda === "XXX";
  const importe = (n: number) => dinero(String(n), sinMoneda ? "MXN" : factura.moneda);
  const enPesos = equivalenteEnPesos(factura.total, factura.moneda, factura.tipoCambio);
  const sinTipoCambio = faltaTipoCambio(factura.moneda, factura.tipoCambio);
  const mesFactura = mesDeFecha(factura.fechaEmision);
  const urlResumen = `/resumen?cliente=${factura.clienteId}&periodo=${mesFactura}`;
  const textoMarca = marca === null ? "Según la categoría de cada concepto" : marca ? "Deducible" : "No deducible";
  // Categorías que cambian con la corrección, para decirlas en la confirmación.
  const cambios = factura.conceptos.flatMap((c) => {
    const nueva = c.id ? corregidas[c.id] : undefined;
    const nombreNueva = nueva ? categoriaPorId.get(nueva)?.nombre : undefined;
    return nombreNueva && nombreNueva !== c.categoria
      ? [{ concepto: c.descripcion, antes: c.categoria ?? "Sin categoría", despues: nombreNueva }]
      : [];
  });
  const gruposDeConceptos = [...factura.conceptos.reduce((mapa, c) => {
    const grupo = c.categoria ?? (comprobante.clasifica ? "Sin categoría" : "No se clasifica");
    return mapa.set(grupo, [...(mapa.get(grupo) ?? []), c]);
  }, new Map<string, Factura["conceptos"]>())];
  const consultaSat = factura.fechaConsultaSat ? new Date(factura.fechaConsultaSat) : null;
  // Los pasos de la columna de decisión se numeran según los que apliquen a esta factura.
  let numero = 0;
  const paso = (titulo: string) => `${++numero}. ${titulo}`;

  const vistaLeida = <VistaFactura factura={datosDeFactura(factura)} />;

  return (
    <AppShell active="/bandeja" ancho="completo">
      <EncabezadoPagina
        migas={[{ etiqueta: "Bandeja de revisión", href: "/bandeja" }, { etiqueta: `Factura ${factura.relacion}` }]}
        titulo={
          sinMoneda ? (
            factura.emisorNombre
          ) : (
            <>
              {factura.emisorNombre} · <span className="font-mono tabular-nums">{dinero(String(factura.total), factura.moneda)}</span>
            </>
          )
        }
        descripcion={
          editable
            ? "Comparación del documento con la clasificación propuesta para aprobarla, corregirla o rechazarla."
            : "Documento, clasificación y decisión registrada sobre esta factura."
        }
      >
        {pendientes?.posicion && !aprobada && !rechazada && (
          <Insignia tono="info" icono={false}>Factura {pendientes.posicion} de {pendientes.total} por revisar</Insignia>
        )}
        <InsigniaEstado tipo="revision" estado={factura.estadoRevision} />
        <InsigniaEstado tipo="sat" estado={factura.estadoSat} />
        {factura.fuente === "pdf" ? (
          <Insignia tono="aviso">Leída de un PDF</Insignia>
        ) : (
          <Insignia tono="neutro" icono={false}>Leída del XML (datos exactos)</Insignia>
        )}
        {enPesos && <span>Equivale a <span className="font-mono text-text tabular-nums">{enPesos}</span></span>}
        <Boton variante="sutil" tamano="sm" aria-keyshortcuts="Shift+?" onClick={() => setVerAtajos(true)}>
          Atajos de teclado <Tecla>?</Tecla>
        </Boton>
      </EncabezadoPagina>

      <RecorridoProceso actual="revisar" enlaces={{ resumir: urlResumen, cerrar: urlResumen }} />

      {/* Lo que pide atención, de lo que más pesa a lo que menos. Si no hay nada, el bloque no ocupa lugar. */}
      <div className="flex flex-col gap-2.5 empty:hidden">
        {sinTipoCambio && (
          <Aviso
            tono="aviso"
            titulo="Falta el tipo de cambio"
            accion={
              <BotonEnlace href="#tipo-de-cambio" variante="secundario" tamano="sm">
                Ir al tipo de cambio
              </BotonEnlace>
            }
          >
            <p className="m-0">
              La factura está en {factura.moneda} y no trae tipo de cambio. Mientras no lo tenga, queda fuera del
              resumen del periodo{puedeDecidir ? ": se captura en \"Moneda y tipo de cambio\"." : "."}
            </p>
          </Aviso>
        )}
        {factura.fuente === "pdf" && (
          <Aviso tono="aviso" titulo="Los datos se leyeron de un PDF">
            <p className="m-0">
              Pueden tener errores de lectura: deben compararse con el archivo original antes de aprobar y confirmarse cuando llegue el XML.
            </p>
          </Aviso>
        )}
        {/* C9: aviso de factura PPD sin complemento de pago (o lo pagado, si ya llegó). */}
        <AvisoPagos factura={factura} />
        {avisos}
        {factura.emisorNuevo && (
          <Aviso tono="info" titulo="Emisor nuevo">
            <p className="m-0">Es la primera factura de este proveedor para el cliente: conviene revisar con cuidado su categoría.</p>
          </Aviso>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-6">
        {/* Columna del documento */}
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-6">
          <Tarjeta
            titulo="El documento"
            descripcion={
              original
                ? "\"Factura leída\" muestra los datos que se extrajeron; \"Archivo original\" es el archivo tal como llegó."
                : "Los datos que se extrajeron de la factura."
            }
          >
            {original ? (
              <Pestanas
                etiqueta="Vistas del documento"
                pestanas={[
                  { id: "leida", etiqueta: "Factura leída", contenido: vistaLeida },
                  {
                    id: "original",
                    etiqueta: "Archivo original",
                    contenido: (
                      <VistaPreviaArchivo tipo={original.tipo} nombre={original.nombre} obtenerUrl={original.obtenerUrl} alto={640} />
                    ),
                  },
                ]}
              />
            ) : (
              vistaLeida
            )}
          </Tarjeta>

          <Tarjeta titulo="Más datos de la factura">
            <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-4 text-body">
              <Dato etiqueta="Relación con el cliente">
                {recibida ? "Recibida" : "Emitida"}
                {comprobante.clasifica ? `: es un ${lado} del cliente` : " por el cliente"}
              </Dato>
              <Dato etiqueta="Tipo de comprobante">{describir(TIPO_COMPROBANTE, factura.tipoComprobante)}</Dato>
              <Dato etiqueta="Emisión">{fechaHoraMx(factura.fechaEmision)}</Dato>
              <Dato etiqueta="Timbrado">{fechaHoraMx(factura.fechaTimbrado)}</Dato>
              <Dato etiqueta="Folio fiscal (UUID)" ayuda={<AyudaTermino termino="uuid" />}>
                <span className="font-mono text-sm break-all">{factura.uuidFiscal}</span>
              </Dato>
              <Dato etiqueta="Uso del CFDI" ayuda={<AyudaTermino termino="usoCfdi" />}>
                <span className="font-mono text-sm">{factura.usoCfdi || "—"}</span>
              </Dato>
              <Dato etiqueta="Régimen fiscal del receptor" ayuda={<AyudaTermino termino="regimenFiscal" />}>
                <span className="font-mono text-sm">{factura.regimenReceptor ?? "—"}</span>
              </Dato>
              <Dato etiqueta="Forma de pago">{describir(FORMA_PAGO, factura.formaPago)}</Dato>
              <Dato
                etiqueta="Método de pago"
                ayuda={factura.metodoPago ? <AyudaTermino termino={factura.metodoPago === "PPD" ? "ppd" : "pue"} /> : undefined}
              >
                {describir(METODO_PAGO, factura.metodoPago)}
              </Dato>
              <Dato etiqueta="Estado ante el SAT" ayuda={<AyudaTermino termino="estadoSat" />}>
                <InsigniaEstado tipo="sat" estado={factura.estadoSat} />
                {consultaSat && !Number.isNaN(consultaSat.getTime()) && (
                  <span className="text-small text-text-muted">
                    Consultado el{" "}
                    {fechaHoraMx(consultaSat.toISOString())}
                  </span>
                )}
              </Dato>
            </dl>
            {factura.fuente !== "pdf" && (
              <div className="flex flex-col gap-2 border-t border-border-row pt-4">
                <h3 className="m-0 text-sm font-semibold">Comprobaciones al recibirla</h3>
                <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-6 gap-y-2 p-0 text-sm">
                  {[
                    "Estructura válida contra el esquema del CFDI 4.0",
                    "Conceptos e impuestos suman el total",
                    "Folio fiscal único en el repositorio",
                    "El RFC coincide con el del cliente",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-0.5 text-success-text">
                        <IconoCheck size={16} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Tarjeta>
        </div>

        {/* Columna de la decisión */}
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
          <Tarjeta
            id="conceptos"
            className="scroll-mt-6"
            titulo={paso("Categoría de cada concepto")}
            descripcion={
              !comprobante.clasifica
                ? `${comprobante.motivo}.`
                : modo === "corregir"
                ? "Selección de la categoría correcta de cada concepto. Se guarda al aprobar."
                : aprobada
                  ? "Las categorías con las que se aprobó."
                  : "Clasificación propuesta para cada concepto. Puede corregirse antes de aprobar."
            }
            acciones={
              <>
                <AyudaTermino termino="categoria" etiqueta="¿Qué es una categoría?" alinear="derecha" />
                {editable && comprobante.clasifica && modo !== "corregir" && (
                  <Boton variante="secundario" tamano="sm" icono={<IconoLapiz size={16} />} onClick={iniciarCorreccion} aria-keyshortcuts="C">
                    Corregir categorías
                  </Boton>
                )}
                {editable && modo === "corregir" && (
                  <Boton variante="sutil" tamano="sm" onClick={cancelarCorreccion}>
                    Cancelar corrección
                  </Boton>
                )}
              </>
            }
            relleno={false}
          >
            <Tabla etiqueta="Conceptos de la factura y su categoría" minAncho={480}>
              <thead>
                <tr>
                  <Th>Concepto</Th>
                  <Th alinear="derecha">Importe</Th>
                  <Th>Categoría</Th>
                </tr>
              </thead>
              <tbody>
                {gruposDeConceptos.flatMap(([grupo, conceptos]) => [
                  <tr key={`grupo-${grupo}`} className="border-t-[12px] border-surface bg-surface-muted first:border-t-0">
                    <th colSpan={3} scope="colgroup" className="border-y border-border px-4 py-2 text-left text-sm font-semibold">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        {grupo}
                        <Insignia tono="neutro" icono={false}>{conceptos.length === 1 ? "1 concepto" : `${conceptos.length} conceptos`}</Insignia>
                      </span>
                    </th>
                  </tr>,
                  ...conceptos.map((c, i) => {
                  const iva = ivaTrasladadoDe(c);
                  const elegida = valorCategoria(c.id, c.categoria);
                  const cambio = c.id && corregidas[c.id] && categoriaPorId.get(corregidas[c.id])?.nombre !== c.categoria;
                  const idAlternativa = idPorNombre.get(c.alternativas?.[0]?.categoria ?? "");
                  return (
                    <Fila key={c.id ?? `${grupo}-${i}`} interactiva={false} seleccionada={Boolean(cambio)}>
                      <Td className="align-top">
                        {/* Una descripción muy larga va en letra chica para no estirar la fila. */}
                        <span className={`block break-words ${c.descripcion.length > 120 ? "text-small" : ""}`}>{c.descripcion}</span>
                        <span className="block text-small text-text-muted">
                          Clave <span className="font-mono">{c.claveProdServ}</span> · Cantidad {c.cantidad}
                        </span>
                      </Td>
                      <Td alinear="derecha" numero className="align-top whitespace-nowrap">
                        {importe(c.importe)}
                        {iva !== 0 && <span className="block text-small text-text-muted">IVA {importe(iva)}</span>}
                      </Td>
                      <Td className="align-top">
                        {modo === "corregir" ? (
                          <div className="flex flex-col gap-1">
                            <select
                              id={`categoria-${c.id}`}
                              aria-label={`Categoría de ${c.descripcion}`}
                              value={elegida}
                              onChange={(e) =>
                                setCorregidas((prev) => ({ ...prev, [c.id ?? ""]: e.target.value }))
                              }
                              className={clasesControl({ compacto: true, invalido: !elegida, className: "w-full min-w-[150px] px-2.5" })}
                            >
                              <option value="">Elegir una categoría</option>
                              {categorias.filter((k) => k.id === elegida || esCategoriaDeIngreso(k.nombre) === (lado === "ingreso")).map((k) => (
                                <option key={k.id} value={k.id}>{k.nombre}</option>
                              ))}
                            </select>
                            {cambio && (
                              <span className="text-small text-text-muted">Antes: {c.categoria ?? "sin categoría"}</span>
                            )}
                          </div>
                        ) : c.categoria ? (
                          <>
                            <span className="block font-semibold">{c.categoria}</span>
                            {/* Con motivo a la vista, el origen no se repite. */}
                            {(aprobada || rechazada || !c.motivo) && (
                              <span className="block text-small text-text-muted">
                                {aprobada ? "Aprobada" : etiquetaOrigen[c.origen ?? "division"]}
                              </span>
                            )}
                          </>
                        ) : comprobante.clasifica ? (
                          <Insignia tono="aviso">Sin categoría</Insignia>
                        ) : (
                          <Insignia tono="neutro" icono={false}>No se clasifica</Insignia>
                        )}
                        {comprobante.clasifica && !aprobada && !rechazada && !cambio && (
                          <ExplicacionClasificacion
                            concepto={c}
                            alUsarAlternativa={
                              editable && modo !== "rechazar" && c.id && idAlternativa && elegida !== idAlternativa
                                ? () => usarAlternativa(c.id as string, idAlternativa)
                                : undefined
                            }
                          />
                        )}
                      </Td>
                    </Fila>
                  );
                  }),
                ])}
              </tbody>
            </Tabla>
          </Tarjeta>

          {recibida && comprobante.clasifica && (
            <Tarjeta
              titulo={paso("Deducibilidad")}
              descripcion="Indica si el gasto puede deducirse de los ingresos del cliente y acreditar su IVA."
              acciones={<AyudaTermino termino="deducible" etiqueta="¿Qué es deducible?" alinear="derecha" />}
            >
              {editable ? (
                <CampoSeleccion
                  id="deducible"
                  etiqueta="Deducibilidad de la factura"
                  value={marca === null ? "categoria" : marca ? "si" : "no"}
                  disabled={guardandoMarca || enviando}
                  onChange={(e) => cambiarMarca(e.target.value as "categoria" | "si" | "no")}
                  error={errorMarca || undefined}
                  ayuda={
                    guardandoMarca
                      ? "Guardando…"
                      : "Se guarda al elegir. Solo se puede cambiar antes de aprobar."
                  }
                >
                  <option value="categoria">Según la categoría de cada concepto</option>
                  <option value="si">Deducible</option>
                  <option value="no">No deducible</option>
                </CampoSeleccion>
              ) : (
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold">Deducibilidad de la factura</span>
                  <span className="text-body">{textoMarca}</span>
                </div>
              )}
              <p className="m-0 text-sm text-text-muted">
                {marca === null
                  ? recortados.length > 0
                    ? "Algún concepto no se deduce completo:"
                    : categoriasNoDeducibles
                      ? "Algún concepto está en una categoría no deducible: su importe e IVA no se cuentan."
                      : "Todos los conceptos son deducibles."
                  : marca
                    ? "Toda la factura se deduce y su IVA se acredita, sin importar la categoría."
                    : "Nada de esta factura se deduce ni se acredita, sin importar la categoría."}
              </p>
              {marca === null && recortados.length > 0 && (
                <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-text-muted">
                  {recortados.map((c, i) => <li key={i} className="break-words">{c.descripcion}: {c.motivo}.</li>)}
                </ul>
              )}
              <dl className="m-0 flex flex-col text-body">
                <div className="flex items-center justify-between gap-3 border-t border-border-row py-2.5">
                  <dt className="text-text-muted">Gasto deducible</dt>
                  <dd className="m-0 font-mono font-medium tabular-nums">{importe(deducciones.gastoDeducible)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-border-row pt-2.5">
                  <dt className="flex items-center gap-1 text-text-muted">
                    IVA acreditable
                    <AyudaTermino termino="ivaAcreditable" />
                  </dt>
                  <dd className="m-0 font-mono font-medium tabular-nums">{importe(deducciones.ivaAcreditable)}</dd>
                </div>
                {deducciones.ivaPendiente !== undefined && (
                  <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-row pt-2.5">
                    <dt className="text-text-muted">IVA pendiente (PPD sin complemento de pago)</dt>
                    <dd className="m-0 font-mono font-medium tabular-nums">{importe(deducciones.ivaPendiente)}</dd>
                  </div>
                )}
              </dl>
            </Tarjeta>
          )}

          {/* L7: tipo de cambio y equivalente en pesos de una factura en otra moneda. */}
          <div id="tipo-de-cambio" className="scroll-mt-6 empty:hidden">
            <TipoCambioFactura factura={factura} puedeDecidir={puedeDecidir} />
          </div>

          <Tarjeta
            titulo={paso("Decisión sobre la factura")}
            descripcion={
              !editable
                ? undefined
                : comprobante.clasifica
                  ? "Aprobación de la clasificación, corrección de las categorías o rechazo de la factura."
                  : "Aprobación o rechazo de la factura."
            }
            acciones={
              factura.sugerencia ? <Insignia tono="info">Confianza de la sugerencia: {factura.sugerencia.confianza} %</Insignia> : undefined
            }
          >
            <dl className="m-0 flex flex-col text-body">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-text-muted">{aprobada ? "Categoría" : "Categoría propuesta"}</dt>
                <dd className="m-0 text-right font-semibold">{factura.categoriaPropuesta || "Sin categoría"}</dd>
              </div>
            </dl>

            {lado === "ingreso" && comprobante.clasifica && (
              <p className="m-0 text-sm text-text-muted">
                Factura emitida: es un ingreso, así que no tiene deducciones ni IVA acreditable.
              </p>
            )}

            {aprobada && (
              <Aviso tono="exito" resultado titulo="Clasificación aprobada">
                <p className="m-0">
                  Quedó registrada en la bitácora{comprobante.clasifica ? ` y ya cuenta en el resumen de ${nombreMes(mesFactura)}` : ""}.
                </p>
              </Aviso>
            )}

            {aprobadaCerrada && !cambiandoCerrada && (
              <Aviso tono="aviso" titulo={`Periodo cerrado: ${nombreMes(periodoCerrado as string)}`}>
                <p className="m-0">La factura ya cuenta en el resumen de un periodo cerrado.</p>
                {puedeDecidir && (
                  <div>
                    <Boton variante="secundario" tamano="sm" icono={<IconoLapiz size={16} />} onClick={() => setCambiandoCerrada(true)}>
                      Cambiar con motivo
                    </Boton>
                  </div>
                )}
              </Aviso>
            )}

            {oferta && (
              <Aviso tono="info" titulo="¿Crear una regla para este emisor?">
                <p className="m-0">
                  Las siguientes facturas de {factura.emisorNombre} se propondrán siempre en &quot;{oferta.categoria}&quot;.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Boton tamano="sm" ajustar cargando={creandoRegla} onClick={crearRegla}>
                    Crear la regla: siempre a &quot;{oferta.categoria}&quot;
                  </Boton>
                  <Boton tamano="sm" variante="secundario" disabled={creandoRegla} onClick={() => setOferta(null)}>
                    No, gracias
                  </Boton>
                </div>
              </Aviso>
            )}

            {rechazada && (
              <Aviso tono="neutro" resultado titulo="Excluida del resumen">
                <p className="m-0">No entra a la clasificación ni al resumen. Motivo: {sinPuntoFinal(factura.motivoExclusion || "sin motivo registrado")}.</p>
              </Aviso>
            )}

            {(aprobada || rechazada) && !cambiandoCerrada && (
              <div className="flex flex-wrap gap-2">
                {pendientes?.siguienteId ? (
                  <BotonEnlace href={`/revision/${pendientes.siguienteId}`} iconoFinal={<IconoFlechaDerecha size={16} />}>
                    Revisar la siguiente factura <Tecla>N</Tecla>
                  </BotonEnlace>
                ) : (
                  <BotonEnlace href="/bandeja">Volver a la bandeja</BotonEnlace>
                )}
                {pendientes?.siguienteId && (
                  <BotonEnlace href="/bandeja" variante="secundario">
                    Volver a la bandeja
                  </BotonEnlace>
                )}
                <BotonEnlace href={urlResumen} variante="secundario">
                  Ver el resumen del periodo
                </BotonEnlace>
              </div>
            )}

            {!aprobada && !rechazada && !puedeDecidir && (
              <Aviso tono="info" titulo="Solo consulta">
                <p className="m-0">
                  Aprobar, corregir, rechazar o marcar la deducibilidad lo hacen el administrador o el contador.
                </p>
              </Aviso>
            )}

            {editable && periodoCerrado && (
              <Aviso
                tono="aviso"
                titulo={
                  <span className="inline-flex flex-wrap items-center gap-x-1">
                    Periodo cerrado: {nombreMes(periodoCerrado)}
                    <AyudaTermino termino="periodoCerrado" />
                  </span>
                }
              >
                <p className="m-0">
                  Esta factura es de un mes que ya se cerró. Aprobarla, corregirla o rechazarla requiere indicar el motivo,
                  que queda en la bitácora con el nombre de quien hace el cambio.
                </p>
                <CampoArea
                  id="motivo-cierre"
                  etiqueta="Motivo del cambio"
                  value={motivoCierre}
                  onChange={(e) => setMotivoCierre(e.target.value)}
                  maxLength={MOTIVO_MAXIMO}
                  rows={2}
                  placeholder="Por ejemplo: la factura del proveedor llegó después del cierre"
                  ayuda={`Al menos ${MOTIVO_MINIMO} letras.`}
                />
              </Aviso>
            )}

            {editable && modo === "rechazar" && (
              <div className="flex flex-col gap-3">
                <CampoArea
                  id="motivo-rechazo"
                  etiqueta="Motivo del rechazo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  maxLength={MOTIVO_RECHAZO_MAXIMO}
                  rows={3}
                  placeholder="Por ejemplo: no es un gasto del cliente"
                  ayuda={`Motivo por el que no debe entrar al resumen. Queda junto a la factura y en la bitácora. Hasta ${MOTIVO_RECHAZO_MAXIMO} caracteres.`}
                />
                <div className="flex flex-wrap gap-2">
                  <Boton
                    variante="peligro"
                    onClick={() => { setError(""); setConfirmando("rechazar"); }}
                    disabled={motivo.trim() === "" || faltaMotivoCierre || enviando}
                    aria-describedby={faltaMotivoCierre ? "motivo-no-rechazar" : undefined}
                  >
                    Rechazar la factura
                  </Boton>
                  <Boton variante="secundario" onClick={() => { setModo("vista"); setError(""); }}>
                    No rechazar
                  </Boton>
                </div>
                {faltaMotivoCierre && (
                  <p id="motivo-no-rechazar" className="m-0 text-sm text-text-muted">
                    Para rechazar se requiere también el motivo del cambio (periodo cerrado).
                  </p>
                )}
              </div>
            )}

            {error && (<>
              <AvisoAlEntrar key={error} tono="error" titulo="No se guardó la decisión"><p className="m-0">{error}</p></AvisoAlEntrar>
              <Aviso tono="error" titulo="No se guardó la decisión">
                <p className="m-0">{error}</p>
              </Aviso></>
            )}
          </Tarjeta>

          {editable && modo !== "rechazar" && (
            <div role="group" aria-label="Decisión sobre la factura" className="sticky bottom-0 z-20 flex flex-col gap-2.5 rounded-card border border-accent bg-surface p-4 shadow-pop">
              {modo === "corregir" && (
                <p className="m-0 text-sm text-text-muted">
                  Corrección en curso: la categoría se cambia en la{" "}
                  <a href="#conceptos" onClick={(e) => { e.preventDefault(); irAConceptos(); }} className="font-semibold">
                    tabla de conceptos
                  </a>{" "}
                  y después se aprueba. Al aprobar queda fija y el cambio se guarda en el historial.
                </p>
              )}
              <Boton
                tamano="lg"
                completo
                icono={<IconoCheck size={18} />}
                onClick={() => { setError(""); setConfirmando("aprobar"); }}
                disabled={faltaCategoria || faltaMotivoCierre || enviando || (aprobadaCerrada && cambios.length === 0)}
                aria-keyshortcuts="A"
                aria-describedby={faltaCategoria || faltaMotivoCierre ? "motivo-no-aprobar" : undefined}
              >
                {cambios.length > 0 ? "Guardar la corrección y aprobar" : aprobadaCerrada ? "Sin cambios que guardar" : comprobante.clasifica ? "Aprobar la clasificación" : "Aprobar la factura"} <Tecla>A</Tecla>
              </Boton>
              {(faltaCategoria || faltaMotivoCierre) && (
                <p id="motivo-no-aprobar" className="m-0 text-sm text-text-muted">
                  {faltaCategoria
                    ? modo === "corregir"
                      ? "Para aprobar, todos los conceptos requieren categoría."
                      : "Hay conceptos sin categoría: para aprobar, se asignan con \"Corregir categorías\"."
                    : "Para aprobar o rechazar se requiere el motivo del cambio (periodo cerrado)."}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {!comprobante.clasifica ? null : modo === "vista" ? (
                  <Boton variante="secundario" icono={<IconoLapiz size={16} />} onClick={iniciarCorreccion} aria-keyshortcuts="C">
                    Corregir categorías <Tecla>C</Tecla>
                  </Boton>
                ) : (
                  <Boton variante="secundario" onClick={cancelarCorreccion}>
                    Cancelar corrección
                  </Boton>
                )}
                {modo === "vista" && (
                  <Boton variante="peligro-sutil" onClick={() => { setError(""); setModo("rechazar"); }} aria-keyshortcuts="R">
                    Rechazar la factura <Tecla>R</Tecla>
                  </Boton>
                )}
              </div>
            </div>
          )}

          <Tarjeta
            titulo="Historial de categorías"
            descripcion="Cambios de categoría de los conceptos de esta factura."
          >
            {historial.length === 0 ? (
              <p className="m-0 text-sm text-text-muted">La categoría propuesta de esta factura no ha cambiado.</p>
            ) : (
              <ol className="m-0 flex list-none flex-col p-0">
                {historial.map((h, i) => (
                  <li key={i} className="flex flex-col gap-0.5 border-t border-border-row py-2.5 first:border-t-0 first:pt-0 last:pb-0">
                    <span className="text-small text-text-muted">
                      {fechaHoraMx(h.cambiado_en)} · {h.cambiado_por}
                    </span>
                    <span className="text-sm">
                      De <span className="text-text-muted">&quot;{h.categoria_anterior ?? "Sin categoría"}&quot;</span> a{" "}
                      <span className="font-semibold">&quot;{h.categoria_nueva}&quot;</span>
                    </span>
                    {factura.conceptos.length > 1 && h.concepto && (
                      <span className="text-small text-text-muted">Concepto: {h.concepto}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Tarjeta>
        </div>
      </div>

      {aprobada || rechazada ? (
        pendientes?.siguienteId ? (
          <SiguientePaso
            texto="Revisar la siguiente factura"
            detalle={pendientes.total === 1 ? "Queda 1 factura por revisar en la bandeja." : `Quedan ${pendientes.total} facturas por revisar en la bandeja.`}
            href={`/revision/${pendientes.siguienteId}`}
            etiqueta="Siguiente factura"
          />
        ) : (
          <SiguientePaso
            listo
            texto="No queda nada por revisar"
            detalle="El resumen del periodo permite exportar y cerrar el mes cuando está completo."
            href={urlResumen}
            etiqueta="Ir al resumen del periodo"
          />
        )
      ) : (
        <SiguientePaso
          texto={editable ? "Decide sobre esta factura y sigue con la siguiente" : "Regresar a la bandeja para ver las demás facturas"}
          detalle={editable ? "Al aprobar o rechazar, aquí aparecerá el enlace a la siguiente factura por revisar." : undefined}
          href="/bandeja"
          etiqueta="Volver a la bandeja"
        />
      )}

      {pendientes?.siguienteId && !aprobada && !rechazada && (
        <p className="m-0 text-sm text-text-muted">
          <a href={`/revision/${pendientes.siguienteId}`} onClick={(e) => { e.preventDefault(); ejecutarAtajo("siguiente"); }}>
            Pasar a la siguiente factura sin decidir
          </a>{" "}
          <Tecla>N</Tecla>
        </p>
      )}

      <AyudaAtajos abierta={verAtajos} puedeDecidir={puedeDecidir} alCerrar={() => setVerAtajos(false)} />

      <DialogoConfirmacion
        abierto={confirmando === "aprobar"}
        titulo={cambios.length > 0 ? "¿Guardar la corrección y aprobar esta factura?" : comprobante.clasifica ? "¿Aprobar la clasificación de esta factura?" : "¿Aprobar esta factura?"}
        textoConfirmar={cambios.length > 0 ? "Sí, corregir y aprobar" : "Sí, aprobar la factura"}
        cargando={enviando}
        alConfirmar={aprobar}
        alCancelar={() => setConfirmando(null)}
      >
        <ul className="m-0 flex flex-col gap-1 pl-5">
          <li>
            {comprobante.clasifica
              ? `Las categorías quedan fijas y la factura entra al resumen de ${nombreMes(mesFactura)}.`
              : `${comprobante.motivo}.`}
          </li>
          <li>Una factura aprobada ya no se puede corregir.</li>
          {periodoCerrado && <li>El periodo está cerrado: el motivo queda en la bitácora.</li>}
        </ul>
        {cambios.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-text">
              {cambios.length === 1 ? "Se va a cambiar 1 categoría:" : `Se van a cambiar ${cambios.length} categorías:`}
            </span>
            <ul className="m-0 flex flex-col gap-1 pl-5">
              {cambios.map((c, i) => (
                <li key={i}>
                  {c.concepto}: &quot;{c.antes}&quot; → &quot;{c.despues}&quot;
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={confirmando === "rechazar"}
        titulo="¿Rechazar esta factura?"
        textoConfirmar="Sí, rechazar la factura"
        peligro
        cargando={enviando}
        alConfirmar={rechazar}
        alCancelar={() => setConfirmando(null)}
      >
        <ul className="m-0 flex flex-col gap-1 pl-5">
          <li>Sale de la clasificación y no entra al resumen del periodo.</li>
          <li>Se conserva con su motivo: &quot;{sinPuntoFinal(motivo)}&quot;.</li>
          <li>Queda registrado en la bitácora.</li>
        </ul>
      </DialogoConfirmacion>
    </AppShell>
  );
}

// Un dato con su etiqueta (y, si aplica, su ayuda "¿Qué es esto?").
function Dato({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="flex items-center gap-1 text-small text-text-muted">
        {etiqueta}
        {ayuda}
      </dt>
      <dd className="m-0 flex flex-col items-start gap-1">{children}</dd>
    </div>
  );
}
