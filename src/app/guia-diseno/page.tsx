import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { IconoCarpeta, IconoDescargar, IconoMas, IconoSubir } from "@/components/Iconos";
import { Aviso, BandaResultado } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoArea, CampoSeleccion, CampoTexto, Casilla } from "@/components/ui/Campo";
import { Insignia, InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina, Esqueleto, EstadoVacio } from "@/components/ui/Pagina";
import { IndicadorPasos } from "@/components/ui/Pasos";
import { PestanasEnlace } from "@/components/ui/Pestanas";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, TablaCargando, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { TarjetaArchivo } from "@/components/ui/TarjetaArchivo";
import { VistaFactura, type DatosVistaFactura } from "@/components/ui/VistaFactura";
import { NOMBRE_APP } from "@/lib/config";
import { DemoAsistente, DemoAvisosBreves, DemoDialogo, DemoDialogoAviso, DemoPestanas, DemoVistasPrevias } from "./Demos";

// Galería viva del sistema de diseño: todos los componentes con datos inventados, sin tocar la base.
// Es la referencia visual de docs/20-guia-de-diseno.md. No está en el menú: se entra por /guia-diseno.
export const metadata = { title: `Guía de diseño · ${NOMBRE_APP}` };

const FACTURA: DatosVistaFactura = {
  tipo: "I",
  serie: "A",
  folio: "1042",
  uuid: "C7000003-0000-4000-8000-000000000003",
  fecha: "2026-10-07T09:30:00-06:00",
  emisor: { nombre: "Papelería Demo SA de CV", rfc: "PDE150101XY2", regimen: "601" },
  receptor: { nombre: "Consultores Ejemplo SC", rfc: "CEJ190312AB1", uso: "G03" },
  moneda: "MXN",
  metodoPago: "PUE",
  formaPago: "03",
  conceptos: [
    { clave: "14111507", descripcion: "Papel para impresora", cantidad: 1, importe: 1500, categoria: "Papelería" },
    { clave: "44103103", descripcion: "Tóner para impresora", cantidad: 1, importe: 2500, categoria: "Papelería" },
  ],
  subtotal: 4000,
  impuestos: [{ etiqueta: "IVA 16%", importe: 640 }],
  total: 4640,
  estadoSat: "vigente",
  fuente: "xml",
};

const COLORES = [
  ["bg-bg", "bg"], ["bg-surface", "surface"], ["bg-surface-muted", "surface-muted"], ["bg-surface-hover", "surface-hover"],
  ["bg-paper", "paper"], ["bg-accent", "accent"], ["bg-accent-hover", "accent-hover"], ["bg-accent-soft", "accent-soft"],
  ["bg-success-soft", "success-soft"], ["bg-warn-soft", "warn-soft"], ["bg-warn-tint", "warn-tint"], ["bg-danger-soft", "danger-soft"],
  ["bg-danger", "danger"], ["bg-info-soft", "info-soft"], ["bg-info", "info"], ["bg-neutral-soft", "neutral-soft"],
  ["bg-border", "border"], ["bg-border-strong", "border-strong"],
];

function Bloque({ titulo, archivo, children }: { titulo: string; archivo: string; children: ReactNode }) {
  return (
    <Tarjeta titulo={titulo} descripcion={<span className="font-mono text-small">{archivo}</span>}>
      {children}
    </Tarjeta>
  );
}

