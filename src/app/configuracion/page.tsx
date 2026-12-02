import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { NOMBRE_APP } from "@/lib/config";
import { getLimiteEfectivo, getResumenLista69b } from "@/lib/configuracion-datos";
import { getPerfil } from "@/lib/datos";
import { fechaEnPalabras } from "@/lib/faltantes";
import { URL_LISTA_69B } from "@/lib/lista-69b";
import { FormLimiteEfectivo } from "./FormLimiteEfectivo";
import { FormLista69b } from "./FormLista69b";

export const metadata = { title: `Configuración · ${NOMBRE_APP}` };

// Configuración del despacho (I3, F3). Solo el administrador.
export default async function ConfiguracionPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  const [limite, lista] = await Promise.all([getLimiteEfectivo(), getResumenLista69b()]);

  return (
    <AppShell active="/configuracion">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 text-[30px] font-bold">Configuración del despacho</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Ajustes de las alertas que ve el contador al revisar facturas. Los cambios quedan en la bitácora.
        </p>
      </header>

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-lg font-semibold">Alerta de pagos en efectivo</h2>
          <p className="m-0 text-[15px] text-text-muted">
            Límite actual: <strong>${limite.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</strong>
          </p>
        </div>
        <FormLimiteEfectivo limite={limite} />
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-lg font-semibold">Lista 69-B del SAT</h2>
          <p className="m-0 text-[15px] text-text-muted">
            Contribuyentes con operaciones presuntamente inexistentes (artículo 69-B del CFF). Si el emisor de una
            factura aparece en la lista, la factura muestra un aviso para revisarla, con su situación y la fecha de la
            lista. El aviso no es una acusación ni bloquea nada.
          </p>
          <p className="m-0 text-[15px]">
            {lista ? (
              <>
                Lista cargada: <strong>corte al {fechaEnPalabras(lista.fechaLista)}</strong> ·{" "}
                {lista.contribuyentes.toLocaleString("es-MX")} contribuyentes · importada el{" "}
                {new Date(lista.importadaEn).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" })}
              </>
            ) : (
              <strong>Aún no hay ninguna lista cargada: las facturas no muestran este aviso.</strong>
            )}
          </p>
          <p className="m-0 text-[13px] text-text-muted">
            El SAT publica el archivo en <span className="break-all font-mono">{URL_LISTA_69B}</span> y lo actualiza
            cada cierto tiempo: conviene importarlo de nuevo cada mes. Al importar, la lista anterior se reemplaza.
          </p>
        </div>
        <FormLista69b />
      </section>
    </AppShell>
  );
}
