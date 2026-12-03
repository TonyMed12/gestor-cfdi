// Contenido de la ayuda del sistema: la ventana de bienvenida (3 pasos) y la página /ayuda (una tarjeta por pantalla del
// menú, con su ilustración animada y sus preguntas frecuentes). Solo datos y funciones puras, para probarlos solos
// (pruebas/guia.test.mjs). Las pantallas son src/components/GuiaBienvenida.tsx y src/components/ayuda/CentroAyuda.tsx.
// Voz impersonal, frases cortas, sin tecnicismos y sin comillas angulares. Si se agrega una pantalla al menú
// (src/components/menu.tsx), se agrega aquí su explicación: la prueba avisa si falta.

export type EtapaGuia = { titulo: string; texto: string };
// `diagrama`: la respuesta lleva además un dibujo (src/components/ayuda/DiagramaClasificacion.tsx).
export type Pregunta = { pregunta: string; respuesta: string; diagrama?: "clasificacion" };

// Qué dibuja la ilustración animada de una pantalla (src/components/ayuda/Ilustraciones.tsx).
export type TipoIlustracion = "tablero" | "subida" | "lista" | "decision" | "resumen" | "interruptores" | "regla";

export type SeccionAyuda = {
  ilustracion: TipoIlustracion;
  paraQue: string;
  pasos: string[];
  preguntas: Pregunta[];
};

// Las cinco etapas del trabajo, las mismas que muestra el recorrido de cada pantalla.
export const ETAPAS: EtapaGuia[] = [
  { titulo: "Recibir", texto: "Las facturas entran al sistema: se suben archivos XML, PDF, fotos o ZIP, o el cliente las envía con un enlace." },
  { titulo: "Leer", texto: "Cada factura se lee y se valida. También se consulta su estado ante el SAT." },
  { titulo: "Revisar", texto: "Cada factura aparece con una categoría propuesta. Se aprueba, se corrige o se rechaza." },
  { titulo: "Resumir", texto: "Las facturas aprobadas se suman por categoría en el resumen de cada cliente y mes." },
  { titulo: "Cerrar", texto: "Al terminar el mes se consulta al SAT, se exporta el resumen y se cierra el periodo." },
];

