import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getAprobacionAutomatica, getLimiteEfectivo, getPoliticaConfirmacion, getResumenLista69b, getTopesDeAutomovil } from "@/lib/configuracion-datos";
import { topeDelPeriodo } from "@/lib/clasificacion/automoviles";
import { FormTopeAutomovil } from "./FormTopeAutomovil";
import { getPerfil } from "@/lib/datos";
import { fechaEnPalabras } from "@/lib/faltantes";
import { URL_LISTA_69B } from "@/lib/lista-69b";
import { FormAprobacionAuto } from "./FormAprobacionAuto";
import { FormConfianza } from "./FormConfianza";
import { FormLimiteEfectivo } from "./FormLimiteEfectivo";
import { FormLista69b } from "./FormLista69b";
import { FormRegimenes } from "./FormRegimenes";
import { getRegimenesDeClientes } from "@/lib/regimenes-datos";

export const metadata = { title: `Configuración · ${NOMBRE_APP}` };

// Configuración del despacho (I3, F3). Solo el administrador.
export default async function ConfiguracionPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  const [limite, lista, politica, automatica, regimenes, topes] = await Promise.all([
    getLimiteEfectivo(), getResumenLista69b(), getPoliticaConfirmacion(), getAprobacionAutomatica(), getRegimenesDeClientes(),
    getTopesDeAutomovil(),
  ]);
  const tope = topes ? topeDelPeriodo(topes) : undefined;

  return (
    <AppShell active="/configuracion">
      <EncabezadoPagina
        contexto={perfil.despacho}
        titulo="Configuración del despacho"
        descripcion="Ajustes de las alertas, la confirmación de lecturas y la aprobación automática. Cada cambio queda registrado en la bitácora."
      />

      <Tarjeta
        titulo="Alerta de pagos en efectivo"
        descripcion="Aviso cuando una factura recibida se pagó en efectivo por encima de una cantidad."
        acciones={
          <Ayuda titulo="Alerta de pagos en efectivo" etiqueta="¿Cómo funciona?" alinear="derecha">
            Una factura recibida pagada en efectivo (forma de pago 01) por más del límite aparece con una alerta en la
            bandeja y en la revisión, para que el contador la mire con cuidado.
          </Ayuda>
        }
      >
        <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-sm text-text-muted">
          Límite actual
          <strong className="font-mono text-title font-medium text-text tabular-nums">
            ${limite.toLocaleString("es-MX", { minimumFractionDigits: 2 })}
          </strong>
        </p>
        <FormLimiteEfectivo limite={limite} />
      </Tarjeta>

      <Tarjeta
        titulo="Confirmación automática de lecturas"
        descripcion="Para facturas leídas de un PDF o de una foto. Los XML no cambian."
      >
        <p className="m-0 text-sm text-text-muted">
          Apagada, toda lectura de PDF o foto queda &quot;Por confirmar&quot;. Encendida, se confirma sola cuando los datos clave
          llegan a la confianza mínima, no falta ningún campo y la imagen tiene buena calidad. Confirmar la lectura no
          aprueba la factura: la clasificación la sigue aprobando el contador.
        </p>
        <FormConfianza auto={politica.auto} umbral={politica.umbral} />
      </Tarjeta>

      <Tarjeta
        titulo="Aprobación automática de facturas"
        descripcion="Aprueba sin revisión individual las facturas de bajo riesgo. Apagada por omisión."
      >
        <p className="m-0 text-sm text-text-muted">
          Una factura se aprueba sola únicamente si cumple todo: es un XML de ingreso, está vigente ante el SAT, todas sus
          categorías vienen de una clave asignada a mano o de una regla por emisor, no tiene alertas (monto atípico,
          repetida, efectivo sobre el límite, lista 69-B, PPD sin complemento o falta de tipo de cambio), su periodo está
          abierto y no pasa del tope. Cada una queda en la bitácora y puede devolverse a revisión.
        </p>
        {automatica.disponible ? (
          <FormAprobacionAuto activa={automatica.activa} tope={automatica.tope} />
        ) : (
          <Aviso tono="aviso" titulo="Falta actualizar la base de datos">
            Esta opción necesita el script 56. Mientras no se ejecute, ninguna factura se aprueba sola.
          </Aviso>
        )}
        <BotonEnlace href="/bandeja/automaticas" variante="secundario">Ver las aprobadas automáticamente</BotonEnlace>
      </Tarjeta>

      <Tarjeta
        titulo="Topes de deducción de automóviles"
        descripcion="Limitan la parte deducible, y su IVA, de la compra y del arrendamiento de un automóvil. Sin valor capturado no se aplican. Por validar con el contador."
      >
        <p className="m-0 text-sm text-text-muted">
          La compra: conceptos de «Equipo de transporte» con clave de vehículo de pasajeros cuyo precio por unidad pase
          del tope. El arrendamiento: claves de alquiler de automóviles facturadas con la cantidad en días. Los periodos
          cerrados conservan los topes que tenían al cerrarse.
        </p>
        {topes ? (
          <FormTopeAutomovil monto={tope?.monto ?? null} renta={tope?.rentaDiaria ?? null} desde={tope?.desde ?? null} />
        ) : (
          <Aviso tono="aviso" titulo="Falta actualizar la base de datos">Esta opción necesita los scripts 72 y 73.</Aviso>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Régimen fiscal de los clientes"
        descripcion="Cambia la deducibilidad del resumen solo cuando se captura. Por validar con el contador."
      >
        {regimenes ? (
          <FormRegimenes clientes={regimenes} />
        ) : (
          <Aviso tono="aviso" titulo="Falta actualizar la base de datos">Esta opción necesita el script 67.</Aviso>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Lista 69-B del SAT"
        descripcion="Aviso cuando el emisor de una factura aparece en la lista de operaciones presuntamente inexistentes."
        acciones={<AyudaTermino termino="lista69b" etiqueta="¿Qué es la lista 69-B?" alinear="derecha" />}
      >
        {lista ? (
          <Aviso tono="exito" titulo={`Lista cargada: corte al ${fechaEnPalabras(lista.fechaLista)}`}>
            <span>
              {lista.contribuyentes.toLocaleString("es-MX")} contribuyentes · importada el{" "}
              {new Date(lista.importadaEn).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" })}
            </span>
          </Aviso>
        ) : (
          <Aviso tono="aviso" titulo="Aún no hay ninguna lista cargada">
            Mientras no se importe la lista, las facturas no muestran este aviso. Puede importarse con una de las dos opciones inferiores.
          </Aviso>
        )}
        <p className="m-0 text-sm text-text-muted">
          Si el emisor de una factura aparece en la lista (artículo 69-B del CFF), la factura muestra un aviso para
          revisarla, con su situación y la fecha de la lista. El aviso no es una acusación ni bloquea nada. El SAT
          actualiza la lista cada cierto tiempo: conviene importarla de nuevo cada mes. Al importar, la lista anterior
          se reemplaza.
        </p>
        <FormLista69b urlOficial={URL_LISTA_69B} />
      </Tarjeta>
    </AppShell>
  );
}
