import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getLimiteEfectivo, getPoliticaConfirmacion, getResumenLista69b } from "@/lib/configuracion-datos";
import { getPerfil } from "@/lib/datos";
import { fechaEnPalabras } from "@/lib/faltantes";
import { URL_LISTA_69B } from "@/lib/lista-69b";
import { FormConfianza } from "./FormConfianza";
import { FormLimiteEfectivo } from "./FormLimiteEfectivo";
import { FormLista69b } from "./FormLista69b";

export const metadata = { title: `Configuración · ${NOMBRE_APP}` };

// Configuración del despacho (I3, F3). Solo el administrador.
export default async function ConfiguracionPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  const [limite, lista, politica] = await Promise.all([getLimiteEfectivo(), getResumenLista69b(), getPoliticaConfirmacion()]);

  return (
    <AppShell active="/configuracion">
      <EncabezadoPagina
        contexto={perfil.despacho}
        titulo="Configuración del despacho"
        descripcion="Ajustes de las alertas y de la confirmación de lecturas. Ninguna opción aprueba facturas; cada cambio queda registrado en la bitácora."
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
            Mientras no importes la lista, las facturas no muestran este aviso. Impórtala con una de las dos opciones de
            abajo.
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
