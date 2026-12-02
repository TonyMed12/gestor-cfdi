"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TEXTO_CONSENTIMIENTO, VERSION_AVISO } from "@/lib/aviso-privacidad";
import { supabase } from "@/lib/supabase";

export function NuevoClienteForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = new FormData(form);
    setError("");
    // L4: sin la aceptación del aviso de privacidad no se da de alta (la casilla también es obligatoria en el navegador).
    if (datos.get("aviso") !== "on") {
      setError("Marca que el cliente conoce y aceptó el aviso de privacidad.");
      return;
    }
    setGuardando(true);
    // Se manda solo la versión aceptada: la fecha y quién lo registró los pone la base (supabase/40-privacidad-y-arco.sql).
    const { error } = await supabase.from("clientes").insert({
      razon_social: String(datos.get("razon")).trim(),
      rfc: String(datos.get("rfc")).trim().toUpperCase(),
      aviso_version: VERSION_AVISO,
    });
    setGuardando(false);
    if (error) {
      setError(
        error.code === "23505"
          ? "Ya tienes un cliente con ese RFC."
          : error.code === "42501"
            ? "Solo el administrador o el contador pueden dar de alta clientes."
            : error.code === "PGRST204" || error.code === "42703"
              ? "Falta instalar el aviso de privacidad en la base (supabase/40-privacidad-y-arco.sql)."
              : "No se pudo guardar el cliente.",
      );
      return;
    }
    form.reset();
    router.refresh();
  }

  return (
    <form
      onSubmit={crear}
      className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex min-w-[240px] flex-1 flex-col gap-2">
        <label htmlFor="razon" className="text-sm font-semibold">
          Razón social
        </label>
        <input
          id="razon"
          name="razon"
          required
          placeholder="Nombre del cliente"
          className="h-[46px] rounded-lg border border-[#8A96A3] px-3.5 text-[15px]"
        />
      </div>
      <div className="flex min-w-[200px] flex-col gap-2">
        <label htmlFor="rfc" className="text-sm font-semibold">
          RFC
        </label>
        <input
          id="rfc"
          name="rfc"
          required
          pattern="[A-Za-zÑñ&]{3,4}[0-9]{6}[A-Za-z0-9]{3}"
          title="RFC de 12 o 13 caracteres"
          placeholder="RFC del cliente"
          className="h-[46px] rounded-lg border border-[#8A96A3] px-3.5 font-mono text-[15px] uppercase"
        />
      </div>
      <button
        type="submit"
        disabled={guardando}
        className="h-[46px] rounded-lg bg-accent px-5 text-sm font-semibold text-white enabled:hover:bg-accent-hover disabled:opacity-60"
      >
        {guardando ? "Guardando…" : "Agregar cliente"}
      </button>
      {/* L4: aceptación del aviso de privacidad. Se guarda quién la registró, cuándo y qué versión. */}
      <label className="flex basis-full items-start gap-2.5 text-[15px]">
        <input type="checkbox" name="aviso" required className="mt-1 size-4" />
        <span>
          {TEXTO_CONSENTIMIENTO}{" "}
          <a href="/privacidad" target="_blank" rel="noreferrer">Ver el aviso de privacidad</a>
          <span className="block text-sm text-text-muted">
            Versión {VERSION_AVISO}. Queda registrado con tu nombre y la fecha.
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="m-0 basis-full text-sm font-semibold text-warn-soft-text">
          {error}
        </p>
      )}
    </form>
  );
}
