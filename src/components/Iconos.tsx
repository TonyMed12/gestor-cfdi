// Íconos de línea, con el mismo trazo redondeado que el logo. Toman el color del texto (currentColor).
// Son decorativos (aria-hidden): el texto que los acompaña es lo que se lee. Sin dependencias externas.
import type { ReactNode } from "react";

export type PropsIcono = { size?: number; className?: string };

function Trazo({ size = 18, className, children }: PropsIcono & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className ?? ""}`}
    >
      {children}
    </svg>
  );
}

export function IconoFiltro({ size = 18 }: { size?: number }) {
  return (
    <Trazo size={size}>
      <path d="M4 5h16l-6.2 7.4V18l-3.6 2v-7.6L4 5Z" />
    </Trazo>
  );
}

// Flecha hacia abajo (desplegar). Para "siguiente" usa IconoFlechaDerecha.
export function IconoFlecha({ size = 16, className }: PropsIcono) {
  return (
    <Trazo size={size} className={className}>
      <path d="m6 9 6 6 6-6" />
    </Trazo>
  );
}

export function IconoFlechaDerecha(p: PropsIcono) {
  return <Trazo {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Trazo>;
}

export function IconoFlechaIzquierda(p: PropsIcono) {
  return <Trazo {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Trazo>;
}

export function IconoChevronDerecha(p: PropsIcono) {
  return <Trazo {...p}><path d="m9 6 6 6-6 6" /></Trazo>;
}

// --- Menú ---

export function IconoTablero(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <rect x="3.5" y="3.5" width="7" height="9" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="1.5" />
    </Trazo>
  );
}

export function IconoBandejaEntrada(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 13 6.5 5h11L20 13v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18v-5Z" />
      <path d="M4 13h4.5l1 2.5h5l1-2.5H20" />
    </Trazo>
  );
}

export function IconoCarpeta(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4.2l2 2.5H19A1.5 1.5 0 0 1 20.5 9.5V17A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7Z" />
    </Trazo>
  );
}

export function IconoRevisar(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M10 6.5h10M10 12h10M10 17.5h10" />
      <path d="m3.5 6.5 1.3 1.3L7 5.5M3.5 12l1.3 1.3L7 11M3.5 17.5l1.3 1.3L7 16.5" />
    </Trazo>
  );
}

export function IconoResumen(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 20h16" />
      <path d="M7 16v-5M12 16V5M17 16V9" />
    </Trazo>
  );
}

export function IconoEtiqueta(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h6l8.4 8.4a1.5 1.5 0 0 1 0 2.1l-5.4 5.4a1.5 1.5 0 0 1-2.1 0L4 11.5v-6Z" />
      <path d="M8.5 8.5h.01" />
    </Trazo>
  );
}

export function IconoClave(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M9.5 4 8 20M16 4l-1.5 16M4.5 9h15M4 15h15" />
    </Trazo>
  );
}

export function IconoRegla(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M5 6.5h6M5 17.5h6" />
      <path d="M11 6.5c3 0 2.5 5.5 5.5 5.5H20M11 17.5c3 0 2.5-5.5 5.5-5.5" />
      <path d="m17.5 9.5 2.5 2.5-2.5 2.5" />
    </Trazo>
  );
}

export function IconoBitacora(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 12a8 8 0 1 0 2.6-5.9" />
      <path d="M4 4.5v4h4M12 8v4.5l3 1.8" />
    </Trazo>
  );
}

export function IconoUsuarios(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.5 19.5c.6-3.3 3.2-5 6.5-5s5.9 1.7 6.5 5" />
      <path d="M16 5.3a3.5 3.5 0 0 1 0 6.4M18.5 14.9c1.6.8 2.7 2.3 3 4.6" />
    </Trazo>
  );
}

export function IconoUsuario(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c.7-3.3 3.4-5 7-5s6.3 1.7 7 5" />
    </Trazo>
  );
}

export function IconoAjustes(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </Trazo>
  );
}

export function IconoEscudo(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M12 3.5 5 6v5.5c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-2.5Z" />
      <path d="m9 12 2.2 2.2L15.2 10" />
    </Trazo>
  );
}

export function IconoSalir(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M10 4.5H6A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h4" />
      <path d="M15.5 8 19.5 12l-4 4M19.5 12H9.5" />
    </Trazo>
  );
}

export function IconoMenu(p: PropsIcono) {
  return <Trazo {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Trazo>;
}

// --- Estados y acciones ---

export function IconoCerrar(p: PropsIcono) {
  return <Trazo {...p}><path d="m6 6 12 12M18 6 6 18" /></Trazo>;
}

export function IconoCheck(p: PropsIcono) {
  return <Trazo {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Trazo>;
}

export function IconoCheckCirculo(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.3 12.3 2.5 2.5 4.9-5.1" />
    </Trazo>
  );
}

export function IconoAlerta(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M12 4 3 19.5h18L12 4Z" />
      <path d="M12 10v4.5M12 17h.01" />
    </Trazo>
  );
}

export function IconoErrorCirculo(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </Trazo>
  );
}

export function IconoInfo(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8h.01" />
    </Trazo>
  );
}

export function IconoAyuda(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.9M12 16.6h.01" />
    </Trazo>
  );
}

export function IconoReloj(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Trazo>
  );
}

export function IconoCandado(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="1.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </Trazo>
  );
}

export function IconoPunto(p: PropsIcono) {
  return <Trazo {...p}><circle cx="12" cy="12" r="3.5" fill="currentColor" /></Trazo>;
}

export function IconoSubir(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9" />
      <path d="M4.5 15v3A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </Trazo>
  );
}

export function IconoDescargar(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5" />
      <path d="M4.5 15v3A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </Trazo>
  );
}

export function IconoAbrirExterno(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M13.5 4.5h6v6M19.5 4.5l-8 8" />
      <path d="M18 14v4A1.5 1.5 0 0 1 16.5 19.5H6A1.5 1.5 0 0 1 4.5 18V7.5A1.5 1.5 0 0 1 6 6h4" />
    </Trazo>
  );
}

export function IconoMas(p: PropsIcono) {
  return <Trazo {...p}><path d="M12 5v14M5 12h14" /></Trazo>;
}

export function IconoMenos(p: PropsIcono) {
  return <Trazo {...p}><path d="M5 12h14" /></Trazo>;
}

export function IconoBasura(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 11.6a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7" />
    </Trazo>
  );
}

export function IconoLapiz(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="m4.5 19.5.9-4.1L15.9 4.9a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.6 18.6l-4.1.9Z" />
    </Trazo>
  );
}

export function IconoBuscar(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </Trazo>
  );
}

export function IconoRecargar(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4.5v4h-4" />
    </Trazo>
  );
}

// Círculo de espera: se usa con la clase animate-spin.
export function IconoGirando({ size = 18, className }: PropsIcono) {
  return (
    <Trazo size={size} className={`animate-spin ${className ?? ""}`}>
      <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" />
    </Trazo>
  );
}

// --- Documentos ---

export function IconoDocumento(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M6.5 3.5h7l4.5 4.5v11A1.5 1.5 0 0 1 16.5 20.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z" />
      <path d="M13.5 3.5V8H18M8.5 12.5h7M8.5 16h5" />
    </Trazo>
  );
}

export function IconoImagen(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <rect x="3.5" y="5" width="17" height="14" rx="1.5" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4" />
    </Trazo>
  );
}

export function IconoCodigo(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="m8 8-4.5 4L8 16M16 8l4.5 4L16 16M13.5 5.5l-3 13" />
    </Trazo>
  );
}

export function IconoPaquete(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M12 3.5 4.5 7.5v9L12 20.5l7.5-4v-9L12 3.5Z" />
      <path d="M4.5 7.5 12 11.5l7.5-4M12 11.5v9" />
    </Trazo>
  );
}

export function IconoCalendario(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </Trazo>
  );
}

// Íconos de las categorías (IconoCategoria.tsx).
export function IconoSurtidor(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M5 20.5V5.5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 5.5v15M4 20.5h11" />
      <path d="M7.5 8h4M14 9.5l2.5 2V17a1.5 1.5 0 0 0 3 0V9l-2.5-2.5" />
    </Trazo>
  );
}

export function IconoMoneda(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.8s1 1.5 2.5 1.9 2.5.8 2.5 1.9-1.1 1.8-2.5 1.8c-1.1 0-2-.4-2.5-1.2M12 6.5V8m0 8v1.5" />
    </Trazo>
  );
}

export function IconoCasa(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20" />
    </Trazo>
  );
}

export function IconoRayo(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M13 3.5 6 13.5h5l-1 7 7-10h-5l1-7Z" />
    </Trazo>
  );
}

export function IconoMegafono(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M4 10v4h3l8 4.5v-13L7 10H4ZM18.5 9.5a4 4 0 0 1 0 5M7 14l1.2 5h2.3L9.5 15" />
    </Trazo>
  );
}

export function IconoMaletin(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2" />
      <path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 13h17" />
    </Trazo>
  );
}

export function IconoBolsa(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <path d="M5.5 8h13l-1 11.5h-11L5.5 8ZM9 10.5V7a3 3 0 0 1 6 0v3.5" />
    </Trazo>
  );
}

export function IconoComputadora(p: PropsIcono) {
  return (
    <Trazo {...p}>
      <rect x="3.5" y="5" width="17" height="11" rx="1.5" />
      <path d="M9 20h6M12 16v4" />
    </Trazo>
  );
}