export default function GuiaDisenoPage() {
  return (
    <AppShell active="/guia-diseno">
      <EncabezadoPagina
        migas={[{ etiqueta: "Inicio", href: "/dashboard" }, { etiqueta: "Guía de diseño" }]}
        titulo="Guía de diseño"
        descripcion="Todos los componentes del sistema con datos de ejemplo. Úsala para ver cómo se ve cada pieza antes de armar una pantalla."
        acciones={<BotonEnlace href="/dashboard" variante="secundario">Volver al tablero</BotonEnlace>}
      >
        <Insignia tono="info">Encabezado de página: migas, título, una frase y la acción principal</Insignia>
      </EncabezadoPagina>

      <RecorridoProceso actual="revisar" />

      <Bloque titulo="Colores y tipografía" archivo="src/app/globals.css">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
          {COLORES.map(([clase, nombre]) => (
            <div key={nombre} className="flex flex-col gap-1">
              <span className={`h-12 rounded-control border border-border ${clase}`} />
              <span className="font-mono text-micro text-text-muted">{nombre}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-display font-bold">text-display · Título de página</span>
          <span className="text-title font-semibold">text-title · Título de paso o de hoja</span>
          <span className="text-subtitle font-semibold">text-subtitle · Título de tarjeta</span>
          <span className="text-body">text-body · Texto de tablas y párrafos</span>
          <span className="text-sm text-text-muted">text-sm · Descripciones y ayudas</span>
          <span className="text-small text-text-muted">text-small · Insignias y notas</span>
          <span className="text-micro text-text-muted">text-micro · Sobretítulos</span>
          <span className="font-mono text-sm tabular-nums">font-mono tabular-nums · $4,640.00 · PDE150101XY2</span>
        </div>
      </Bloque>

      <Bloque titulo="Botones" archivo="src/components/ui/Boton.tsx">
        <div className="flex flex-wrap items-center gap-2">
          <Boton icono={<IconoMas size={16} />}>Primario</Boton>
          <Boton variante="secundario">Secundario</Boton>
          <Boton variante="sutil">Sutil</Boton>
          <Boton variante="peligro">Peligro</Boton>
          <Boton variante="peligro-sutil">Peligro sutil</Boton>
          <Boton disabled>Deshabilitado</Boton>
          <Boton cargando textoCargando="Guardando…">Guardar</Boton>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Boton tamano="sm">Chico (40 px)</Boton>
          <Boton tamano="md">Mediano (44 px)</Boton>
          <Boton tamano="lg">Grande (48 px)</Boton>
          <BotonEnlace href="/guia-diseno" variante="secundario" icono={<IconoDescargar size={16} />}>
            Enlace con aspecto de botón
          </BotonEnlace>
        </div>
      </Bloque>

      <Bloque titulo="Insignias de estado" archivo="src/components/ui/Insignia.tsx">
        <div className="flex flex-wrap gap-2">
          <Insignia tono="exito">Éxito</Insignia>
          <Insignia tono="aviso">Aviso</Insignia>
          <Insignia tono="error">Error</Insignia>
          <Insignia tono="info">Información</Insignia>
          <Insignia tono="neutro">Neutro</Insignia>
          <Badge variant="success">Badge anterior</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {["por_confirmar", "por_revisar", "clasificado", "excluido"].map((e) => (
            <InsigniaEstado key={e} tipo="revision" estado={e} />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {["recibido", "leyendo", "por_revisar", "clasificado", "error", "sin_cliente"].map((e) => (
            <InsigniaEstado key={e} tipo="archivo" estado={e} />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {["vigente", "cancelada", "no_encontrada", null].map((e) => (
            <InsigniaEstado key={e ?? "nada"} tipo="sat" estado={e} />
          ))}
          <InsigniaEstado tipo="periodo" estado="abierto" />
          <InsigniaEstado tipo="periodo" estado="cerrado" />
        </div>
      </Bloque>

      <Bloque titulo="Tarjetas de cifra" archivo="src/components/ui/Tarjeta.tsx">
        <RejillaCifras etiqueta="Cifras de ejemplo">
          <TarjetaCifra etiqueta="Por revisar" valor={12} tono="aviso" nota="Apruébalas en la bandeja" href="/guia-diseno" />
          <TarjetaCifra etiqueta="Con error" valor={2} tono="error" nota="No se pudieron leer" />
          <TarjetaCifra etiqueta="Aprobadas" valor={38} tono="exito" nota="Ya entran al resumen" />
          <TarjetaCifra etiqueta="Clientes" valor={7} nota="Activos" icono={<IconoCarpeta size={16} />} />
        </RejillaCifras>
      </Bloque>

      <Bloque titulo="Avisos y resultados" archivo="src/components/ui/Aviso.tsx · Toast.tsx">
        <Aviso tono="info" titulo="Información">Explica una regla o lo que va a pasar.</Aviso>
        <Aviso tono="exito" titulo="Éxito">Se asignó «Papelería» a 3 claves.</Aviso>
        <Aviso
          tono="aviso"
          titulo="Quedan 4 facturas por revisar en octubre"
          accion={<BotonEnlace href="/guia-diseno" tamano="sm" variante="secundario">Ver en la bandeja</BotonEnlace>}
        >
          No se puede cerrar el periodo hasta aprobarlas o rechazarlas.
        </Aviso>
        <Aviso tono="error" titulo="No se pudo leer el archivo">El XML está incompleto. Pide de nuevo la factura al proveedor.</Aviso>
        <BandaResultado ok="Banda de resultado: se guardaron los cambios." />
        <DemoAvisosBreves />
      </Bloque>

      <Bloque titulo="Formularios y ayudas" archivo="src/components/ui/Campo.tsx · Ayuda.tsx">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <CampoTexto
            id="demo-rfc"
            etiqueta="RFC"
            extra={<AyudaTermino termino="rfc" />}
            ayuda="12 o 13 caracteres, sin espacios."
            placeholder="AAA010101AAA"
            className="font-mono uppercase"
          />
          <CampoTexto id="demo-error" etiqueta="Razón social" defaultValue="" error="Escribe la razón social del cliente." />
          <CampoSeleccion id="demo-select" etiqueta="Categoría" defaultValue="">
            <option value="" disabled>Elige una categoría</option>
            <option>Papelería</option>
            <option>Renta</option>
          </CampoSeleccion>
          <CampoArea id="demo-area" etiqueta="Motivo del rechazo" opcional ayuda="Se guarda en la bitácora." />
        </div>
        <Casilla etiqueta="Deducible por defecto" ayuda="Se puede cambiar en cada factura." defaultChecked />
        <p className="m-0 flex flex-wrap items-center gap-1 text-sm">
          Método de pago: <span className="font-mono">PPD</span> <AyudaTermino termino="ppd" /> · IVA acreditable{" "}
          <AyudaTermino termino="ivaAcreditable" /> ·{" "}
          <Ayuda titulo="Ayuda con texto propio" etiqueta="¿Qué es esto?">
            Una explicación corta escrita para este lugar.
          </Ayuda>
        </p>
      </Bloque>

      <Bloque titulo="Tabla" archivo="src/components/ui/Tabla.tsx">
        <div className="-mx-5 -mb-5 border-t border-border">
          <Tabla etiqueta="Ejemplo de tabla" minAncho={620} maxAlto={240}>
            <thead>
              <tr>
                <Th>Emisor</Th>
                <Th>RFC</Th>
                <Th alinear="derecha">Total</Th>
                <Th>Estado</Th>
                <ThAcciones />
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Fila key={n} seleccionada={n === 2}>
                  <Td className="font-semibold">Proveedor de ejemplo {n}</Td>
                  <Td mono>PDE15010{n}XY2</Td>
                  <Td alinear="derecha" numero>${(n * 1160).toLocaleString("es-MX")}.00</Td>
                  <Td><InsigniaEstado tipo="revision" estado={n % 2 ? "por_revisar" : "clasificado"} /></Td>
                  <Td alinear="derecha"><Boton variante="sutil" tamano="sm">Ver</Boton></Td>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        </div>
      </Bloque>

      <Tarjeta titulo="Tabla cargando y estado vacío" descripcion={<span className="font-mono text-small">Tabla.tsx · Pagina.tsx</span>} relleno={false}>
        <Tabla etiqueta="Tabla cargando" minAncho={480}>
          <thead>
            <tr>
              <Th>Archivo</Th>
              <Th>Recibido</Th>
              <Th>Estado</Th>
            </tr>
          </thead>
          <TablaCargando columnas={3} filas={3} />
        </Tabla>
        <div className="border-t border-border">
          <EstadoVacio
            icono={<IconoSubir size={22} />}
            titulo="Aún no hay archivos de este cliente"
            descripcion="Sube sus facturas en XML, PDF o foto. También puedes mandarle un enlace para que las suba él."
            accion={<Boton icono={<IconoSubir size={16} />}>Subir facturas</Boton>}
          />
        </div>
        <div className="flex flex-col gap-2 border-t border-border p-5">
          <Esqueleto className="h-4 w-1/2" />
          <Esqueleto className="h-4 w-4/5" />
        </div>
      </Tarjeta>

      <Bloque titulo="Pestañas, pasos y diálogos" archivo="src/components/ui/Pestanas.tsx · Pasos.tsx · Dialogo.tsx · DialogoAviso.tsx">
        <PestanasEnlace
          etiqueta="Pestañas con enlace"
          pestanas={[
            { href: "/guia-diseno", etiqueta: "Archivos", activa: true, cuenta: 24 },
            { href: "/guia-diseno?vista=periodos", etiqueta: "Periodos", activa: false, cuenta: 6 },
          ]}
        />
        <DemoPestanas />
        <IndicadorPasos pasos={[{ id: "a", titulo: "Elegir" }, { id: "b", titulo: "Revisar" }, { id: "c", titulo: "Resultado" }]} actual={1} />
        <DemoDialogo />
        <DemoDialogoAviso />
      </Bloque>

      <DemoAsistente />

      <Bloque titulo="Vista de factura" archivo="src/components/ui/VistaFactura.tsx">
        <div className="flex flex-wrap items-start gap-5">
          <VistaFactura factura={FACTURA} />
          <div className="flex flex-wrap gap-3">
            <VistaFactura factura={FACTURA} tamano="miniatura" />
            <VistaFactura factura={{ ...FACTURA, estadoSat: "cancelada", emisor: { nombre: "Servicios Cancelados SA", rfc: "SCA010101AAA" } }} tamano="miniatura" />
            <VistaFactura factura={{ ...FACTURA, estadoSat: null, fuente: "pdf" }} tamano="miniatura" />
          </div>
        </div>
      </Bloque>

      <Bloque titulo="Archivos en listados" archivo="src/components/ui/TarjetaArchivo.tsx">
        <ul className="m-0 -mx-5 flex list-none flex-col divide-y divide-border-row border-y border-border p-0">
          <li>
            <TarjetaArchivo
              nombre="A-1042.xml"
              tipo="xml"
              estado="clasificado"
              detalle="Papelería Demo SA de CV → Consultores Ejemplo SC · $4,640.00 · 7 oct 2026"
              href="/guia-diseno"
              acciones={<Boton variante="sutil" tamano="sm">Ver</Boton>}
            />
          </li>
          <li>
            <TarjetaArchivo nombre="escaneo-renta.pdf" tipo="pdf" estado="error" aviso="No se pudo leer el total. Vuelve a subirlo con mejor calidad." />
          </li>
          <li>
            <TarjetaArchivo
              nombre="A-1042.xml"
              estado="por_revisar"
              detalle="Con miniatura de la factura en lugar del ícono"
              miniatura={<VistaFactura factura={FACTURA} tamano="miniatura" />}
            />
          </li>
        </ul>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          <TarjetaArchivo variante="tarjeta" nombre="foto-ticket.jpg" estado="leyendo" detalle="Recibido hace un momento" />
          <TarjetaArchivo variante="tarjeta" nombre="octubre.zip" estado="recibido" detalle="14 archivos dentro" />
        </div>
      </Bloque>

      <Bloque titulo="Vista previa del archivo original" archivo="src/components/ui/VistaPreviaArchivo.tsx">
        <DemoVistasPrevias />
      </Bloque>

      <SiguientePaso
        texto="Revisa las 12 facturas pendientes"
        detalle="Así se ve el aviso «Siguiente paso» al final de una pantalla."
        href="/guia-diseno"
        etiqueta="Ir a la bandeja"
      />
      <SiguientePaso listo texto="No hay nada pendiente en este periodo" />
    </AppShell>
  );
}
