"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

// Verificación en dos pasos con una app de códigos (G2). Usa el segundo factor de Supabase Auth (MFA TOTP):
//   - si la persona ya dio de alta su app: pide el código de 6 dígitos y sube la sesión a "aal2";
//   - si no: muestra el código QR para darla de alta y confirma con un primer código;
//   - si la sesión ya pasó el segundo paso: lo indica y, si no se le exige, deja quitarlo.
type Paso =
  | { tipo: "cargando" }
  | { tipo: "invitacion" } // no tiene app y no se le exige: puede activarla
  | { tipo: "alta"; factorId: string; qr: string; secreto: string }
  | { tipo: "codigo"; factorId: string }
  | { tipo: "activo"; factorId: string }
  | { tipo: "falla"; mensaje: string };

const campo = "h-12 rounded-lg border border-[#8A96A3] bg-surface px-3.5 font-mono text-xl tracking-[0.3em]";
const boton = "flex h-12 items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-white enabled:hover:bg-accent-hover disabled:opacity-60";
const enlace = "w-fit text-sm font-semibold text-accent enabled:hover:underline disabled:opacity-60";

export function VerificacionForm({ obligatorio, correo }: { obligatorio: boolean; correo: string }) {
  const router = useRouter();
  const [paso, setPaso] = useState<Paso>({ tipo: "cargando" });
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const iniciado = useRef(false);

  // Da de alta la app: Supabase devuelve el QR (y la clave para escribirla a mano). Queda pendiente hasta confirmar.
  const empezarAlta = useCallback(async () => {
    setError("");
    const { data: factores } = await supabase.auth.mfa.listFactors();
    // Altas que quedaron a medias (se cerró la página antes de confirmar): se quitan para no acumularlas.
    for (const f of factores?.all ?? []) {
      if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error: errorAlta } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `App de códigos ${new Date().toISOString().slice(0, 19)}`,
    });
    if (errorAlta || !data) {
      setPaso({
        tipo: "falla",
        mensaje: "No se pudo iniciar el alta. Pide al administrador que revise que la verificación en dos pasos esté activada en Supabase.",
      });
      return;
    }
    setPaso({ tipo: "alta", factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret });
  }, []);

  const revisar = useCallback(async () => {
    const [{ data: nivel }, { data: factores, error: errorFactores }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    if (errorFactores || !factores) {
      setPaso({ tipo: "falla", mensaje: "No se pudo consultar tu verificación en dos pasos. Vuelve a iniciar sesión." });
      return;
    }
    const verificado = factores.totp[0]; // solo trae los ya confirmados
    if (verificado) {
      setPaso(nivel?.currentLevel === "aal2" ? { tipo: "activo", factorId: verificado.id } : { tipo: "codigo", factorId: verificado.id });
    } else if (obligatorio) {
      await empezarAlta();
    } else {
      setPaso({ tipo: "invitacion" });
    }
  }, [obligatorio, empezarAlta]);

  useEffect(() => {
    if (iniciado.current) return; // en desarrollo React monta dos veces: el alta no debe pedirse doble
    iniciado.current = true;
    void revisar();
  }, [revisar]);

  async function confirmar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (paso.tipo !== "alta" && paso.tipo !== "codigo") return;
    const codigo = String(new FormData(e.currentTarget).get("codigo") ?? "").replace(/\D/g, "");
    if (codigo.length !== 6) return setError("Escribe los 6 dígitos que muestra tu app.");
    setError("");
    setEnviando(true);
    // Reto + verificación: si el código es correcto, Supabase renueva la sesión con el segundo paso cumplido.
    const { error: errorCodigo } = await supabase.auth.mfa.challengeAndVerify({ factorId: paso.factorId, code: codigo });
    setEnviando(false);
    if (errorCodigo) {
      setError(
        errorCodigo.status === 429
          ? "Demasiados intentos. Espera un momento y vuelve a intentar."
          : "El código no es correcto o ya venció. Escribe el que muestra tu app en este momento.",
      );
      return;
    }
    // El proxy manda a cada quien a su inicio (el rol cliente, a su portal).
    router.push("/dashboard");
    router.refresh();
  }

  async function quitar(factorId: string) {
    if (!confirm("¿Quitar la verificación en dos pasos de tu cuenta? Entrarás solo con tu contraseña.")) return;
    setError("");
    setEnviando(true);
    const { error: errorQuitar } = await supabase.auth.mfa.unenroll({ factorId });
    if (errorQuitar) {
      setEnviando(false);
      return setError("No se pudo quitar. Vuelve a intentar.");
    }
    await supabase.auth.refreshSession();
    setEnviando(false);
    setPaso({ tipo: "invitacion" });
    router.refresh();
  }

  async function salir() {
    await supabase.auth.signOut({ scope: "local" });
    router.push("/login");
    router.refresh();
  }

  const entradaCodigo = (
    <div className="flex flex-col gap-2">
      <label htmlFor="codigo" className="text-sm font-semibold">Código de 6 dígitos</label>
      <input
        id="codigo"
        name="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        autoFocus
        placeholder="000000"
        className={campo}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-2xl font-bold">Verificación en dos pasos</h1>
        {correo && <p className="m-0 text-sm text-text-muted">Cuenta: {correo}</p>}
      </div>

      {paso.tipo === "cargando" && <p role="status" className="m-0 text-[15px] text-text-muted">Revisando tu cuenta…</p>}

      {paso.tipo === "falla" && (
        <p role="alert" className="m-0 text-[15px] font-semibold text-warn-soft-text">{paso.mensaje}</p>
      )}

      {paso.tipo === "invitacion" && (
        <>
          <p className="m-0 text-[15px]">
            Protege tu cuenta con un segundo paso: además de tu contraseña, se te pedirá un código que cambia cada
            30 segundos en una app de tu teléfono (Google Authenticator, Microsoft Authenticator, Authy u otra).
          </p>
          <button type="button" onClick={() => void empezarAlta()} className={boton}>Activar verificación en dos pasos</button>
          <button type="button" onClick={() => router.push("/dashboard")} className={enlace}>Ahora no</button>
        </>
      )}

      {paso.tipo === "alta" && (
        <form onSubmit={confirmar} className="flex flex-col gap-5">
          {obligatorio && (
            <p className="m-0 text-[15px]">
              El administrador de tu despacho pide que tu cuenta use un segundo paso. Solo se configura una vez.
            </p>
          )}
          <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-[15px]">
            <li>Instala en tu teléfono una app de códigos (Google Authenticator, Microsoft Authenticator o Authy).</li>
            <li>
              En la app, elige «Agregar cuenta» y escanea este código:
              {/* El QR llega de Supabase como imagen SVG en una dirección data:, no es un archivo del sitio. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={paso.qr} alt="Código QR para dar de alta la app de códigos" width={192} height={192} className="mt-3 block rounded-lg border border-border bg-white p-2" />
              <span className="mt-2 block text-sm text-text-muted">
                ¿No puedes escanearlo? Escribe esta clave en la app:{" "}
                <code className="font-mono break-all text-text">{paso.secreto}</code>
              </span>
            </li>
            <li>Escribe aquí el código de 6 dígitos que te muestra la app.</li>
          </ol>
          {entradaCodigo}
          <button type="submit" disabled={enviando} className={boton}>{enviando ? "Verificando…" : "Activar y continuar"}</button>
        </form>
      )}

      {paso.tipo === "codigo" && (
        <form onSubmit={confirmar} className="flex flex-col gap-5">
          <p className="m-0 text-[15px]">Abre la app de códigos de tu teléfono y escribe el código de esta cuenta.</p>
          {entradaCodigo}
          <button type="submit" disabled={enviando} className={boton}>{enviando ? "Verificando…" : "Continuar"}</button>
          <p className="m-0 text-sm text-text-muted">
            ¿Perdiste o cambiaste tu teléfono? Pide al administrador de tu despacho que restablezca tu verificación
            desde Usuarios.
          </p>
        </form>
      )}

      {paso.tipo === "activo" && (
        <>
          <p role="status" className="m-0 text-[15px]">
            La verificación en dos pasos está activa en tu cuenta y esta sesión ya la pasó.
          </p>
          <button type="button" onClick={() => router.push("/dashboard")} className={boton}>Continuar</button>
          {obligatorio ? (
            <p className="m-0 text-sm text-text-muted">Tu despacho la exige para tu cuenta: no se puede quitar.</p>
          ) : (
            <button type="button" disabled={enviando} onClick={() => void quitar(paso.factorId)} className={enlace}>
              Quitar la verificación en dos pasos
            </button>
          )}
        </>
      )}

      {error && <p role="alert" className="m-0 text-sm font-semibold text-warn-soft-text">{error}</p>}

      <button type="button" onClick={() => void salir()} className={enlace}>Cerrar sesión</button>
    </div>
  );
}
