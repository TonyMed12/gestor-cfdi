"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MOTIVO_MAXIMO } from "@/lib/cierre";
import { dinero, equivalenteEnPesos, nombreMes } from "@/lib/formato";
import { faltaTipoCambio, textoTipoCambio } from "@/lib/tipo-cambio";
import type { Factura } from "@/lib/types";
import { IconoLapiz } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoArea, CampoTexto } from "@/components/ui/Campo";
import { Insignia } from "@/components/ui/Insignia";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import { capturarTipoCambio } from "./acciones-tipo-cambio";

// L7: tipo de cambio de una factura en otra moneda, con su equivalente en pesos y la captura manual.
// En una factura en pesos (o sin moneda, como un complemento de pago) no muestra nada.
export function TipoCambioFactura({ factura, puedeDecidir }: { factura: Factura; puedeDecidir: boolean }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(factura.tipoCambio ? String(factura.tipoCambio) : "");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (factura.moneda === "MXN" || factura.moneda === "XXX") return null;
  const falta = faltaTipoCambio(factura.moneda, factura.tipoCambio);
  // En un periodo cerrado, cambiar el tipo de cambio de una factura aprobada mueve el resumen: pide motivo (D4).
  const pideMotivo = Boolean(factura.periodoCerrado) && factura.estadoRevision === "clasificado";

  async function guardar() {
    setError("");
    setEnviando(true);
    const r = await capturarTipoCambio(factura.id, valor, pideMotivo ? motivo : undefined);
    setEnviando(false);
    if (r.error) return setError(r.error);
    setEditando(false);
    setMotivo("");
    avisar("Se guardó el tipo de cambio. El cambio quedó en la bitácora.");
    router.refresh();
  }

  return (
    <Tarjeta
      titulo="Moneda y tipo de cambio"
      descripcion={`La factura está en ${factura.moneda}: para el resumen se convierte a pesos.`}
      acciones={<AyudaTermino termino="tipoCambio" etiqueta="¿Qué es?" alinear="derecha" />}
    >
      {falta ? (
        <Aviso tono="aviso" compacto titulo="Falta el tipo de cambio">
          Mientras no lo tenga, esta factura queda excluida del resumen del periodo.
          {!puedeDecidir && " Lo capturan el administrador o el contador."}
        </Aviso>
      ) : (
        <dl className="m-0 flex flex-col gap-2.5 text-body">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <dt className="text-text-muted">Tipo de cambio</dt>
            <dd className="m-0 flex flex-wrap items-center justify-end gap-2">
              <span className="font-mono font-medium tabular-nums">{textoTipoCambio(factura.tipoCambio as number)}</span>
              <Insignia tono="neutro" icono={false}>
                {factura.tipoCambioOrigen === "manual" ? "Capturado a mano" : "Del CFDI, a la fecha de la factura"}
              </Insignia>
            </dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border-row pt-2.5">
            <dt className="text-text-muted">Total en {factura.moneda}</dt>
            <dd className="m-0 font-mono tabular-nums">{dinero(String(factura.total), factura.moneda)}</dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border-row pt-2.5">
            <dt className="text-text-muted">Equivale en pesos a</dt>
            <dd className="m-0 font-mono font-semibold tabular-nums">
              {equivalenteEnPesos(factura.total, factura.moneda, factura.tipoCambio)}
            </dd>
          </div>
        </dl>
      )}

      {puedeDecidir && !editando && (
        <Boton
          variante={falta ? "primario" : "secundario"}
          tamano="sm"
          icono={<IconoLapiz size={16} />}
          onClick={() => setEditando(true)}
        >
          {falta ? "Capturar el tipo de cambio" : "Cambiar el tipo de cambio"}
        </Boton>
      )}

      {editando && (
        <form
          className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-4"
          onSubmit={(e) => {
            e.preventDefault();
            guardar();
          }}
        >
          <CampoTexto
            id="tipo-cambio"
            etiqueta={`Pesos por 1 ${factura.moneda}`}
            ayuda="El de la fecha de la factura, con punto decimal. Por ejemplo, 18.5032."
            error={error || undefined}
            type="text"
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="18.5032"
            autoComplete="off"
            className="font-mono"
            claseCampo="w-full sm:w-[240px]"
          />
          {pideMotivo && (
            <CampoArea
              id="motivo-tipo-cambio"
              etiqueta="Motivo del cambio"
              ayuda={`El periodo de ${nombreMes(factura.periodoCerrado ?? "")} está cerrado: el motivo queda en la bitácora.`}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={MOTIVO_MAXIMO}
              rows={2}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" tamano="sm" cargando={enviando} textoCargando="Guardando…">
              Guardar el tipo de cambio
            </Boton>
            <Boton
              variante="secundario"
              tamano="sm"
              disabled={enviando}
              onClick={() => {
                setEditando(false);
                setError("");
              }}
            >
              Cancelar
            </Boton>
          </div>
          <p className="m-0 text-small text-text-muted">El cambio queda en la bitácora con tu nombre.</p>
        </form>
      )}
    </Tarjeta>
  );
}

// C9: una factura PPD debe tener complemento de pago. Avisa si falta; si ya llegó, muestra lo pagado.
export function AvisoPagos({ factura }: { factura: Factura }) {
  const p = factura.pagos;
  if (!p) return null;
  if (p.parcialidades === 0) {
    return (
      <Aviso
        tono="aviso"
        titulo={
          <span className="inline-flex flex-wrap items-center gap-x-1">
            PPD sin complemento de pago
            <AyudaTermino termino="ppd" />
          </span>
        }
      >
        <p className="m-0">
          Esta factura se paga después o en parcialidades y en el repositorio de este cliente no hay ningún complemento
          de pago que la relacione. Pídeselo al cliente y súbelo: el aviso se quita solo cuando llegue.
        </p>
        <p className="m-0 flex flex-wrap items-center gap-x-1 text-text-muted">
          No impide aprobarla.
          <AyudaTermino termino="complementoPago" etiqueta="¿Qué es un complemento de pago?" />
        </p>
      </Aviso>
    );
  }
  const moneda = factura.moneda === "XXX" ? "MXN" : factura.moneda;
  return (
    <Aviso
      tono="info"
      titulo={
        <span className="inline-flex flex-wrap items-center gap-x-1">
          PPD con {p.parcialidades === 1 ? "1 complemento de pago" : `${p.parcialidades} pagos en complementos`}
          <AyudaTermino termino="ppd" />
        </span>
      }
      accion={
        p.complementos.length > 0 ? (
          <>
            {p.complementos.map((c, i) => (
              <BotonEnlace key={c.id} href={`/revision/${c.id}`} variante="secundario" tamano="sm">
                Ver complemento{p.complementos.length > 1 ? ` ${i + 1}` : ""}
              </BotonEnlace>
            ))}
          </>
        ) : undefined
      }
    >
      <p className="m-0">
        {p.pagado !== null && (
          <>
            Pagado: <span className="font-mono font-medium tabular-nums">{dinero(String(p.pagado), moneda)}</span>.{" "}
          </>
        )}
        {p.saldoInsoluto !== null && (
          <>
            Saldo por pagar:{" "}
            <span className="font-mono font-medium tabular-nums">{dinero(String(p.saldoInsoluto), moneda)}</span>.
          </>
        )}
      </p>
    </Aviso>
  );
}