// Qué explica la ayuda de cada pantalla del menú. La clave es su ruta.
export const SECCIONES: Record<string, SeccionAyuda> = {
  "/dashboard": {
    ilustracion: "tablero",
    paraQue: "Muestra qué hay pendiente hoy y por dónde empezar.",
    pasos: [
      "El bloque Qué hacer hoy lista las tareas en orden de importancia.",
      "Las cifras se agrupan por etapa (Recibir y Revisar); cada una lleva a su lista.",
      "La tabla inferior muestra los pendientes de cada cliente.",
    ],
    preguntas: [
      { pregunta: "¿Qué significan los colores de las cifras?", respuesta: "El rojo indica un error por resolver, el ámbar algo que requiere atención y el gris que no hay pendientes." },
      { pregunta: "¿Por qué hay archivos con error?", respuesta: "El sistema no pudo leerlos. Junto a cada archivo se indica el motivo y puede reintentarse la lectura. Una factura cancelada ante el SAT no cuenta como error." },
    ],
  },
  "/entrada": {
    ilustracion: "subida",
    paraQue: "Recibe facturas sin tener que elegir a qué cliente pertenecen.",
    pasos: [
      "Se arrastran o se eligen archivos XML, PDF o fotos.",
      "Cada uno se envía al repositorio del cliente que corresponde según su RFC.",
      "Los que no coinciden con ningún cliente quedan en Sin cliente, para asignarlos o descartarlos.",
    ],
    preguntas: [
      { pregunta: "¿Qué pasa con una factura de alguien que no es cliente?", respuesta: "Queda en Sin cliente. Puede asignarse a un cliente (se comprueba que su RFC corresponda) o descartarse con un motivo. Descartar no borra el archivo." },
      { pregunta: "¿Qué archivos se aceptan?", respuesta: "XML, PDF, fotos JPG o PNG y archivos ZIP con varios documentos. Los demás se rechazan con su motivo." },
      { pregunta: "¿Qué pasa si se sube dos veces la misma factura?", respuesta: "El sistema detecta el duplicado por su folio fiscal y avisa antes de guardarla." },
    ],
  },
  "/clientes": {
    ilustracion: "lista",
    paraQue: "Reúne el repositorio de cada cliente, separado de los demás.",
    pasos: [
      "Desde la ficha de un cliente se suben archivos y se ven sus periodos y faltantes.",
      "Ahí mismo se genera el enlace con contraseña para que el cliente envíe sus facturas sin crear una cuenta.",
      "Un archivo con error muestra su motivo y puede reintentarse.",
    ],
    preguntas: [
      { pregunta: "¿Cómo recibe facturas un cliente sin cuenta?", respuesta: "Con el enlace de envío: una página donde entra con una contraseña temporal y sube sus XML. Cinco contraseñas incorrectas bloquean el enlace 15 minutos." },
      { pregunta: "¿Qué es un faltante?", respuesta: "Un documento que conviene pedir al cliente: un PDF sin su XML, un CFDI relacionado sin su original o una factura a parcialidades sin complemento de pago." },
      { pregunta: "¿Cómo se busca una factura?", respuesta: "Por folio fiscal completo o parcial, desde la ficha del cliente o desde la bandeja de revisión." },
    ],
  },
  "/bandeja": {
    ilustracion: "decision",
    paraQue: "Es donde se decide sobre cada factura leída.",
    pasos: [
      "Se abre una factura y se compara el documento con la categoría propuesta.",
      "Se aprueba, se corrige o se rechaza; también pueden aprobarse varias a la vez.",
      "Atajos de teclado en la revisión: A aprueba, C corrige, R rechaza y N pasa a la siguiente.",
    ],
    preguntas: [
      { pregunta: "¿Qué pasa al aprobar una factura?", respuesta: "La categoría queda fija y la factura entra al resumen de su mes. Una factura aprobada ya no se corrige, por eso se pide confirmación." },
      { pregunta: "¿Qué pasa al corregir una categoría?", respuesta: "Se guarda el cambio con quién lo hizo y cuándo, y se ofrece crear una regla para ese emisor. La regla solo se crea si se acepta." },
      { pregunta: "¿Por qué una factura tiene prioridad alta?", respuesta: "Porque conviene revisarla con más cuidado: por ejemplo, tiene un monto atípico, un pago en efectivo sobre el límite o un emisor de la lista 69-B." },
      { pregunta: "¿Qué es Por confirmar?", respuesta: "Es el estado de una factura leída de un PDF o una foto: falta confirmar que los datos se leyeron bien. Un XML nunca queda por confirmar." },
    ],
  },
  "/resumen": {
    ilustracion: "resumen",
    paraQue: "Muestra los totales de un cliente en un mes.",
    pasos: [
      "Se elige el cliente y el periodo.",
      "Se ven ingresos, gastos, IVA y retenciones por categoría, y qué facturas quedaron fuera y por qué.",
      "Se exporta a Excel, PDF o CSV y, sin pendientes, se cierra el periodo.",
    ],
    preguntas: [
      { pregunta: "¿Qué facturas no entran al resumen?", respuesta: "Las canceladas, las rechazadas, las que siguen por revisar o por confirmar y los complementos de pago. Todas aparecen en Excluidas del resumen con su motivo." },
      { pregunta: "¿Qué pasa al cerrar un periodo?", respuesta: "El resumen queda fijo y no se puede reabrir. Antes se consulta al SAT y no debe quedar ninguna factura pendiente. Cambiar una factura después exige un motivo que queda en la bitácora." },
      { pregunta: "¿La estimación de IVA es definitiva?", respuesta: "No. Es IVA trasladado menos IVA acreditable, solo como referencia, y no aparece en las exportaciones." },
    ],
  },
  "/categorias": {
    ilustracion: "lista",
    paraQue: "Define los grupos contables con los que se clasifican las facturas.",
    pasos: [
      "Las categorías se agrupan, y cada una trae su porcentaje deducible. La lista inicial es una propuesta que puede modificarse.",
      "Pueden agregarse, editarse o borrarse categorías y subcategorías; al borrar una en uso se elige a cuál pasan sus facturas.",
      "Las categorías propias de un cliente solo aplican a ese cliente.",
    ],
    preguntas: [
      { pregunta: "¿Qué es una categoría deducible?", respuesta: "Es un gasto que puede restarse de los ingresos. Cada categoría trae su porcentaje deducible y la revisión de una factura puede cambiarlo." },
      { pregunta: "¿Qué es una subcategoría?", respuesta: "Una categoría que cuelga de otra, con un solo nivel. Al crearse hereda el grupo y el porcentaje deducible de la categoría de arriba." },
    ],
  },
  "/claves": {
    ilustracion: "lista",
    paraQue: "Asigna una categoría a cada clave del SAT que traen los conceptos.",
    pasos: [
      "Al elegir la categoría de una clave, las facturas pendientes con esa clave se reclasifican.",
      "Lo asignado a mano siempre prevalece sobre las reglas del sistema.",
      "Cada fila indica cuántas facturas pendientes y aprobadas usan esa clave.",
    ],
    preguntas: [
      { pregunta: "¿En qué orden clasifica el sistema?", respuesta: "Clave asignada a mano, regla por emisor, regla base por clave, sugerencia por la división de la clave y, si nada aplica, sin clasificar." },
      { pregunta: "¿Se modifican las facturas ya aprobadas?", respuesta: "No. Lo aprobado conserva su categoría; para cambiarlo se usa Corregir en la factura." },
    ],
  },
  "/reglas": {
    ilustracion: "regla",
    paraQue: "Fija las reglas con las que el sistema clasifica: por proveedor o cliente, por clave y palabra, o por palabra sola.",
    pasos: [
      "Se registra el RFC una sola vez y se elige la categoría; desde ese momento sus facturas se clasifican solas.",
      "Con Probar se ve qué facturas ya guardadas cambiarían de categoría antes de guardar la regla.",
      "El sistema sugiere reglas cuando un emisor se aprobó varias veces con la misma categoría; solo se crean si se aceptan.",
    ],
    preguntas: [
      { pregunta: "¿Una regla por emisor gana sobre la clave?", respuesta: "No. La clave asignada a mano gana; después sigue la regla por emisor." },
      { pregunta: "¿Qué pasa si se borra una regla?", respuesta: "Las facturas de ese emisor vuelven a clasificarse por la clave de cada concepto." },
      { pregunta: "¿Qué es una regla aprendida?", respuesta: "Una regla que el sistema sugirió por el historial del emisor y el contador aceptó. Si se corrige dos veces, se desactiva y se avisa." },
    ],
  },
  "/usuarios": {
    ilustracion: "lista",
    paraQue: "Administra las cuentas del despacho.",
    pasos: [
      "Se da de alta a cada persona con su rol: administrador, contador, auxiliar o cliente.",
      "A contadores y auxiliares se les asignan clientes; sin clientes no ven facturas.",
      "El menú Acciones permite cambiar el rol, dar una contraseña temporal y exigir la verificación en dos pasos.",
    ],
    preguntas: [
      { pregunta: "¿Qué puede hacer cada rol?", respuesta: "El administrador todo; el contador clasifica, aprueba y cierra periodos de sus clientes; el auxiliar sube y consulta; el cliente solo envía sus archivos y ve su estado." },
      { pregunta: "¿Qué es Quitar su app de códigos?", respuesta: "Elimina la app de verificación vinculada a una cuenta, por ejemplo si se perdió el teléfono, para poder vincular una nueva. No cambia la contraseña." },
      { pregunta: "¿Cuántos clientes puede tener una persona?", respuesta: "No hay límite. Solo el administrador asigna clientes." },
    ],
  },
  "/usuarios/rechazados": {
    ilustracion: "lista",
    paraQue: "Deja constancia de los archivos que la revisión de seguridad detuvo.",
    pasos: [
      "Se muestran el nombre, el tamaño, el origen y el motivo.",
      "Esos archivos no se guardaron; no hay nada que hacer salvo consultarlos.",
    ],
    preguntas: [
      { pregunta: "¿Por qué se rechaza un archivo?", respuesta: "Por posible virus, tipo de archivo no permitido o tamaño excesivo." },
    ],
  },
  "/clientes/eliminados": {
    ilustracion: "lista",
    paraQue: "Registra los clientes cuyos datos fueron eliminados.",
    pasos: ["Sirve como constancia: quién los eliminó, cuándo y con qué motivo."],
    preguntas: [
      { pregunta: "¿Se pueden recuperar los datos de un cliente eliminado?", respuesta: "No. Antes de eliminar se exporta una copia completa; el registro solo conserva la constancia." },
    ],
  },
  "/arco": {
    ilustracion: "lista",
    paraQue: "Lleva el registro de las solicitudes de acceso, rectificación, cancelación y oposición (derechos ARCO) de las personas titulares de los datos.",
    pasos: [
      "Se registra cada solicitud con su fecha de recepción; el sistema calcula el plazo de respuesta (20 días hábiles).",
      "Se actualiza su estado hasta resolverla; una solicitud resuelta ya no cambia.",
    ],
    preguntas: [
      { pregunta: "¿Qué son los derechos ARCO?", respuesta: "Son los derechos de acceder, rectificar, cancelar u oponerse al uso de los datos personales. El despacho debe poder atenderlos y dejar constancia." },
      { pregunta: "¿Quién ve esta pantalla?", respuesta: "Solo el administrador. Las solicitudes no se borran: son la constancia de que se atendieron." },
    ],
  },
  "/bitacora": {
    ilustracion: "lista",
    paraQue: "Registra quién hizo cada acción y cuándo. No puede modificarse ni borrarse.",
    pasos: [
      "Se filtra por persona, acción, cliente, fechas y texto.",
      "Puede exportarse a CSV.",
    ],
    preguntas: [
      { pregunta: "¿Puede alterarse la bitácora?", respuesta: "No. La base de datos rechaza cualquier modificación o borrado, incluso del administrador." },
      { pregunta: "¿Qué se registra?", respuesta: "Subidas, aprobaciones, correcciones, rechazos, reglas, consultas al SAT, exportaciones, cierres, cambios de rol, contraseñas temporales y cambios de configuración." },
    ],
  },
  "/configuracion": {
    ilustracion: "interruptores",
    paraQue: "Ajusta cómo se comporta el sistema en el despacho.",
    pasos: [
      "Se define el límite de pagos en efectivo que genera una alerta.",
      "Se carga la lista 69-B del SAT para avisar de emisores en ella.",
      "Se activa, si se desea, la confirmación automática de lecturas de PDF y fotos.",
      "El régimen fiscal de cada cliente puede cambiar cómo se cuentan sus gastos.",
    ],
    preguntas: [
      { pregunta: "¿Qué es la lista 69-B?", respuesta: "Es una lista pública del SAT de contribuyentes con operaciones presuntamente inexistentes. El sistema avisa en la factura, como alerta para revisar y no como acusación." },
      { pregunta: "¿Qué hace la confirmación automática de lecturas?", respuesta: "Confirma sola la lectura de un PDF o foto cuando todos sus campos superan el porcentaje de confianza indicado. No aprueba la clasificación." },
    ],
  },
  "/portal": {
    ilustracion: "subida",
    paraQue: "Es la página del cliente para enviar sus facturas y ver su estado.",
    pasos: [
      "Se eligen archivos XML, PDF o fotos y se envían.",
      "Cada archivo muestra su estado: recibido, leído, por revisar o aprobado.",
    ],
    preguntas: [
      { pregunta: "¿Qué ve el cliente de sus facturas?", respuesta: "Solo el estado de sus archivos. No ve las clasificaciones ni las notas internas del despacho." },
    ],
  },
};

