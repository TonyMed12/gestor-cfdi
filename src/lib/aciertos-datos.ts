// T22: lectura de las facturas aprobadas para medir aciertos. RLS limita a lo que puede ver la persona.
import { getAutomaticas } from "./automaticas-datos";
import { medirAciertos, type Aprobada, type FilaAciertos } from "./aciertos";
import { elegirCategoria } from "./categorias-por-defecto";
import { seClasifica } from "./clasificacion/naturaleza";
import { mapaClaveCategoria, mapaReglasEmisor, origenDeFactura } from "./datos";
import { getReglasPropias } from "./reglas-propias-datos";
import { mesDeFecha } from "./formato";
import { REGLAS_BASE } from "./reglas-base-claves";
import { supabaseServidor } from "./supabase-servidor";

type Fila = {
  id: string; cliente_id: string; tipo_comprobante: string; relacion: "emitida" | "recibida"; rfc_emisor: string; rfc_receptor: string; emitido_en: string; uso_cfdi: string;
  concepto: { id: string; clave_prod_serv: string; descripcion: string }[];
};

// Si algo falla devuelve una lista vacía: es un dato informativo y no debe impedir abrir la página.
export async function getAciertos(filtro: { clienteId?: string; mes?: string } = {}): Promise<FilaAciertos[]> {
  try {
    const supabase = await supabaseServidor();
    const facturas: Fila[] = [];
    for (let desde = 0; ; desde += 1000) {
      let c = supabase.from("factura")
        .select("id, cliente_id, tipo_comprobante, relacion, rfc_emisor, rfc_receptor, emitido_en, uso_cfdi, concepto(id, clave_prod_serv, descripcion)")
        .eq("estado_revision", "clasificado");
      if (filtro.clienteId) c = c.eq("cliente_id", filtro.clienteId);
      const { data, error } = await c.order("id").range(desde, desde + 999);
      if (error) throw new Error(error.message);
      facturas.push(...((data ?? []) as unknown as Fila[]));
      if ((data ?? []).length < 1000) break;
    }
    // O-17: se mide lo que aprobó una persona; las aprobadas automáticamente no cuentan. Los pagos y traslados no se
    // clasifican: no cuentan como aciertos ni como errores.
    const solas = new Set((await getAutomaticas({ clienteId: filtro.clienteId, limite: 1000 })).facturas.map((f) => f.id));
    const delMes = facturas.filter((f) => seClasifica(f.tipo_comprobante) && !solas.has(f.id) && (!filtro.mes || mesDeFecha(f.emitido_en) === filtro.mes));
    const ids = delMes.flatMap((f) => f.concepto.map((c) => c.id));
    const corregidos = new Set<string>();
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await supabase.from("clasificacion_historial").select("concepto_id").in("concepto_id", ids.slice(i, i + 150));
      if (error) throw new Error(error.message);
      for (const h of data ?? []) corregidos.add(h.concepto_id as string);
    }
    const [porClave, porEmisor, propias] = await Promise.all([mapaClaveCategoria(), mapaReglasEmisor(), getReglasPropias()]);
    return medirAciertos(delMes.map((f): Aprobada => {
      const deEmisor = porEmisor.get(f.relacion === "recibida" ? f.rfc_emisor : f.rfc_receptor);
      const origenes = f.concepto.map((c) => elegirCategoria({
        reglas: propias,
        clave: c.clave_prod_serv, descripcion: c.descripcion, usoCfdi: f.uso_cfdi, relacion: f.relacion, tipoComprobante: f.tipo_comprobante, manual: porClave.get(c.clave_prod_serv), deEmisor, base: (propias.base ?? REGLAS_BASE)[c.clave_prod_serv],
      }).origen);
      return {
        clienteId: f.cliente_id, mes: mesDeFecha(f.emitido_en), origen: origenDeFactura(new Set(origenes)) ?? "sin",
        corregida: f.concepto.some((c) => corregidos.has(c.id)),
      };
    }));
  } catch (e) {
    console.error("Aciertos:", e instanceof Error ? e.message : e);
    return [];
  }
}
