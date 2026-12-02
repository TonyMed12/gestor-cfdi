import type { ComponentType } from "react";
import {
  IconoAjustes, IconoBandejaEntrada, IconoBasura, IconoBitacora, IconoCarpeta, IconoClave, IconoErrorCirculo,
  IconoEscudo, IconoEtiqueta, IconoRegla, IconoResumen, IconoRevisar, IconoTablero, IconoUsuarios, type PropsIcono,
} from "@/components/Iconos";

// Menú principal, declarado como datos. Para agregar una pantalla: una entrada en el grupo que le toca.
// El menú solo muestra u oculta enlaces; cada página y cada acción vuelven a comprobar el rol en el servidor.

export type Rol = "administrador" | "contador" | "auxiliar" | "cliente";

export type EnlaceMenu = {
  // Ruta de la pantalla. Queda marcada cuando es la URL actual (o una página hija) o cuando coincide
  // con el `active` que la página pasa a <AppShell>.
  href: string;
  etiqueta: string;
  icono: ComponentType<PropsIcono>;
  roles?: Rol[]; // quién lo ve; sin valor = todo el personal del despacho (PERSONAL)
  contador?: "pendientes"; // muestra el número de facturas por revisar
};

export type GrupoMenu = { titulo: string; enlaces: EnlaceMenu[] };

// Personal del despacho. El rol «cliente» (portal) solo ve los enlaces que lo nombran en `roles`.
export const PERSONAL: Rol[] = ["administrador", "contador", "auxiliar"];
const ADMIN: Rol[] = ["administrador"];

// Los grupos siguen las etapas del flujo: Recibir → Revisar → Resumir y cerrar; después catálogos y administración.
export const MENU: GrupoMenu[] = [
  {
    titulo: "Inicio",
    enlaces: [{ href: "/dashboard", etiqueta: "Tablero", icono: IconoTablero }],
  },
  {
    // Portal del cliente: lo único que ve el rol «cliente». El personal no entra a /portal.
    titulo: "Mi portal",
    enlaces: [{ href: "/portal", etiqueta: "Mis facturas", icono: IconoCarpeta, roles: ["cliente"] }],
  },
  {
    titulo: "1. Recibir",
    enlaces: [
      { href: "/entrada", etiqueta: "Bandeja de entrada", icono: IconoBandejaEntrada },
      { href: "/clientes", etiqueta: "Clientes y archivos", icono: IconoCarpeta },
    ],
  },
  {
    titulo: "2. Revisar",
    enlaces: [{ href: "/bandeja", etiqueta: "Bandeja de revisión", icono: IconoRevisar, contador: "pendientes" }],
  },
  {
    titulo: "3. Resumir y cerrar",
    enlaces: [{ href: "/resumen", etiqueta: "Resúmenes por periodo", icono: IconoResumen }],
  },
  {
    titulo: "Clasificación",
    enlaces: [
      { href: "/categorias", etiqueta: "Categorías", icono: IconoEtiqueta },
      { href: "/claves", etiqueta: "Claves del SAT", icono: IconoClave },
      { href: "/reglas", etiqueta: "Reglas por emisor", icono: IconoRegla },
    ],
  },
  {
    titulo: "Administración",
    enlaces: [
      { href: "/usuarios", etiqueta: "Usuarios", icono: IconoUsuarios, roles: ADMIN },
      { href: "/usuarios/rechazados", etiqueta: "Archivos rechazados", icono: IconoErrorCirculo, roles: ADMIN },
      { href: "/clientes/eliminados", etiqueta: "Clientes eliminados", icono: IconoBasura, roles: ADMIN },
      { href: "/arco", etiqueta: "Solicitudes ARCO", icono: IconoEscudo, roles: ADMIN },
      { href: "/bitacora", etiqueta: "Bitácora", icono: IconoBitacora, roles: ADMIN },
      { href: "/configuracion", etiqueta: "Configuración", icono: IconoAjustes, roles: ADMIN },
    ],
  },
];

// Enlaces del pie del menú, junto al nombre de la persona. /verificacion es para todos los roles;
// /privacidad es pública (también se enlaza desde el inicio de sesión).
export const PIE_MENU = {
  verificacion: { href: "/verificacion", etiqueta: "Verificación en dos pasos" },
  privacidad: { href: "/privacidad", etiqueta: "Aviso de privacidad" },
};

// Página de inicio de cada rol (a dónde lleva el logo).
export const inicioDe = (rol: string | undefined) => (rol === "cliente" ? "/portal" : "/dashboard");

// Grupos y enlaces que ve un rol. Los grupos que quedan vacíos no se muestran.
export function menuPara(rol: string | undefined): GrupoMenu[] {
  return MENU.map((g) => ({
    ...g,
    enlaces: g.enlaces.filter((e) => (e.roles ?? PERSONAL).includes(rol as Rol)),
  })).filter((g) => g.enlaces.length > 0);
}

// De los enlaces visibles, cuál queda marcado: el más específico que contenga la URL actual
// (/clientes/eliminados gana a /clientes); si ninguno la contiene, el que la página indicó en `active`
// (la pantalla de revisión marca «Bandeja de revisión»).
export function enlaceActivo(grupos: GrupoMenu[], ruta: string, active: string): string {
  const candidatos = grupos
    .flatMap((g) => g.enlaces.map((e) => e.href))
    .filter((href) => ruta === href || ruta.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length);
  return candidatos[0] ?? active;
}
