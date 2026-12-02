"use client";

import { useState } from "react";
import { crearUsuario } from "./acciones";

const campo = "h-[46px] rounded-lg border border-[#8A96A3] bg-surface px-3.5 text-[15px]";

export function NuevoUsuarioForm({ clientes = [] }: { clientes?: { id: string; razonSocial: string }[] }) {
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [verContrasena, setVerContrasena] = useState(false);
  const [rol, setRol] = useState("");
  // G2: se propone exigir los dos pasos a administradores y contadores; el administrador puede cambiarlo.
  const [dosPasos, setDosPasos] = useState(false);

  function elegirRol(nuevo: string) {
    setRol(nuevo);
    setDosPasos(nuevo === "administrador" || nuevo === "contador");
  }

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError("");
    setEnviando(true);
    const resultado = await crearUsuario(new FormData(form));
    setEnviando(false);
    if (resultado.error) {
      setError(resultado.error);
      return;
    }
    form.reset();
    setRol("");
    setDosPasos(false);
    setVerContrasena(false);
  }

  return (
    <form
      onSubmit={enviar}
      className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex min-w-[200px] flex-1 flex-col gap-2">
        <label htmlFor="nombre" className="text-sm font-semibold">Nombre</label>
        <input id="nombre" name="nombre" required placeholder="Nombre completo" className={campo} />
      </div>
      <div className="flex min-w-[220px] flex-1 flex-col gap-2">
        <label htmlFor="correo" className="text-sm font-semibold">Correo</label>
        <input id="correo" name="correo" type="email" required placeholder="correo@despacho.mx" className={campo} />
      </div>
      <div className="flex min-w-[160px] flex-col gap-2">
        <label htmlFor="rol" className="text-sm font-semibold">Rol</label>
        <select id="rol" name="rol" required value={rol} onChange={(e) => elegirRol(e.target.value)} className={campo}>
          <option value="" disabled>Elige un rol</option>
          <option value="contador">Contador</option>
          <option value="auxiliar">Auxiliar</option>
          <option value="administrador">Administrador</option>
          <option value="cliente">Cliente (portal)</option>
        </select>
      </div>
      {rol === "cliente" && (
        <div className="flex min-w-[220px] flex-1 flex-col gap-2">
          <label htmlFor="cliente" className="text-sm font-semibold">Cliente al que pertenece</label>
          <select id="cliente" name="cliente" required defaultValue="" className={campo}>
            <option value="" disabled>Elige un cliente</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
          </select>
        </div>
      )}
      <div className="flex min-w-[200px] flex-col gap-2">
        <label htmlFor="contrasena" className="text-sm font-semibold">Contraseña temporal</label>
        <div className="flex gap-2">
          <input
            id="contrasena"
            name="contrasena"
            type={verContrasena ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            className={`${campo} min-w-0 flex-1`}
          />
          <button
            type="button"
            onClick={() => setVerContrasena((v) => !v)}
            aria-pressed={verContrasena}
            aria-controls="contrasena"
            className="h-[46px] rounded-lg border border-[#8A96A3] px-3 text-sm font-semibold enabled:hover:bg-bg"
          >
            {verContrasena ? "Ocultar" : "Mostrar"}
          </button>
        </div>
      </div>
      <label className="flex min-h-[46px] items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          name="dos_pasos"
          checked={dosPasos}
          onChange={(e) => setDosPasos(e.target.checked)}
          className="h-5 w-5"
        />
        Exigir verificación en dos pasos
      </label>
      <button
        type="submit"
        disabled={enviando}
        className="h-[46px] rounded-lg bg-accent px-5 text-sm font-semibold text-white enabled:hover:bg-accent-hover disabled:opacity-60"
      >
        {enviando ? "Creando…" : "Crear usuario"}
      </button>
      {rol === "cliente" && (
        <p className="m-0 basis-full text-sm text-text-muted">
          Esta cuenta entra solo al portal del cliente: sube archivos y ve el estado de los suyos. No ve
          clasificaciones, notas internas, la bitácora ni a otros clientes.
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 basis-full text-sm font-semibold text-warn-soft-text">
          {error}
        </p>
      )}
    </form>
  );
}
