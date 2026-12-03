// Eliminar los datos de un cliente (D5, RF-50; L5, RNF-14): reglas de la confirmación y mensajes.
// Sin dependencias, para probarlo solo (pruebas/eliminacion.test.mjs). La base vuelve a revisar todo
// (public.eliminar_datos_cliente, supabase/39-eliminar-datos-y-retencion.sql): esto es para avisar antes y con claridad.

export const MOTIVO_MINIMO = 10; // caracteres; el mismo mínimo que pide la base
export const MOTIVO_MAXIMO = 500;
export const DIAS_VIGENCIA_EXPORTACION = 7; // la exportación previa vale este número de días

const limpiarRfc = (rfc: string) => rfc.trim().toUpperCase();

export type ConfirmacionEliminacion = {
  rfcEscrito: string;
  rfcCliente: string;
  aSolicitudDelCliente: boolean;
  motivo: string;
  facturasEnRetencion: number;
};

// Revisa la confirmación fuerte: el RFC escrito debe ser el del cliente y, si hay facturas en retención,
// hay que declarar que el borrado lo pide el cliente al terminar la relación, con su motivo.
export function revisarConfirmacion(
  c: ConfirmacionEliminacion,
): { ok: true; rfc: string; motivo: string | null } | { ok: false; error: string } {
  const rfc = limpiarRfc(c.rfcEscrito);
  if (!rfc) return { ok: false, error: "Para confirmar se requiere el RFC del cliente." };
  if (rfc !== limpiarRfc(c.rfcCliente)) return { ok: false, error: "El RFC escrito no coincide con el del cliente." };
  const motivo = c.motivo.trim();
  if (motivo.length > MOTIVO_MAXIMO) return { ok: false, error: `El motivo no puede pasar de ${MOTIVO_MAXIMO} caracteres.` };
  if (c.facturasEnRetencion > 0) {
    if (!c.aSolicitudDelCliente) {
      return {
        ok: false,
        error: `Hay ${c.facturasEnRetencion === 1 ? "1 factura" : `${c.facturasEnRetencion} facturas`} en retención de cinco años: solo se pueden borrar si el cliente lo pide al terminar la relación. Debe marcarse la declaración.`,
      };
    }
    if (motivo.length < MOTIVO_MINIMO) {
      return { ok: false, error: `Se requiere el motivo de la solicitud del cliente (mínimo ${MOTIVO_MINIMO} caracteres).` };
    }
  }
  return { ok: true, rfc, motivo: motivo || null };
}

// Mensajes de los errores de la base (supabase/39-eliminar-datos-y-retencion.sql).
const MENSAJES: Record<string, string> = {
  RT001: "Hay facturas en retención de cinco años: no se pueden borrar antes de tiempo.",
  RT002: "Hay facturas en retención de cinco años: debe declararse que el cliente pidió el borrado y escribirse el motivo (mínimo 10 caracteres).",
  ED001: "Solo el administrador puede eliminar los datos de un cliente.",
  ED002: "No se encontró ese cliente en el despacho.",
  ED003: "El RFC escrito no coincide con el del cliente.",
  ED004: "Antes de eliminar deben exportarse los datos del cliente. Se requiere descargar la exportación completa e intentar de nuevo.",
  ED005: "Llegaron archivos o hubo cambios después de la última exportación. Debe exportarse de nuevo antes de eliminar.",
  ED006: "Hay datos ligados al cliente que no se pueden borrar por esta vía. No se borró nada; debe avisarse a soporte.",
  PC001: "Una factura de un periodo cerrado bloqueó el borrado. No se borró nada; debe avisarse a soporte.",
  PC003: "Un periodo cerrado bloqueó el borrado. No se borró nada; debe avisarse a soporte.",
  BT001: "La bitácora bloqueó el borrado. No se borró nada; debe avisarse a soporte.",
  "42883": "No se pudieron eliminar los datos. Debe avisarse a quien administra la instalación: falta actualizar la base de datos.",
  PGRST202: "No se pudieron eliminar los datos. Debe avisarse a quien administra la instalación: falta actualizar la base de datos.",
};

export const mensajeErrorEliminacion = (error: { code?: string | null } | null | undefined): string =>
  MENSAJES[error?.code ?? ""] ?? "No se pudieron eliminar los datos. No se borró nada; es necesario intentarlo de nuevo.";

export type ConteosEliminacion = {
  archivos?: number; facturas?: number; conceptos?: number; periodos?: number;
  periodos_cerrados?: number; categorias?: number; reglas?: number;
};

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-MX")} ${n === 1 ? uno : varios}`;

// "12 facturas, 14 archivos, 3 periodos (1 cerrado)", para la pantalla y la bitácora.
export function describirConteos(c: ConteosEliminacion | null | undefined): string {
  if (!c) return "";
  const partes = [
    plural(c.facturas ?? 0, "factura", "facturas"),
    plural(c.archivos ?? 0, "archivo", "archivos"),
    `${plural(c.periodos ?? 0, "periodo", "periodos")}${c.periodos_cerrados ? ` (${plural(c.periodos_cerrados, "cerrado", "cerrados")})` : ""}`,
  ];
  if (c.categorias) partes.push(plural(c.categorias, "categoría propia", "categorías propias"));
  if (c.reglas) partes.push(plural(c.reglas, "regla", "reglas"));
  return partes.join(", ");
}

// ¿Sirve todavía una exportación hecha en `exportadoEn` para eliminar hoy? (La base usa la misma vigencia.)
export const exportacionVigente = (exportadoEn: string, ahora: Date = new Date()): boolean =>
  ahora.getTime() - new Date(exportadoEn).getTime() < DIAS_VIGENCIA_EXPORTACION * 86_400_000;
