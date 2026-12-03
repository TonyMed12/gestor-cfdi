"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconoFlechaDerecha, IconoFlechaIzquierda, IconoGirando, IconoSalir } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { IndicadorPasos } from "@/components/ui/Pasos";
import { Tarjeta } from "@/components/ui/Tarjeta";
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

// El alta se presenta en tres pasos; el QR y la clave ya están pedidos desde el primero.
const PASOS_ALTA = [
  { id: "app", titulo: "Instalar la app" },
  { id: "escanear", titulo: "Escanear el código" },
  { id: "confirmar", titulo: "Escribir el código" },
];
// Al entrar con el segundo paso ya activo: la contraseña ya se escribió, falta el código.
const PASOS_ENTRAR = [
  { id: "contrasena", titulo: "Contraseña" },
  { id: "codigo", titulo: "Código de la app" },
];

const APPS = "Google Authenticator, Microsoft Authenticator o Authy";

export function VerificacionForm({ obligatorio }: { obligatorio: boolean }) {
  const router = useRouter();
  const [paso, setPaso] = useState<Paso>({ tipo: "cargando" });
  const [subpaso, setSubpaso] = useState(0); // paso del alta: 0 instalar, 1 escanear, 2 escribir el código
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [entrando, setEntrando] = useState(false); // el código fue correcto: se está abriendo la aplicación
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false);
  const iniciado = useRef(false);
  const titulo = useRef<HTMLHeadingElement>(null);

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
        mensaje: "No se pudo iniciar el alta. El administrador debe revisar que la verificación en dos pasos esté activada.",
      });
      return;
    }
    setSubpaso(0);
    setPaso({ tipo: "alta", factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret });
  }, []);

  const revisar = useCallback(async () => {
    const [{ data: nivel }, { data: factores, error: errorFactores }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    if (errorFactores || !factores) {
      setPaso({ tipo: "falla", mensaje: "No se pudo consultar la verificación en dos pasos. Es necesario volver a iniciar sesión." });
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

  // Al cambiar de paso del alta el foco va al título del paso (en el último, al campo del código).
  function irA(n: number) {
    setError("");
    setSubpaso(n);
    if (n < 2) requestAnimationFrame(() => titulo.current?.focus());
  }

  async function confirmar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (paso.tipo !== "alta" && paso.tipo !== "codigo") return;
    const codigo = String(new FormData(e.currentTarget).get("codigo") ?? "").replace(/\D/g, "");
    if (codigo.length !== 6) return setError("Se requieren los 6 dígitos que muestra la app.");
    setError("");
    setEnviando(true);
    // Reto + verificación: si el código es correcto, Supabase renueva la sesión con el segundo paso cumplido.
    const { error: errorCodigo } = await supabase.auth.mfa.challengeAndVerify({ factorId: paso.factorId, code: codigo });
    setEnviando(false);
    if (errorCodigo) {
      setError(
        errorCodigo.status === 429
          ? "Demasiados intentos. Es necesario esperar un momento y volver a intentar."
          : "El código no es correcto o ya venció. Debe capturarse el que muestra la app en este momento.",
      );
      return;
    }
    setEntrando(true);
    // El proxy manda a cada quien a su inicio (el rol cliente, a su portal).
    router.push("/dashboard");
    router.refresh();
  }

  async function quitar(factorId: string) {
    setError("");
    setEnviando(true);
    const { error: errorQuitar } = await supabase.auth.mfa.unenroll({ factorId });
    if (errorQuitar) {
      setEnviando(false);
      return setError("No se pudo quitar. Es necesario volver a intentar.");
    }
    await supabase.auth.refreshSession();
    setEnviando(false);
    setConfirmandoQuitar(false);
    setPaso({ tipo: "invitacion" });
    router.refresh();
  }

  async function salir() {
    await supabase.auth.signOut({ scope: "local" });
    router.push("/login");
    router.refresh();
  }

  const campoCodigo = (
    <CampoTexto
      id="codigo"
      name="codigo"
      etiqueta="Código de 6 dígitos"
      ayuda="Cambia cada 30 segundos: debe capturarse el que se ve en este momento."
      error={error || undefined}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]*"
      maxLength={7}
      required
      autoFocus
      placeholder="000000"
      className="font-mono text-xl tracking-[0.3em]"
      claseCampo="w-full sm:max-w-[260px]"
    />
  );

  return (
    <div className="flex flex-col gap-5">
      {entrando ? (
        <Aviso tono="exito" resultado titulo="Código correcto">
          Estamos abriendo la aplicación…
        </Aviso>
      ) : (
        <>
          {paso.tipo === "cargando" && (
            <Tarjeta etiqueta="Revisando la cuenta">
              <p role="status" className="m-0 flex items-center gap-2 text-body text-text-muted">
                <IconoGirando size={18} />
                Revisando la cuenta…
              </p>
            </Tarjeta>
          )}

          {paso.tipo === "falla" && (
            <Aviso tono="error" titulo="No se pudo continuar">
              {paso.mensaje}
            </Aviso>
          )}

          {paso.tipo === "invitacion" && (
            <Tarjeta titulo="Protección de la cuenta con un segundo paso" nivelTitulo={2}>
              <p className="m-0 text-body">
                Además de la contraseña, se solicitará un código que cambia cada 30 segundos en una app del teléfono ({APPS}). Así la contraseña sola no basta para entrar a la cuenta.
              </p>
              <p className="m-0 text-sm text-text-muted">Se configura una sola vez y toma unos dos minutos.</p>
              <div className="flex flex-wrap gap-2">
                <Boton onClick={() => void empezarAlta()} iconoFinal={<IconoFlechaDerecha size={16} />}>
                  Activar la verificación
                </Boton>
                <Boton variante="sutil" onClick={() => router.push("/dashboard")}>
                  Ahora no
                </Boton>
              </div>
            </Tarjeta>
          )}

          {paso.tipo === "alta" && (
            <>
              {obligatorio && (
                <Aviso tono="info" titulo="El despacho exige este segundo paso para esta cuenta">
                  Solo se configura una vez. Después, al entrar, se solicitará el código de la app.
                </Aviso>
              )}
              <section aria-label="Activar la verificación en dos pasos" className="flex flex-col rounded-card border border-border bg-surface shadow-card">
                <div className="border-b border-border px-5 py-4">
                  <IndicadorPasos pasos={PASOS_ALTA} actual={subpaso} etiqueta="Pasos para activar la verificación" />
                </div>

                {subpaso === 0 && (
                  <div className="flex flex-col gap-4 p-5">
                    <h2 ref={titulo} tabIndex={-1} className="m-0 text-subtitle font-semibold outline-none">
                      Paso 1 de 3: instalar una app de códigos en el teléfono
                    </h2>
                    <p className="m-0 text-body">
                      En la tienda del teléfono debe buscarse e instalarse una de estas apps gratuitas: {APPS}. Si ya hay una instalada, puede usarse esa misma.
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {!obligatorio ? (
                        <Boton variante="sutil" onClick={() => router.push("/dashboard")}>Ahora no</Boton>
                      ) : (
                        <span />
                      )}
                      <Boton onClick={() => irA(1)} iconoFinal={<IconoFlechaDerecha size={16} />}>
                        Ya tengo la app
                      </Boton>
                    </div>
                  </div>
                )}

                {subpaso === 1 && (
                  <div className="flex flex-col gap-4 p-5">
                    <h2 ref={titulo} tabIndex={-1} className="m-0 text-subtitle font-semibold outline-none">
                      Paso 2 de 3: escanea este código con la app
                    </h2>
                    <p className="m-0 text-body">
                      En la app se elige &quot;Agregar cuenta&quot; (o el signo +) y se apunta la cámara a este código.
                    </p>
                    <div className="flex flex-wrap items-start gap-4">
                      {/* El QR llega de Supabase como imagen SVG en una dirección data:, no es un archivo del sitio. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={paso.qr}
                        alt="Código QR para dar de alta la app de códigos"
                        width={192}
                        height={192}
                        className="block rounded-control border border-border bg-white p-2"
                      />
                      <div className="flex min-w-[200px] flex-1 flex-col gap-1.5 rounded-control bg-surface-muted p-3.5 text-sm">
                        <span className="font-semibold">¿No es posible escanearlo?</span>
                        <span className="text-text-muted">
                          En la app se elige &quot;Escribir una clave&quot; y se copia esta:
                        </span>
                        <code className="font-mono text-sm break-all text-text">{paso.secreto}</code>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Boton variante="secundario" onClick={() => irA(0)} icono={<IconoFlechaIzquierda size={16} />}>
                        Atrás
                      </Boton>
                      <Boton onClick={() => irA(2)} iconoFinal={<IconoFlechaDerecha size={16} />}>
                        Ya lo escaneé
                      </Boton>
                    </div>
                  </div>
                )}

                {subpaso === 2 && (
                  <form onSubmit={confirmar} className="flex flex-col gap-4 p-5">
                    <h2 className="m-0 text-subtitle font-semibold">
                      Paso 3 de 3: escribir el código que muestra la app
                    </h2>
                    <p className="m-0 text-body">
                      La app ya muestra un código de 6 dígitos para esta cuenta. Se captura para comprobar que quedó bien configurada.
                    </p>
                    {campoCodigo}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Boton variante="secundario" onClick={() => irA(1)} disabled={enviando} icono={<IconoFlechaIzquierda size={16} />}>
                        Atrás
                      </Boton>
                      <Boton type="submit" cargando={enviando} textoCargando="Verificando…">
                        Activar la verificación
                      </Boton>
                    </div>
                  </form>
                )}
              </section>
            </>
          )}

          {paso.tipo === "codigo" && (
            <section aria-label="Escribir el código para entrar" className="flex flex-col rounded-card border border-border bg-surface shadow-card">
              <div className="border-b border-border px-5 py-4">
                <IndicadorPasos pasos={PASOS_ENTRAR} actual={1} etiqueta="Pasos para entrar" />
              </div>
              <form onSubmit={confirmar} className="flex flex-col gap-4 p-5">
                <h2 className="m-0 text-subtitle font-semibold">Paso 2 de 2: escribir el código de la app</h2>
                <p className="m-0 text-body">
                  En la app de códigos del teléfono aparece el código de esta cuenta, que debe capturarse.
                </p>
                {campoCodigo}
                <Boton type="submit" tamano="lg" completo cargando={enviando} textoCargando="Verificando…">
                  Entrar
                </Boton>
                <p className="m-0 text-small text-text-muted">
                  Si el teléfono se perdió o se cambió, el administrador del despacho puede restablecer la verificación desde &quot;Usuarios&quot;.
                </p>
              </form>
            </section>
          )}

          {paso.tipo === "activo" && (
            <>
              <Aviso tono="exito" resultado titulo="La verificación en dos pasos está activa">
                La cuenta la tiene activada y esta sesión ya la pasó. No se requiere nada más.
              </Aviso>
              <Tarjeta etiqueta="Opciones disponibles">
                <Boton onClick={() => router.push("/dashboard")} iconoFinal={<IconoFlechaDerecha size={16} />}>
                  Ir a la aplicación
                </Boton>
                {obligatorio ? (
                  <p className="m-0 text-sm text-text-muted">El despacho la exige para esta cuenta: no se puede quitar.</p>
                ) : (
                  <div className="flex flex-col gap-1.5 border-t border-border-row pt-4">
                    <p className="m-0 text-sm text-text-muted">
                      Si ya no se desea usar, puede quitarse. El acceso será solo con la contraseña.
                    </p>
                    <Boton variante="peligro-sutil" tamano="sm" disabled={enviando} onClick={() => { setError(""); setConfirmandoQuitar(true); }}>
                      Quitar la verificación en dos pasos
                    </Boton>
                  </div>
                )}
              </Tarjeta>
              <DialogoConfirmacion
                abierto={confirmandoQuitar}
                titulo="¿Quitar la verificación en dos pasos de esta cuenta?"
                textoConfirmar="Sí, quitar la verificación"
                peligro
                cargando={enviando}
                error={error || undefined}
                alConfirmar={() => void quitar(paso.factorId)}
                alCancelar={() => { setConfirmandoQuitar(false); setError(""); }}
              >
                <p className="m-0">El acceso será solo con la contraseña. Puede volver a activarse en cualquier momento desde esta pantalla.</p>
              </DialogoConfirmacion>
            </>
          )}
        </>
      )}

      <Boton variante="sutil" tamano="sm" onClick={() => void salir()} icono={<IconoSalir size={16} />}>
        Cerrar sesión
      </Boton>
    </div>
  );
}
