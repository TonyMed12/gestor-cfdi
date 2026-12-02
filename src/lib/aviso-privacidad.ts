// Aviso de privacidad (L4, RNF-12, S4-05): texto, versión y datos del responsable.
// Sin dependencias, para probarlo solo (pruebas/aviso-privacidad.test.mjs).
//
// IMPORTANTE: el texto es un BORRADOR. Lo debe revisar y aprobar el despacho con su asesor legal antes de usarlo
// con clientes reales (así lo pide la tarea L4: «revisión legal del texto, la hace el cliente»).
// Si el texto cambia, hay que cambiar VERSION_AVISO: cada cliente guarda qué versión aceptó
// (clientes.aviso_version, supabase/40-privacidad-y-arco.sql) y la ficha avisa cuando ya no es la vigente.
export const VERSION_AVISO = "2026-12-borrador-1";
export const AVISO_ES_BORRADOR = true; // ponlo en false cuando el despacho apruebe el texto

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

export type SeccionAviso = { titulo: string; parrafos: string[]; lista?: string[] };

// El aviso completo, por secciones, con los datos del responsable.
export function seccionesAviso(r: Responsable): SeccionAviso[] {
  return [
    {
      titulo: "Quién es responsable de tus datos",
      parrafos: [
        `${r.nombre} (el «despacho»), con domicilio en ${r.domicilio}, es responsable del tratamiento de los datos personales que recibe de sus clientes y los protege conforme a la legislación mexicana de protección de datos personales en posesión de los particulares.`,
      ],
    },
    {
      titulo: "Qué datos tratamos",
      parrafos: ["Para llevar tu contabilidad, el despacho trata:"],
      lista: [
        "Datos de identificación y fiscales: nombre o razón social, RFC, régimen fiscal y domicilio fiscal.",
        "Datos de contacto: correo electrónico y teléfono de las personas con quienes se coordina el servicio.",
        "Datos patrimoniales y financieros contenidos en tus facturas (CFDI) emitidas y recibidas: importes, impuestos, formas de pago, conceptos, y el nombre y RFC de tus clientes y proveedores.",
        "Los archivos que envías: XML, PDF e imágenes de facturas.",
      ],
    },
    {
      titulo: "Para qué los usamos",
      parrafos: [
        "Finalidades necesarias para el servicio:",
      ],
      lista: [
        "Recibir, leer, validar ante el SAT y clasificar tus facturas.",
        "Elaborar los resúmenes mensuales, cálculos y reportes contables y fiscales que contrataste.",
        "Cumplir las obligaciones legales del despacho, entre ellas conservar la contabilidad el tiempo que marca la ley.",
        "Llevar el registro de quién consultó o cambió tu información (bitácora), por seguridad.",
      ],
    },
    {
      titulo: "Finalidades secundarias",
      parrafos: [
        "El despacho no usa tus datos para publicidad, prospección comercial ni para ninguna finalidad distinta de las anteriores.",
      ],
    },
    {
      titulo: "Con quién se comparten",
      parrafos: [
        "Tus datos no se venden ni se ceden. Solo se comunican a las autoridades fiscales y administrativas cuando la ley lo exige, y a los proveedores que prestan al despacho servicios de alojamiento y almacenamiento de la información, que actúan por cuenta del despacho y bajo sus instrucciones. Para validar una factura se consulta el servicio público de verificación del SAT con los datos del propio comprobante.",
      ],
    },
    {
      titulo: "Cuánto tiempo se conservan",
      parrafos: [
        "Las facturas y la contabilidad se conservan al menos cinco años, contados desde la fecha límite de la declaración anual del ejercicio al que corresponden, como lo pide el Código Fiscal de la Federación. Si terminas la relación con el despacho puedes pedir que se te entregue una copia de tu información y que se elimine; el despacho dejará constancia de esa solicitud.",
      ],
    },
    {
      titulo: "Tus derechos ARCO y cómo ejercerlos",
      parrafos: [
        "Puedes acceder a tus datos, rectificarlos si son inexactos, pedir su cancelación u oponerte a su tratamiento (derechos ARCO), así como revocar tu consentimiento o limitar el uso de tus datos.",
        `Envía tu solicitud a ${r.correo}${r.telefono ? ` (teléfono ${r.telefono})` : ""} o entrégala en el domicilio del despacho. Debe incluir: tu nombre y un medio para responderte, un documento que acredite tu identidad o la de tu representante, la descripción clara de los datos y del derecho que quieres ejercer, y cualquier dato que ayude a localizar la información.`,
        `El despacho te responderá en un máximo de ${DIAS_RESPUESTA_ARCO} días hábiles contados desde que recibe la solicitud y, si procede, la hará efectiva dentro de los ${DIAS_EFECTIVA_ARCO} días hábiles siguientes. La cancelación puede no proceder mientras exista la obligación legal de conservar la información.`,
      ],
    },
    {
      titulo: "Seguridad",
      parrafos: [
        "La información de cada cliente se guarda separada de la de los demás, el acceso es con cuenta personal y por rol, las comunicaciones van cifradas y cada consulta o cambio queda registrado.",
      ],
    },
    {
      titulo: "Cookies",
      parrafos: [
        "El sistema solo usa las cookies necesarias para mantener la sesión iniciada. No usa cookies de publicidad ni de seguimiento.",
      ],
    },
    {
      titulo: "Cambios a este aviso",
      parrafos: [
        `Cualquier cambio se publicará en esta misma página con una nueva versión. Versión vigente: ${VERSION_AVISO}.`,
      ],
    },
  ];
}

// Lo que acepta quien da de alta a un cliente (la casilla del formulario).
export const TEXTO_CONSENTIMIENTO =
  "El cliente conoce el aviso de privacidad del despacho y aceptó el tratamiento de sus datos.";
