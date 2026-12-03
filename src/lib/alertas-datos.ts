// T17 (RF-35, RF-24, RF-48): qué facturas por revisar tienen alertas o un emisor en la lista 69-B. Lo usan el
// tablero (cifras) y la bandeja (filtro ?alerta=), para que los dos cuenten lo mismo.
import { detectarAnomalias, type FacturaAnalizable } from "./anomalias";
import { criterioParaLaBase, faltaLaFuncion } from "./bandeja-parametros";
import { getLimiteEfectivo } from "./configuracion-datos";
import { avisoLista69b } from "./lista-69b";
import { supabaseServidor } from "./supabase-servidor";

export type FacturaConAlerta = { id: string; clienteId: string };

type Fila = {
  id: string; cliente_id: string; uuid_fiscal: string; relacion: string; tipo_comprobante: string; rfc_emisor: string;
  rfc_receptor: string; total: string; moneda: string; emitido_en: string; forma_pago: string | null; estado_revision: string;
};

type Alertas = { anomalias: FacturaConAlerta[]; lista69b: FacturaConAlerta[] };

export async function getFacturasConAlerta(): Promise<Alertas> {
  const supabase = await supabaseServidor();
  // La base cuenta y entrega solo las que tienen alerta (supabase/51).
  const enLaBase = await supabase.rpc("alertas_pendientes", { p_criterio: criterioParaLaBase(await getLimiteEfectivo()) });
  if (!enLaBase.error) return enLaBase.data as Alertas;
  if (!faltaLaFuncion(enLaBase.error.code)) throw new Error(`No se pudieron revisar las alertas: ${enLaBase.error.message}`);
  // Solo las columnas que miran las reglas, de todas las facturas no excluidas, por tandas de 1000.
  const filas: Fila[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase
      .from("factura")
      .select("id, cliente_id, uuid_fiscal, relacion, tipo_comprobante, rfc_emisor, rfc_receptor, total, moneda, emitido_en, forma_pago, estado_revision")
      .neq("estado_revision", "excluido").order("id").range(desde, desde + 999);
    if (error) throw new Error(`No se pudieron revisar las alertas: ${error.message}`);
    filas.push(...((data ?? []) as unknown as Fila[]));
    if ((data ?? []).length < 1000) break;
  }
  const analizables = filas.map((f): FacturaAnalizable => ({
    id: f.id, clienteId: f.cliente_id, uuid: f.uuid_fiscal, relacion: f.relacion, tipoComprobante: f.tipo_comprobante,
    rfcEmisor: f.rfc_emisor, rfcReceptor: f.rfc_receptor, total: Number(f.total), moneda: f.moneda, fecha: f.emitido_en,
    formaPago: f.forma_pago,
  }));
  const porCliente = new Map<string, FacturaAnalizable[]>();
  for (const f of analizables) porCliente.set(f.clienteId, [...(porCliente.get(f.clienteId) ?? []), f]);

  const pendientes = new Set(filas.filter((f) => f.estado_revision === "por_revisar").map((f) => f.id));
  const porRevisar = analizables.filter((f) => pendientes.has(f.id));
  const limite = await getLimiteEfectivo();
  const anomalias = porRevisar.filter((f) => detectarAnomalias(f, porCliente.get(f.clienteId) ?? [], limite).length > 0);

  // Emisores de las recibidas que están en la lista 69-B y no han aclarado su situación.
  const recibidas = porRevisar.filter((f) => f.relacion === "recibida");
  const emisores = [...new Set(recibidas.map((f) => f.rfcEmisor.toUpperCase()))];
  const listados = new Set<string>();
  for (let i = 0; i < emisores.length; i += 150) {
    const { data, error } = await supabase
      .from("lista_69b").select("rfc, nombre, situacion, fecha_lista").in("rfc", emisores.slice(i, i + 150));
    if (error) break; // sin la lista cargada no hay nada que avisar
    for (const c of data ?? []) {
      if (!avisoLista69b({ rfc: c.rfc, nombre: c.nombre, situacion: c.situacion, fechaLista: c.fecha_lista }).aclarado) listados.add(c.rfc);
    }
  }
  const corta = (f: FacturaAnalizable) => ({ id: f.id, clienteId: f.clienteId });
  return {
    anomalias: anomalias.map(corta),
    lista69b: recibidas.filter((f) => listados.has(f.rfcEmisor.toUpperCase())).map(corta),
  };
}
