// Aviso de privacidad (L4, RNF-12, S4-05): texto, versión y datos del responsable.
// Sin dependencias, para probarlo solo (pruebas/aviso-privacidad.test.mjs).
//
// Aviso simulado del proyecto académico "Lector de Facturas" (Instituto Tecnológico de Morelia). Los datos del
// responsable ya vienen completos por omisión (RESPONSABLE_POR_OMISION) y se pueden sustituir en el servidor con
// AVISO_RESPONSABLE, AVISO_DOMICILIO, AVISO_CORREO y AVISO_TELEFONO.
// Si el texto cambia, hay que cambiar VERSION_AVISO: cada cliente guarda qué versión aceptó
// (clientes.aviso_version, supabase/40-privacidad-y-arco.sql) y la ficha avisa cuando ya no es la vigente.
export const VERSION_AVISO = "2026-12-1";
export const AVISO_ES_BORRADOR = false;
export const FECHA_AVISO = "3 de diciembre de 2026";

// Datos del responsable de este proyecto.
export const RESPONSABLE_POR_OMISION: Record<string, string> = {
  AVISO_RESPONSABLE: "Lector de Facturas, proyecto del Instituto Tecnológico de Morelia",
  AVISO_DOMICILIO: "Av. Tecnológico 1500, Col. Lomas de Santiaguito, C.P. 58120, Morelia, Michoacán",
  AVISO_CORREO: "privacidad@gestor-cfdi.vercel.app",
};

// Días hábiles para responder una solicitud ARCO (plazo de la ley federal de protección de datos personales en
// posesión de los particulares) y para hacerla efectiva si procede.
export const DIAS_RESPUESTA_ARCO = 20;
export const DIAS_EFECTIVA_ARCO = 15;

export type Responsable = {
  nombre: string;
  domicilio: string;
  correo: string;
  telefono: string | null;
  completo: boolean; // false si falta algún dato obligatorio en la configuración
};

const PENDIENTE = (que: string) => `[PENDIENTE: ${que}]`;

// Datos del despacho (el responsable), tomados de la configuración del servidor (.env.local):
//   AVISO_RESPONSABLE  nombre o razón social del despacho
//   AVISO_DOMICILIO    domicilio para oír y recibir notificaciones
//   AVISO_CORREO       correo para solicitudes ARCO
//   AVISO_TELEFONO     teléfono (opcional)
// Lo que falte se muestra como «[PENDIENTE: …]», para que se note antes de publicar.
export function responsableDe(env: Record<string, string | undefined>): Responsable {
  const dato = (clave: string) => env[clave]?.trim() || "";
  const [nombre, domicilio, correo, telefono] = [
    dato("AVISO_RESPONSABLE"), dato("AVISO_DOMICILIO"), dato("AVISO_CORREO"), dato("AVISO_TELEFONO"),
  ];
  return {
    nombre: nombre || PENDIENTE("nombre o razón social del despacho"),
    domicilio: domicilio || PENDIENTE("domicilio del despacho"),
    correo: correo || PENDIENTE("correo para solicitudes ARCO"),
    telefono: telefono || null,
    completo: Boolean(nombre && domicilio && correo),
  };
}

export type SeccionAviso = { titulo: string; icono: "usuario" | "documento" | "reloj" | "escudo" | "candado" | "carpeta" | "ayuda"; parrafos: string[]; lista?: string[] };

