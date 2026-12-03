import Link from "next/link";
import type { ReactNode } from "react";
import { IconoCodigo, IconoDocumento, IconoImagen, IconoPaquete } from "@/components/Iconos";
import { InsigniaEstado } from "./Insignia";

// Tipo de archivo → etiqueta, color e ícono. El tipo se deduce de `tipo` (xml, pdf, imagen, zip)
// o, si no llega, de la extensión del nombre.
const TIPOS: Record<string, { etiqueta: string; clases: string }> = {
  xml: { etiqueta: "XML", clases: "bg-success-soft text-success-text" },
  pdf: { etiqueta: "PDF", clases: "bg-danger-soft text-danger-text" },
  imagen: { etiqueta: "IMG", clases: "bg-info-soft text-info-text" },
  zip: { etiqueta: "ZIP", clases: "bg-warn-soft text-warn-text" },
  otro: { etiqueta: "DOC", clases: "bg-neutral-soft text-neutral-text" },
};

export function tipoDeNombre(nombre: string): string {
  const ext = nombre.slice(nombre.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "xml" || ext === "pdf" || ext === "zip") return ext;
  if (ext === "jpg" || ext === "jpeg" || ext === "png") return "imagen";
  return "otro";
}

// Ícono cuadrado del tipo de archivo, con sus siglas (no depende solo del color).
export function IconoArchivo({ tipo, nombre, grande = false }: { tipo?: string; nombre?: string; grande?: boolean }) {
  const clave = tipo && TIPOS[tipo] ? tipo : nombre ? tipoDeNombre(nombre) : "otro";
  const t = TIPOS[clave];
  const tam = grande ? 22 : 16;
  const icono =
    clave === "xml" ? <IconoCodigo size={tam} />
    : clave === "imagen" ? <IconoImagen size={tam} />
    : clave === "zip" ? <IconoPaquete size={tam} />
    : <IconoDocumento size={tam} />;
  return (
    <span
      className={`flex shrink-0 flex-col items-center justify-center rounded-control ${t.clases} ${grande ? "h-14 w-14 gap-0.5" : "h-10 w-10"}`}
    >
      {icono}
      <span className={`font-mono leading-none font-medium ${grande ? "text-micro" : "text-[9px]"}`}>{t.etiqueta}</span>
    </span>
  );
}

// Archivo en un listado: ícono por tipo, nombre, un renglón de detalle, estado con insignia y acciones.
// "fila" para listas dentro de una tarjeta; "tarjeta" para rejillas (por ejemplo, lo recién subido).
export function TarjetaArchivo({
  nombre,
  tipo,
  estado,
  detalle,
  aviso,
  href,
  acciones,
  miniatura,
  variante = "fila",
}: {
  nombre: string;
  tipo?: string; // xml | pdf | imagen | zip; si falta se deduce del nombre
  estado?: string | null; // estado del archivo (recibido, leyendo, por_revisar, clasificado, error, sin_cliente)
  detalle?: ReactNode; // renglón secundario: emisor → receptor · total · fecha
  aviso?: ReactNode; // motivo del error o lo que falta, en texto
  href?: string; // si llega, el nombre es un enlace al detalle
  acciones?: ReactNode;
  miniatura?: ReactNode; // en lugar del ícono: <VistaFactura tamano="miniatura" />
  variante?: "fila" | "tarjeta";
}) {
  const titulo = href ? (
    <Link href={href} className="font-semibold break-all text-text hover:text-accent-hover">
      {nombre}
    </Link>
  ) : (
    <span className="font-semibold break-all">{nombre}</span>
  );

  if (variante === "tarjeta") {
    return (
      <div className="flex h-full flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
        <div className="flex items-start justify-between gap-3">
          {miniatura ?? <IconoArchivo tipo={tipo} nombre={nombre} grande />}
          {estado && <InsigniaEstado tipo="archivo" estado={estado} />}
        </div>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          {titulo}
          {detalle && <span className="text-small text-text-muted">{detalle}</span>}
          {aviso && <span className="text-small font-medium text-warn-text">{aviso}</span>}
        </div>
        {acciones && <div className="mt-auto flex flex-wrap gap-2">{acciones}</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      {miniatura ?? <IconoArchivo tipo={tipo} nombre={nombre} />}
      <div className="flex min-w-[180px] flex-1 flex-col gap-0.5 text-body">
        {titulo}
        {detalle && <span className="text-small text-text-muted">{detalle}</span>}
        {aviso && <span className="text-small font-medium text-warn-text">{aviso}</span>}
      </div>
      {estado && <InsigniaEstado tipo="archivo" estado={estado} />}
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}
