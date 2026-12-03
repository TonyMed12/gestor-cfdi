"use client";

import { useEffect, useRef, useState } from "react";
import { Boton, clasesBoton } from "@/components/ui/Boton";
import { CampoSeleccion } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";
import type { ClienteOpcion } from "@/lib/datos-usuarios";
import { consecuenciasDeCambiarRol, NOMBRE_ROL, ROLES_USUARIO } from "@/lib/usuarios";
import {
  cambiarEstadoUsuario, cambiarRolUsuario, exigirDosPasos, restablecerContrasena, restablecerDosPasos,
} from "./acciones";

type Dialogo = "" | "contrasena" | "temporal" | "rol" | "desactivar" | "dos-pasos" | "quitar-app" | "exigirme";

// Menú "Acciones" de cada persona de la lista. Reúne lo que se puede hacer con su cuenta: cambiar el rol, darle una
// contraseña temporal, exigirle o no la verificación en dos pasos, quitarle su app de códigos y desactivarla.
// Cada acción pide confirmación antes de hacerse. En la propia cuenta solo aparece lo de dos pasos.
export function MenuUsuario({
  id, nombre, rol, activo, exigirDosPasos: exige, soyYo, clientes,
}: {
  id: string; nombre: string; rol: string; activo: boolean; exigirDosPasos: boolean; soyYo: boolean; clientes: ClienteOpcion[];
}) {
  const [menu, setMenu] = useState(false);
  const [dialogo, setDialogo] = useState<Dialogo>("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [temporal, setTemporal] = useState(""); // solo vive en esta pantalla
  const [nuevoRol, setNuevoRol] = useState(rol);
  const [cliente, setCliente] = useState("");
  const caja = useRef<HTMLDivElement>(null);
  // El panel se coloca con position: fixed para que la tabla (que se desplaza) no lo recorte; se cierra al desplazar.
  const [lugar, setLugar] = useState<{ derecha: number; arriba?: number; abajo?: number }>({ derecha: 0 });

  function alternarMenu() {
    if (!menu && caja.current) {
      const r = caja.current.getBoundingClientRect();
      const derecha = window.innerWidth - r.right;
      // Si no cabe debajo del botón (unos 280 px), se abre hacia arriba.
      setLugar(r.bottom + 280 > window.innerHeight ? { derecha, abajo: window.innerHeight - r.top + 4 } : { derecha, arriba: r.bottom + 4 });
    }
    setMenu((m) => !m);
  }

  // El menú se cierra al pulsar fuera de él o con Esc.
  useEffect(() => {
    if (!menu) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    const cerrarMenu = () => setMenu(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", cerrarMenu, true);
    window.addEventListener("resize", cerrarMenu);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", cerrarMenu, true);
      window.removeEventListener("resize", cerrarMenu);
    };
  }, [menu]);

  function abrir(d: Dialogo) {
    setMenu(false);
    setError("");
    setNuevoRol(rol);
    setCliente("");
    setDialogo(d);
  }
  const cerrar = () => {
    setDialogo("");
    setError("");
  };

  // Ejecuta una acción del servidor: si falla, el diálogo sigue abierto y muestra el motivo.
  async function hacer(accion: () => Promise<{ error?: string }>, aviso: string) {
    setError("");
    setEnviando(true);
    const r = await accion();
    setEnviando(false);
    if (r.error) return setError(r.error);
    cerrar();
    avisar(aviso);
  }

  async function restablecer() {
    setError("");
    setEnviando(true);
    const r = await restablecerContrasena(id);
    setEnviando(false);
    if (!r.contrasena) return setError(r.error ?? "No se pudo cambiar la contraseña.");
    setTemporal(r.contrasena);
    setDialogo("temporal");
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(temporal);
      avisar("Contraseña copiada.");
    } catch {
      avisar("No se pudo copiar. Puede seleccionarse y copiarse a mano.");
    }
  }

  const consecuencias = consecuenciasDeCambiarRol(rol, nuevoRol);
  const item = clasesBoton({ variante: "neutro", tamano: "sm", completo: true, inicio: true, ajustar: true });

  return (
    <div ref={caja} className="inline-block text-left">
      <Boton
        variante="secundario"
        tamano="sm"
        onClick={alternarMenu}
        aria-haspopup="menu"
        aria-expanded={menu}
        aria-label={`Acciones para ${nombre}`}
        iconoFinal={<span aria-hidden="true" className={`inline-block text-micro transition-transform duration-150 ${menu ? "rotate-180" : ""}`}>▾</span>}
      >
        Acciones
      </Boton>
      {menu && (
        <div
          role="menu"
          style={{ right: lugar.derecha, top: lugar.arriba, bottom: lugar.abajo }}
          className="fixed z-50 flex w-64 flex-col gap-0.5 rounded-card border border-border bg-surface p-1.5 shadow-pop"
        >
          {!soyYo && (
            <>
              <button type="button" role="menuitem" className={item} onClick={() => abrir("rol")}>Cambiar rol</button>
              <button type="button" role="menuitem" className={item} onClick={() => abrir("contrasena")}>Restablecer contraseña</button>
            </>
          )}
          <button
            type="button" role="menuitem" className={item}
            onClick={() => abrir(soyYo && !exige ? "exigirme" : "dos-pasos")}
          >
            {exige ? "Dejar los dos pasos opcionales" : "Exigir verificación en dos pasos"}
          </button>
          {!soyYo && (
            <>
              <button type="button" role="menuitem" className={item} onClick={() => abrir("quitar-app")}>
                Quitar su app de códigos
              </button>
              <div role="separator" className="my-1 h-px bg-border" />
              <button
                type="button" role="menuitem"
                className={activo ? clasesBoton({ variante: "peligro-sutil", tamano: "sm", completo: true, inicio: true }) : item}
                onClick={() => (activo ? abrir("desactivar") : void hacer(() => cambiarEstadoUsuario(id, true), `Se reactivó a ${nombre}: ya puede iniciar sesión.`))}
              >
                {activo ? "Desactivar acceso" : "Reactivar acceso"}
              </button>
            </>
          )}
        </div>
      )}

      <DialogoConfirmacion
        abierto={dialogo === "contrasena"}
        titulo={`¿Restablecer la contraseña de ${nombre}?`}
        textoConfirmar="Sí, restablecer"
        peligro
        cargando={enviando}
        error={dialogo === "contrasena" ? error || undefined : undefined}
        alConfirmar={() => void restablecer()}
        alCancelar={cerrar}
      >
        <p className="m-0">
          Su contraseña actual dejará de servir. Se mostrará una sola vez una contraseña temporal para entregarla.
        </p>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={dialogo === "temporal"}
        titulo={`Contraseña temporal de ${nombre}`}
        textoConfirmar="Copiar contraseña"
        textoCancelar="Ya la copié, cerrar"
        alConfirmar={() => void copiar()}
        alCancelar={() => { setTemporal(""); cerrar(); }}
      >
        <p className="m-0">Debe entregarse a la persona. No se volverá a mostrar.</p>
        <code className="select-all rounded-control border border-border bg-surface-muted px-4 py-3 text-center font-mono text-subtitle font-semibold tracking-wide break-all text-text">
          {temporal}
        </code>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={dialogo === "rol"}
        titulo={`Cambiar el rol de ${nombre}`}
        textoConfirmar="Sí, cambiar el rol"
        cargando={enviando}
        error={dialogo === "rol" ? error || undefined : undefined}
        alConfirmar={() => void hacer(() => cambiarRolUsuario(id, nuevoRol, nuevoRol === "cliente" ? cliente : ""), `${nombre} ahora tiene el rol ${NOMBRE_ROL[nuevoRol]}.`)}
        alCancelar={cerrar}
      >
        <div className="flex flex-col gap-3 text-left">
          <CampoSeleccion id={`rol-${id}`} etiqueta="Rol nuevo" value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value)}>
            {ROLES_USUARIO.map((r) => (
              <option key={r} value={r}>{NOMBRE_ROL[r]}</option>
            ))}
          </CampoSeleccion>
          {nuevoRol === "cliente" && rol !== "cliente" && (
            <CampoSeleccion id={`cliente-${id}`} etiqueta="Cliente del portal" value={cliente} onChange={(e) => setCliente(e.target.value)}>
              <option value="">Elegir un cliente</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.razonSocial}</option>
              ))}
            </CampoSeleccion>
          )}
          {consecuencias.length > 0 && (
            <ul className="m-0 pl-5">
              {consecuencias.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
        </div>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={dialogo === "desactivar"}
        titulo={`¿Desactivar a ${nombre}?`}
        textoConfirmar="Sí, desactivar"
        peligro
        cargando={enviando}
        error={dialogo === "desactivar" ? error || undefined : undefined}
        alConfirmar={() => void hacer(() => cambiarEstadoUsuario(id, false), `Se desactivó a ${nombre}: ya no puede iniciar sesión.`)}
        alCancelar={cerrar}
      >
        <p className="m-0">Ya no podrá iniciar sesión. Lo que hizo se conserva y la cuenta se puede reactivar en cualquier momento.</p>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={dialogo === "dos-pasos"}
        titulo={exige ? `¿Dejar los dos pasos como opcionales para ${nombre}?` : `¿Exigir la verificación en dos pasos a ${nombre}?`}
        textoConfirmar={exige ? "Sí, dejarlos opcionales" : "Sí, exigirlos"}
        cargando={enviando}
        error={dialogo === "dos-pasos" ? error || undefined : undefined}
        alConfirmar={() => void hacer(() => exigirDosPasos(id, !exige), exige ? `Los dos pasos de ${nombre} ahora son opcionales.` : `A ${nombre} se le exigirán los dos pasos.`)}
        alCancelar={cerrar}
      >
        <p className="m-0">
          {exige
            ? "Podrá entrar solo con su contraseña, salvo que ya haya configurado su app de códigos."
            : "Al entrar tendrá que configurar una app de códigos en su teléfono y escribir un código cada vez."}
        </p>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={dialogo === "exigirme"}
        titulo="¿Exigir la verificación en dos pasos a la cuenta propia?"
        textoConfirmar="Sí, exigírmela"
        cargando={enviando}
        error={dialogo === "exigirme" ? error || undefined : undefined}
        alConfirmar={() => void hacer(() => exigirDosPasos(id, true), "Los dos pasos serán obligatorios para esta cuenta.")}
        alCancelar={cerrar}
      >
        <p className="m-0">En la siguiente pantalla se pedirá activarla con una app de códigos en el teléfono.</p>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={dialogo === "quitar-app"}
        titulo={`¿Quitar la app de códigos de ${nombre}?`}
        textoConfirmar="Sí, quitarla"
        peligro
        cargando={enviando}
        error={dialogo === "quitar-app" ? error || undefined : undefined}
        alConfirmar={() => void hacer(() => restablecerDosPasos(id), `Se quitó la app de códigos de ${nombre}.`)}
        alCancelar={cerrar}
      >
        <p className="m-0">
          Se usa cuando la persona perdió o cambió su teléfono. Deberá dar de alta una app nueva al entrar. Su contraseña no cambia.
        </p>
      </DialogoConfirmacion>
    </div>
  );
}
