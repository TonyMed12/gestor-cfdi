// Faltantes (I1): lectura desde la base. Las reglas están en src/lib/faltantes.ts (sin dependencias, probadas).
// Todo se lee con la sesión de la persona: RLS limita a los clientes de su despacho.
import {
  faltantesDePdf, faltantesDePpd, faltantesDeRelacion, ordenarFaltantes,
  type Faltante, type FilaFacturaFaltante, type FilaRelacionFaltante,
} from "./faltantes";
import { getPpdSinComplemento } from "./datos-pagos";
import { supabaseServidor } from "./supabase-servidor";

type Supabase = Awaited<ReturnType<typeof supabaseServidor>>;

// PUNTO DE EXTENSIÓN: un detector lee lo que necesita y devuelve faltantes. Con `clienteId`, solo los de ese cliente;
// sin él, los de todos los clientes del despacho (para el tablero). Para agregar un criterio nuevo, escribe un
// detector y añádelo a DETECTORES: el tablero, la lista del cliente y el aviso (I2) lo toman solos.
export type DetectorFaltantes = {
  nombre: string;
  detectar: (supabase: Supabase, clienteId?: string) => Promise<Faltante[]>;
};

const COLUMNAS =
  "id, cliente_id, archivo_id, uuid_fiscal, relacion, tipo_comprobante, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, total, moneda, emitido_en, estado_revision";
const GRUPO = 150; // ids por consulta, para no armar direcciones demasiado largas

// a) Facturas leídas de PDF cuyo XML no ha llegado.
const pdfSinXml: DetectorFaltantes = {
  nombre: "pdf_sin_xml",
  async detectar(supabase, clienteId) {
    let consulta = supabase.from("factura").select(COLUMNAS).eq("fuente", "pdf").neq("estado_revision", "excluido");
    if (clienteId) consulta = consulta.eq("cliente_id", clienteId);
    const { data, error } = await consulta.order("emitido_en").limit(1000);
    if (error) throw new Error(error.message);
    return faltantesDePdf((data ?? []) as unknown as FilaFacturaFaltante[]);
  },
};

// b) CFDI relacionados (nota de crédito, sustitución…) cuyo original no está en el repositorio del cliente.
const relacionadoSinOriginal: DetectorFaltantes = {
  nombre: "relacionado_sin_original",
  async detectar(supabase, clienteId) {
    const { data: relaciones, error } = await supabase
      .from("factura_relacion").select("factura_id, tipo_relacion, uuid_relacionado, factura_relacionada_id")
      .is("factura_relacionada_id", null).limit(1000);
    if (error) throw new Error(error.message);
    if (!relaciones?.length) return [];

    // Las facturas que traen esas relaciones.
    const ids = [...new Set(relaciones.map((r) => r.factura_id as string))];
    const facturas = new Map<string, FilaFacturaFaltante>();
    for (let i = 0; i < ids.length; i += GRUPO) {
      let consulta = supabase.from("factura").select(COLUMNAS).in("id", ids.slice(i, i + GRUPO));
      if (clienteId) consulta = consulta.eq("cliente_id", clienteId);
      const { data, error: errorFacturas } = await consulta;
      if (errorFacturas) throw new Error(errorFacturas.message);
      for (const f of (data ?? []) as unknown as FilaFacturaFaltante[]) facturas.set(f.id, f);
    }
    const filas: FilaRelacionFaltante[] = relaciones.flatMap((r) => {
      const factura = facturas.get(r.factura_id as string);
      return factura ? [{ tipo_relacion: r.tipo_relacion, uuid_relacionado: r.uuid_relacionado, factura_relacionada_id: null, factura }] : [];
    });

    // El vínculo solo se llena al leer un XML: si el original llegó por otro camino (por ejemplo, leído de PDF) ya
    // está en el repositorio aunque no esté enlazado. Esas no son faltantes.
    const uuids = [...new Set(filas.flatMap((r) => [r.uuid_relacionado.toUpperCase(), r.uuid_relacionado.toLowerCase()]))];
    const presentes = new Set<string>();
    for (let i = 0; i < uuids.length; i += GRUPO) {
      const { data, error: errorPresentes } = await supabase
        .from("factura").select("cliente_id, uuid_fiscal").in("uuid_fiscal", uuids.slice(i, i + GRUPO));
      if (errorPresentes) throw new Error(errorPresentes.message);
      for (const f of data ?? []) presentes.add(`${f.cliente_id}|${String(f.uuid_fiscal).toUpperCase()}`);
    }
    return faltantesDeRelacion(filas.filter((r) => !presentes.has(`${r.factura.cliente_id}|${r.uuid_relacionado.toUpperCase()}`)));
  },
};

// c) Facturas PPD sin complemento de pago: las detecta el módulo de pagos (vista ppd_sin_complemento, script 30).
const ppdSinPago: DetectorFaltantes = {
  nombre: "ppd_sin_pago",
  async detectar(_supabase, clienteId) {
    return faltantesDePpd(await getPpdSinComplemento(clienteId ? { clienteId } : {}));
  },
};

export const DETECTORES: DetectorFaltantes[] = [pdfSinXml, relacionadoSinOriginal, ppdSinPago];

// Faltantes de un cliente o, sin cliente, de todo el despacho; de la factura más antigua a la más reciente.
// Si un detector falla (por ejemplo, falta ejecutar su script SQL), los demás siguen y el fallo queda en `fallos`
// para avisar en pantalla: es mejor una cuenta parcial con aviso que un tablero que no abre.
export async function getFaltantes(clienteId?: string): Promise<{ faltantes: Faltante[]; fallos: string[] }> {
  const supabase = await supabaseServidor();
  const resultados = await Promise.all(
    DETECTORES.map(async (d) => {
      try {
        return { faltantes: await d.detectar(supabase, clienteId), fallo: null };
      } catch (e) {
        console.error(`Faltantes (${d.nombre}):`, e instanceof Error ? e.message : e);
        return { faltantes: [] as Faltante[], fallo: d.nombre };
      }
    }),
  );
  return {
    faltantes: ordenarFaltantes(resultados.flatMap((r) => r.faltantes)),
    fallos: resultados.flatMap((r) => (r.fallo ? [r.fallo] : [])),
  };
}
