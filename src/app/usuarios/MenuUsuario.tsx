"use client";

import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";
import type { ClienteOpcion } from "@/lib/datos-usuarios";
import { consecuenciasDeCambiarRol, NOMBRE_ROL, ROLES_USUARIO } from "@/lib/usuarios";
import { cambiarRolUsuario, restablecerContrasena } from "./acciones";

// T3: menú de cada persona de la lista: contraseña temporal nueva y cambio de rol, ambos con confirmación.
export function MenuUsuario({ id, nombre, rol, clientes }: { id: string; nombre: string; rol: string; clientes: ClienteOpcion[] }) {
  const [abierto, setAbierto] = useState<"" | "contrasena" | "rol">("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [temporal, setTemporal] = useState(""); // solo vive en esta pantalla
  const [nuevoRol, setNuevoRol] = useState(rol);
  const [cliente, setCliente] = useState("");

  function cerrar() {
    setAbierto("");
    setError("");
    setNuevoRol(rol);
    setCliente("");
  }

  async function restablecer() {
    setError("");
    setEnviando(true);
    const r = await restablecerContrasena(id);
    setEnviando(false);
    if (!r.contrasena) return setError(r.error ?? "No se pudo cambiar la contraseña.");
    setTemporal(r.contrasena);
    cerrar();
  }

  async function cambiarRol() {
    setError("");
    setEnviando(true);
    const r = await cambiarRolUsuario(id, nuevoRol, nuevoRol === "cliente" ? cliente : "");
    setEnviando(false);
    if (r.error) return setError(r.error);
    avisar(`${nombre} ahora tiene el rol ${NOMBRE_ROL[nuevoRol]}.`);
    setAbierto("");
    setError("");
  }

  const consecuencias = consecuenciasDeCambiarRol(rol, nuevoRol);

  return (
    <div className="flex flex-col items-end gap-1">
      <details className="text-right">
        <summary className="cursor-pointer text-sm font-semibold" aria-label={`Más opciones para ${nombre}`}>
          Más opciones
        </summary>
        <div className="flex flex-col items-end">
          <Boton variante="sutil" tamano="sm" onClick={() => { cerrar(); setTemporal(""); setAbierto("contrasena"); }}>
            Restablecer contraseña
          </Boton>
          <Boton variante="sutil" tamano="sm" onClick={() => { cerrar(); setAbierto("rol"); }}>
            Cambiar rol
          </Boton>
        </div>
      </details>

      {temporal && (
        <div role="status" className="flex max-w-64 flex-col items-end gap-1 text-sm">
          <span>Contraseña temporal de {nombre}. Cópiala ahora: no se volverá a mostrar.</span>
          <code className="select-all font-semibold break-all">{temporal}</code>
          <Boton variante="sutil" tamano="sm" onClick={() => setTemporal("")}>
            Ya la copié
          </Boton>
        </div>
      )}

      <DialogoConfirmacion
        abierto={abierto === "contrasena"}
        titulo={`¿Restablecer la contraseña de ${nombre}?`}
        textoConfirmar="Sí, restablecer"
        peligro
        cargando={enviando}
        error={abierto === "contrasena" ? error || undefined : undefined}
        alConfirmar={() => void restablecer()}
        alCancelar={cerrar}
      >
        <p className="m-0">
          Su contraseña actual dejará de servir. Verás una contraseña temporal una sola vez para que se la entregues.
        </p>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={abierto === "rol"}
        titulo={`Cambiar el rol de ${nombre}`}
        textoConfirmar="Sí, cambiar el rol"
        cargando={enviando}
        error={abierto === "rol" ? error || undefined : undefined}
        alConfirmar={() => void cambiarRol()}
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
              <option value="">Elige un cliente</option>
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
    </div>
  );
}
