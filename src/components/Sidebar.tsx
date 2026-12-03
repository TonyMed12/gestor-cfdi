"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BotonSalir } from "./BotonSalir";
import { useDatosMenu } from "./datos-menu";
import { GuiaBienvenida } from "./GuiaBienvenida";
import { EVENTO_ABRIR_BIENVENIDA, marcarGuiaVista, useGuiaPrimeraVez } from "./guia-primera-vez";
import { IconoAyuda, IconoCerrar, IconoEscudo, IconoMenu } from "./Iconos";
import { Logo } from "./Logo";
import { clasesBoton } from "./ui/Boton";
import { enlaceActivo, inicioDe, menuPara, PIE_MENU } from "./menu";
import { NOMBRE_APP } from "@/lib/config";

const NOMBRE_ROL: Record<string, string> = {
  administrador: "Administrador",
  contador: "Contador",
  auxiliar: "Auxiliar",
  cliente: "Cliente",
};

const iniciales = (nombre: string) =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "·";

// Menú principal. En escritorio es una columna fija a la izquierda; en móvil, una barra superior con un botón
// que lo despliega. Los enlaces salen de la lista de menu.tsx según el rol; el contador de pendientes es real.
export function Sidebar({ active }: { active: string }) {
  const datos = useDatosMenu();
  const [abierto, setAbierto] = useState(false);
  const [guia, setGuia] = useState(false); // guía de bienvenida: sola la primera vez y desde el botón «Guía de uso»
  const abrirGuia = useCallback(() => setGuia(true), []);
  useGuiaPrimeraVez(datos, abrirGuia);
  // La página de ayuda puede volver a abrir la bienvenida.
  useEffect(() => {
    window.addEventListener(EVENTO_ABRIR_BIENVENIDA, abrirGuia);
    return () => window.removeEventListener(EVENTO_ABRIR_BIENVENIDA, abrirGuia);
  }, [abrirGuia]);
  // Sin rol conocido (persona sin fila en usuario, o sin red) se muestra el menú del auxiliar, el más corto.
  const grupos = datos ? menuPara(datos.rol || "auxiliar") : [];
  const pendientes = datos?.pendientes ?? 0;
  const ruta = usePathname();
  const marcado = enlaceActivo(grupos, ruta, active);
  const claseEnlace = (activo: boolean) =>
    `flex min-h-11 items-center gap-2.5 rounded-control px-2.5 text-body no-underline ${
      activo ? "bg-accent-soft font-semibold text-accent-soft-text" : "text-text-soft hover:bg-surface-hover hover:text-text"
    }`;

  return (
    <div className="flex w-full flex-col border-b border-border bg-surface md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0">
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-5 md:pt-5 md:pb-3">
        <Link href={inicioDe(datos?.rol)} className="flex min-h-10 items-center gap-2.5 text-text no-underline hover:text-text">
          <Logo />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-subtitle font-bold">{NOMBRE_APP}</span>
            {datos?.despacho && <span className="truncate text-small font-normal text-text-muted">{datos.despacho}</span>}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setAbierto((a) => !a)}
          aria-expanded={abierto}
          aria-controls="menu-principal"
          className={clasesBoton({ variante: "secundario", className: "md:hidden" })}
        >
          {abierto ? <IconoCerrar size={18} /> : <IconoMenu size={18} />}
          {abierto ? "Cerrar" : "Menú"}
          {!abierto && pendientes > 0 && (
            <span className="rounded-full bg-warn-soft px-2 py-0.5 text-micro font-semibold text-warn-text">
              {pendientes}
              <span className="sr-only"> por revisar</span>
            </span>
          )}
        </button>
      </div>

      <div
        id="menu-principal"
        className={`${abierto ? "flex" : "hidden"} min-h-0 flex-1 flex-col md:flex`}
      >
        <nav aria-label="Menú principal" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-3 pt-1 pb-4">
          {!datos && (
            <div role="status" className="flex flex-col gap-2 px-2 pt-2">
              <span className="sr-only">Cargando el menú…</span>
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} aria-hidden="true" className="block h-9 animate-pulse rounded-control bg-neutral-soft" />
              ))}
            </div>
          )}
          {grupos.map((g, i) => (
            <div key={g.titulo} className={`flex flex-col gap-0.5 ${i > 0 ? "border-t border-border pt-3.5" : ""}`}>
              <span className="flex items-center gap-2 px-2.5 pb-1.5 text-micro font-semibold tracking-wider text-accent-soft-text uppercase">
                <span aria-hidden="true" className="h-3.5 w-1 rounded-full bg-accent/60" />
                {g.titulo}
              </span>
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {g.enlaces.map((e) => {
                  const activo = e.href === marcado;
                  const Icono = e.icono;
                  const cuenta = e.contador === "pendientes" ? pendientes : 0;
                  return (
                    <li key={e.href}>
                      <Link
                        href={e.href}
                        aria-current={activo ? "page" : undefined}
                        className={claseEnlace(activo)}
                      >
                        <Icono size={18} />
                        <span className="flex-1">{e.etiqueta}</span>
                        {cuenta > 0 && (
                          <span className="rounded-full bg-warn-soft px-2 py-0.5 text-small font-semibold text-warn-text">
                            {cuenta}
                            <span className="sr-only"> por revisar</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-1 border-t border-border px-3 py-3">
          {datos && (datos.nombre || datos.rol) && (
            <div className="mb-1 flex items-center gap-2.5 rounded-card border border-accent/30 bg-accent-soft px-3 py-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-small font-semibold text-white"
              >
                {iniciales(datos.nombre)}
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-semibold text-accent-soft-text">{datos.nombre || "Sin nombre"}</span>
                <span className="truncate text-small text-text-soft">
                  <span className="sr-only">Rol: </span>
                  {NOMBRE_ROL[datos.rol] ?? "Sin rol asignado"}
                  {datos.despacho && ` · ${datos.despacho}`}
                </span>
              </span>
            </div>
          )}
          <Link
            href={PIE_MENU.verificacion.href}
            aria-current={ruta === PIE_MENU.verificacion.href ? "page" : undefined}
            className={claseEnlace(ruta === PIE_MENU.verificacion.href)}
          >
            <IconoEscudo size={18} />
            {PIE_MENU.verificacion.etiqueta}
          </Link>
          <Link href="/ayuda" aria-current={ruta === "/ayuda" ? "page" : undefined} className={claseEnlace(ruta === "/ayuda")}>
            <IconoAyuda size={18} />
            Ayuda
          </Link>
          <BotonSalir />
          <Link
            href={PIE_MENU.privacidad.href}
            className="inline-flex min-h-10 items-center px-2.5 text-small text-text-muted hover:text-text"
          >
            {PIE_MENU.privacidad.etiqueta}
          </Link>
        </div>
      </div>
      <GuiaBienvenida
        abierta={guia}
        alCerrar={() => {
          setGuia(false);
          void marcarGuiaVista(datos?.usuarioId ?? "");
        }}
        rol={datos?.rol ?? ""}
      />
    </div>
  );
}
