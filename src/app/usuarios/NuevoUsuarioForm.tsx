"use client";

import { useState } from "react";
import { IconoMas } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, Casilla } from "@/components/ui/Campo";
import { CampoContrasena } from "@/components/ui/CampoContrasena";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { crearUsuario } from "./acciones";

// Qué puede hacer cada rol, en una frase, para elegirlo sin dudas.
const AYUDA_ROL: Record<string, string> = {
  contador: "Clasifica, aprueba facturas y cierra periodos de los clientes asignados.",
  auxiliar: "Sube archivos y consulta los clientes asignados. No aprueba facturas, no cierra periodos ni ve la bitácora.",
  administrador: "Ve a todos los clientes y además crea usuarios, asigna clientes, cambia la configuración y ve la bitácora.",
  cliente: "Entra solo al portal del cliente: sube archivos y ve el estado de los suyos. No ve clasificaciones, notas internas, la bitácora ni a otros clientes.",
};

export function NuevoUsuarioForm({ clientes = [] }: { clientes?: { id: string; razonSocial: string }[] }) {
  const [error, setError] = useState("");
  const [creado, setCreado] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [vuelta, setVuelta] = useState(0); // cambia al crear: el campo de contraseña vuelve a ocultarse
  const [abierto, setAbierto] = useState(false); // plegado de inicio: primero se ve a las personas con acceso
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
    const datos = new FormData(form);
    setError("");
    setCreado("");
    setEnviando(true);
    const resultado = await crearUsuario(datos);
    setEnviando(false);
    if (resultado.error) {
      setError(resultado.error);
      return;
    }
    const nombre = String(datos.get("nombre") ?? "").trim();
    const rolCreado = String(datos.get("rol") ?? "");
    setCreado(
      `Se creó la cuenta de ${nombre}. Deben entregarse su correo y su contraseña temporal para que entre.` +
        (rolCreado === "contador" || rolCreado === "auxiliar"
          ? " Ahora deben asignarse sus clientes en la columna \"Clientes\" de la lista: sin clientes no verá facturas."
          : ""),
    );
    form.reset();
    setRol("");
    setDosPasos(false);
    setVuelta((v) => v + 1);
  }

  if (!abierto) {
    return (
      <div className="flex flex-col items-start gap-3">
        {creado && <BandaResultado ok={creado} />}
        <Boton icono={<IconoMas size={16} />} onClick={() => setAbierto(true)}>
          Agregar un usuario
        </Boton>
      </div>
    );
  }

  return (
    <Tarjeta
      titulo="Agregar un usuario"
      descripcion="Alta de la cuenta con una contraseña temporal que debe entregarse a la persona."
      acciones={
        <Boton variante="sutil" tamano="sm" icono={<IconoMas size={16} className="animate-girar-cerrar" />} onClick={() => setAbierto(false)}>
          Cerrar
        </Boton>
      }
    >
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-4">
          <CampoTexto id="nombre" name="nombre" etiqueta="Nombre" required placeholder="Nombre completo" autoComplete="off" />
          <CampoTexto
            id="correo"
            name="correo"
            type="email"
            etiqueta="Correo"
            ayuda="Con este correo iniciará sesión."
            required
            placeholder="correo@despacho.mx"
            autoComplete="off"
          />
          <CampoSeleccion
            id="rol"
            name="rol"
            etiqueta="Rol"
            ayuda={rol ? AYUDA_ROL[rol] : "El rol decide qué puede ver y hacer."}
            required
            value={rol}
            onChange={(e) => elegirRol(e.target.value)}
          >
            <option value="" disabled>Elegir un rol</option>
            <option value="contador">Contador</option>
            <option value="auxiliar">Auxiliar</option>
            <option value="administrador">Administrador</option>
            <option value="cliente">Cliente (portal)</option>
          </CampoSeleccion>
          {rol === "cliente" && (
            <CampoSeleccion
              id="cliente"
              name="cliente"
              etiqueta="Cliente al que pertenece"
              ayuda="La cuenta solo verá los archivos de este cliente."
              required
              defaultValue=""
            >
              <option value="" disabled>Elegir un cliente</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
            </CampoSeleccion>
          )}
          <CampoContrasena
            key={vuelta}
            id="contrasena"
            name="contrasena"
            etiqueta="Contraseña temporal"
            ayuda="Mínimo 8 caracteres. Conviene anotarla: no se vuelve a mostrar."
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        <Casilla
          name="dos_pasos"
          checked={dosPasos}
          onChange={(e) => setDosPasos(e.target.checked)}
          etiqueta="Exigir verificación en dos pasos"
          ayuda="Al entrar por primera vez tendrá que configurar una app de códigos en su teléfono. Recomendado para administradores y contadores."
        />
        <BandaResultado ok={creado} error={error} />
        <Boton type="submit" cargando={enviando} textoCargando="Creando…" icono={<IconoMas size={16} />}>
          Crear usuario
        </Boton>
      </form>
    </Tarjeta>
  );
}
