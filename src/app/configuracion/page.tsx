import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { Tarjeta, TarjetaPlegable } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getLimiteEfectivo, getPoliticaConfirmacion, getResumenLista69b } from "@/lib/configuracion-datos";
import { getPerfil } from "@/lib/datos";
import { fechaEnPalabras } from "@/lib/faltantes";
import { URL_LISTA_69B } from "@/lib/lista-69b";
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
  const [limite, lista, politica, regimenes] = await Promise.all([
    getLimiteEfectivo(), getResumenLista69b(), getPoliticaConfirmacion(), getRegimenesDeClientes(),
  ]);

  return (
    <AppShell active="/configuracion">
      <EncabezadoPagina
        contexto={perfil.despacho}
        titulo="Configuración del despacho"
        descripcion="Ajustes de las alertas y la confirmación de lecturas. Cada cambio queda registrado en la bitácora."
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

      <TarjetaPlegable
        titulo="Confirmación automática de lecturas"
        descripcion="Para facturas leídas de un PDF o de una foto. Los XML no cambian."
      >
        <p className="m-0 text-sm text-text-muted">
          Apagada, toda lectura de PDF o foto queda &quot;Por confirmar&quot;. Encendida, se confirma sola cuando los datos clave
          llegan a la confianza mínima, no falta ningún campo y la imagen tiene buena calidad. Confirmar la lectura no
          aprueba la factura: la clasificación la sigue aprobando el contador.
        </p>
        <FormConfianza auto={politica.auto} umbral={politica.umbral} />
      </TarjetaPlegable>

      <TarjetaPlegable
        titulo="Régimen fiscal de los clientes"
        descripcion="Cambia la deducibilidad del resumen solo cuando se captura. Por validar con el contador."
      >
        {regimenes ? (
          <FormRegimenes clientes={regimenes} />
        ) : (
          <Aviso tono="aviso" titulo="Falta actualizar la base de datos">Esta opción necesita el script 67.</Aviso>
        )}
      </TarjetaPlegable>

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
          Si el emisor de una factura figura en el listado del artículo 69-B del Código Fiscal de la Federación, la
          factura muestra un aviso para su revisión, con la situación del contribuyente y la fecha del listado. El aviso
          es informativo: no constituye una acusación ni impide aprobar la factura. El SAT actualiza el listado
          periódicamente, por lo que se recomienda importarlo de nuevo cada mes; al hacerlo, el listado anterior se
          reemplaza.
        </p>
        <FormLista69b urlOficial={URL_LISTA_69B} />
      </Tarjeta>
    </AppShell>
  );
}