// Preguntas que no pertenecen a una sola pantalla.
export const GENERALES: Pregunta[] = [
  {
    pregunta: "¿Con qué criterios clasifica el sistema?",
    respuesta:
      "Primero identifica qué es el comprobante. Después prueba siete criterios en orden y gana el primero que aplica: la clave asignada a mano, la regla por emisor, la clave junto con una palabra de la descripción, la regla base de la clave, el uso del CFDI, el grupo de la clave y la palabra de la descripción. El resultado trae la categoría, el motivo, un nivel de confianza y el porcentaje deducible, y el contador decide.",
    diagrama: "clasificacion",
  },
  { pregunta: "¿Qué significa que una clasificación sea dudosa?", respuesta: "Que dos criterios de confianza media o alta proponen categorías distintas, o que la descripción contradice a la regla elegida. La factura sube en la bandeja y la revisión muestra la alternativa para que el contador decida." },
  { pregunta: "¿Qué es el porcentaje deducible?", respuesta: "La parte de un gasto que puede restarse de los ingresos. Cada categoría trae el suyo (por ejemplo, 100 % o 8.5 % en restaurantes) y puede cambiar por la forma de pago, el uso del CFDI o el régimen fiscal del cliente. Los criterios fiscales deben validarse con un contador." },
  { pregunta: "¿Para qué sirve el sistema?", respuesta: "Recibe las facturas electrónicas (CFDI) de los clientes del despacho, las lee, las valida ante el SAT, propone su clasificación y arma el resumen del mes. La decisión final es del contador." },
  { pregunta: "¿Se aprueban solas las facturas?", respuesta: "No. Ninguna clasificación queda firme sin aprobación, salvo las facturas de bajo riesgo si el administrador activó la aprobación automática, que queda apagada por omisión." },
  { pregunta: "¿Por qué el SAT dice No encontrada?", respuesta: "El SAT no tiene registrada esa factura. Es lo esperado en facturas de prueba; una factura real timbrada debe salir Vigente o Cancelada." },
  { pregunta: "¿Qué es el XML y por qué prevalece?", respuesta: "Es el archivo oficial de la factura, con datos exactos y sello. Si llega un PDF junto con su XML, se usan los datos del XML." },
  { pregunta: "¿Qué pasa con un PDF o una foto?", respuesta: "Se leen y quedan Por confirmar, con un nivel de confianza por campo, hasta que se confirmen o se supere el porcentaje fijado en la configuración." },
  { pregunta: "¿Cómo se aísla la información de cada cliente?", respuesta: "Cada cliente tiene su propio repositorio. Cada persona solo ve los clientes que el administrador le asignó." },
  { pregunta: "¿Qué es la verificación en dos pasos?", respuesta: "Además de la contraseña, se escribe un código que genera una app en el teléfono. El administrador puede exigirla; cada persona la configura desde el menú." },
  { pregunta: "¿Por dónde se empieza cada día?", respuesta: "Por el tablero: el bloque Qué hacer hoy indica las tareas en orden de importancia." },
];

