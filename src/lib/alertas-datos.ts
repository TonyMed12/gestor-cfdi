// T17 (RF-35, RF-24, RF-48): qué facturas por revisar tienen alertas o un emisor en la lista 69-B. Lo usan el
// tablero (cifras) y la bandeja (filtro ?alerta=), para que los dos cuenten lo mismo.
import { detectarAnomalias, type FacturaAnalizable } from "./anomalias";
import { criterioParaLaBase, faltaLaFuncion } from "./bandeja-parametros";
import { getLimiteEfectivo } from "./configuracion-datos";
import { avisoLista69b } from "./lista-69b";
import { motivoDePrioridad } from "./prioridad";
import { supabaseServidor } from "./supabase-servidor";

export type FacturaConAlerta = { id: string; clienteId: string };

type Fila = {
  id: string; cliente_id: string; uuid_fiscal: string; relacion: string; tipo_comprobante: string; rfc_emisor: string;
  rfc_receptor: string; total: string; moneda: string; emitido_en: string; forma_pago: string | null; estado_revision: string;
};

// urgentes: id → motivo de las que suben a prioridad alta (B-06). Sin el script 59 la base no las entrega.
type Alertas = { anomalias: FacturaConAlerta[]; lista69b: FacturaConAlerta[]; urgentes?: Record<string, string> };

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
  const detectadas = new Map(porRevisar.map((f) => [f.id, detectarAnomalias(f, porCliente.get(f.clienteId) ?? [], limite)]));
  const anomalias = porRevisar.filter((f) => detectadas.get(f.id)!.length > 0);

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
  const enLista = recibidas.filter((f) => listados.has(f.rfcEmisor.toUpperCase()));
  const idsEnLista = new Set(enLista.map((f) => f.id));
  const urgentes: Record<string, string> = {};
  for (const f of porRevisar) {
    const tipos = new Set(detectadas.get(f.id)!.map((a) => a.tipo));
    const motivo = motivoDePrioridad({
      lista69b: idsEnLista.has(f.id), efectivo: tipos.has("efectivo"), atipico: tipos.has("monto_atipico"),
    });
    if (motivo) urgentes[f.id] = motivo;
  }
  return { anomalias: anomalias.map(corta), lista69b: enLista.map(corta), urgentes };
}