// El aviso completo, por secciones, con los datos del responsable.
export function seccionesAviso(r: Responsable): SeccionAviso[] {
  return [
    {
      titulo: "Responsable del tratamiento",
      icono: "usuario",
      parrafos: [
        `${r.nombre} (en adelante, el responsable), con domicilio en ${r.domicilio}, es responsable del tratamiento de los datos personales que recibe a través de este sistema, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.`,
      ],
    },
    {
      titulo: "Datos que se tratan",
      icono: "documento",
      parrafos: ["Para prestar el servicio se tratan los siguientes datos:"],
      lista: [
        "Identificación y fiscales: nombre o razón social, RFC, régimen fiscal y domicilio fiscal.",
        "Contacto: correo electrónico y teléfono de las personas que coordinan el servicio.",
        "Patrimoniales y financieros contenidos en las facturas (CFDI) emitidas y recibidas: importes, impuestos, formas de pago, conceptos, y nombre y RFC de clientes y proveedores.",
        "Los archivos enviados: XML, PDF e imágenes de facturas.",
      ],
    },
    {
      titulo: "Finalidades",
      icono: "carpeta",
      parrafos: ["Los datos se usan únicamente para:"],
      lista: [
        "Recibir, leer, validar ante el SAT y clasificar las facturas.",
        "Elaborar resúmenes mensuales y reportes contables y fiscales.",
        "Cumplir obligaciones legales, entre ellas conservar la contabilidad el tiempo que marca la ley.",
        "Llevar una bitácora de quién consultó o cambió la información, por seguridad.",
      ],
    },
    {
      titulo: "Finalidades secundarias",
      icono: "carpeta",
      parrafos: ["No se usan los datos para publicidad, prospección comercial ni para fines distintos de los anteriores."],
    },
    {
      titulo: "Transferencias",
      icono: "escudo",
      parrafos: [
        "Los datos no se venden ni se ceden. Solo se comunican a las autoridades fiscales y administrativas cuando la ley lo exige, y a los proveedores de alojamiento y almacenamiento que actúan por cuenta del responsable. Para validar una factura se consulta el servicio público de verificación del SAT con los datos del propio comprobante.",
      ],
    },
    {
      titulo: "Conservación",
      icono: "reloj",
      parrafos: [
        "Las facturas y la contabilidad se conservan al menos cinco años, contados desde la fecha límite de la declaración anual del ejercicio al que corresponden, como lo establece el Código Fiscal de la Federación. Al terminar la relación puede solicitarse una copia de la información y su eliminación; se deja constancia de la solicitud.",
      ],
    },
    {
      titulo: "Derechos ARCO",
      icono: "ayuda",
      parrafos: [
        "La persona titular puede acceder a sus datos, rectificarlos si son inexactos, solicitar su cancelación u oponerse a su tratamiento (derechos ARCO), así como revocar su consentimiento.",
        `La solicitud se envía a ${r.correo}${r.telefono ? ` (teléfono ${r.telefono})` : ""} o se entrega en el domicilio del responsable. Debe incluir nombre y medio para responder, documento que acredite identidad, descripción clara del derecho que se ejerce y los datos que ayuden a localizar la información.`,
        `La respuesta se da en un máximo de ${DIAS_RESPUESTA_ARCO} días hábiles desde la recepción y, si procede, se hace efectiva dentro de los ${DIAS_EFECTIVA_ARCO} días hábiles siguientes. La cancelación puede no proceder mientras exista la obligación legal de conservar la información.`,
      ],
    },
    {
      titulo: "Seguridad",
      icono: "candado",
      parrafos: [
        "La información de cada cliente se guarda separada de la de los demás, el acceso es con cuenta personal y por rol, las comunicaciones van cifradas y cada consulta o cambio queda registrado.",
      ],
    },
    {
      titulo: "Cookies",
      icono: "candado",
      parrafos: ["Solo se usan las cookies necesarias para mantener la sesión iniciada. No hay cookies de publicidad ni de seguimiento."],
    },
    {
      titulo: "Cambios al aviso",
      icono: "reloj",
      parrafos: [`Cualquier cambio se publica en esta página con una nueva versión. Versión vigente: ${VERSION_AVISO}, del ${FECHA_AVISO}.`],
    },
  ];
}

// Lo que acepta quien da de alta a un cliente (la casilla del formulario).
export const TEXTO_CONSENTIMIENTO =
  "El cliente conoce el aviso de privacidad y aceptó el tratamiento de sus datos personales.";