export type EnlaceGuia = { href: string; etiqueta: string };

// Las secciones de la página de ayuda para las pantallas que una persona ve en su menú, en el orden del menú.
export function seccionesDeAyuda(enlaces: EnlaceGuia[]): (SeccionAyuda & EnlaceGuia)[] {
  const lista: (SeccionAyuda & EnlaceGuia)[] = [];
  for (const e of enlaces) {
    const contenido = SECCIONES[e.href];
    if (contenido) lista.push({ ...e, ...contenido });
  }
  return lista;
}

// Los pasos de la ventana de bienvenida, que se abre sola la primera vez y desde la página de ayuda.
export type PasoGuia =
  | { tipo: "bienvenida"; titulo: string; texto: string; destacados: string[] }
  | { tipo: "flujo"; titulo: string; texto: string; etapas: EtapaGuia[] }
  | { tipo: "ayuda"; titulo: string; texto: string; consejos: string[] };

export function pasosDeLaGuia(rol: string): PasoGuia[] {
  if (rol === "cliente") {
    return [
      {
        tipo: "bienvenida",
        titulo: "Bienvenida",
        texto: "Esta página sirve para enviar facturas al despacho y consultar en qué estado está cada una.",
        destacados: [
          "Se envían archivos XML, PDF o fotos.",
          "No se necesita más: el despacho recibe, lee y clasifica las facturas.",
        ],
      },
      {
        tipo: "ayuda",
        titulo: "Ayuda",
        texto: "La opción Ayuda del menú explica cada parte de la página y responde las preguntas más frecuentes.",
        consejos: ["Puede abrirse en cualquier momento."],
      },
    ];
  }
  return [
    {
      tipo: "bienvenida",
      titulo: "Bienvenida",
      texto: "El sistema recibe las facturas de los clientes del despacho, las lee, las valida ante el SAT y propone cómo clasificarlas.",
      destacados: [
        "Propone y el contador decide: ninguna clasificación queda firme sin su aprobación, salvo las facturas de bajo riesgo si el administrador activó esa opción.",
        "Cada cliente tiene su propio repositorio, separado de los demás.",
        "Todo queda registrado en la bitácora.",
      ],
    },
    {
      tipo: "flujo",
      titulo: "Cómo funciona, en cinco pasos",
      texto: "El trabajo sigue siempre el mismo recorrido. Cada pantalla indica en qué paso se encuentra.",
      etapas: ETAPAS,
    },
    {
      tipo: "ayuda",
      titulo: "Dónde encontrar ayuda",
      texto: "La opción Ayuda del menú reúne una explicación de cada pantalla, con ilustraciones, y las preguntas más frecuentes.",
      consejos: [
        "Los números de color junto a las opciones del menú avisan cuánto hay pendiente.",
        "En la revisión de una factura, la tecla de signo de interrogación muestra los atajos de teclado.",
      ],
    },
  ];
}
