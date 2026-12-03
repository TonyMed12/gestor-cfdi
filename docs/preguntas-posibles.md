# Preguntas posibles sobre el sistema

Material para repasar antes de la exposición. Se va ampliando durante la revisión; al final se descarga como PDF. Cada respuesta es corta a propósito: se puede decir en voz alta en medio minuto. Lo que todavía no se ha probado en pantalla con datos reales está marcado.

## 1. Qué es y para qué sirve

**¿Qué hace el sistema en una frase?**
Recibe las facturas electrónicas (CFDI) de los clientes de un despacho contable, las lee, las valida ante el SAT, propone cómo clasificarlas y arma el resumen del mes, y el contador decide en cada paso.

**¿Quién lo usa?**
Cuatro roles: el administrador (todo), el contador (aprueba, clasifica y cierra periodos de sus clientes), el auxiliar (sube y consulta, no aprueba) y el cliente (portal: sube archivos y ve el estado de los suyos).

**¿Cuál es la idea central?**
El sistema propone y el contador decide. Ninguna clasificación queda firme sin la aprobación de una persona.

**¿Qué problema resuelve?**
El despacho recibe cientos de facturas por correo, mensajería o USB, en formatos mezclados, y las captura y clasifica a mano antes de calcular impuestos. El sistema centraliza, lee y clasifica para ahorrar esa captura.

**¿Qué NO hace?**
No presenta declaraciones, no emite ni timbra facturas, no lleva contabilidad completa y no calcula impuestos de forma definitiva: apoya al contador, no lo sustituye.

## 2. El recorrido de una factura

**¿Cómo es el flujo completo?**
Recibir (subir o enlace) → leer y validar → asignar al cliente → clasificar → el contador revisa y aprueba → resumen por periodo → exportar y cerrar. Todo queda en la bitácora.

**¿Qué archivos acepta?**
XML, PDF, imágenes (JPG y PNG) y ZIP con varios documentos. Los que no son de esos tipos se rechazan con su motivo.

**¿Cómo les llegan las facturas a los clientes del despacho?**
Por subida directa del contador, por la bandeja de entrada (que reparte según el RFC) o por un enlace con contraseña que el cliente usa sin crear cuenta.

**¿Qué pasa si sube un archivo que no es de ningún cliente?**
Queda en «Sin cliente». El administrador o el contador puede asignarlo a un cliente o descartarlo con un motivo; antes de asignar se compara el RFC del documento con el del cliente.

**¿Cómo evita facturas duplicadas?**
Detecta duplicados por el folio fiscal (UUID) y por la huella del archivo, y avisa antes de guardar. Un UUID solo puede existir una vez por cliente.

**¿Se puede buscar una factura?**
Sí, por folio fiscal completo o parcial desde la bandeja y la ficha del cliente, y con filtros por cliente, periodo, estado, tipo y monto.

## 3. Lectura de los documentos

**¿Por qué el XML es la fuente de verdad?**
Porque trae los datos fiscales exactos y el sello; el PDF es solo una representación. Si llegan un PDF y su XML, prevalece el XML.

**¿Qué pasa con un PDF o una foto?**
Se leen (el PDF con texto directamente, la foto con reconocimiento de texto) y los datos quedan «por confirmar», con un nivel de confianza por campo, hasta que alguien los confirme.

**¿Qué precisión tiene la lectura de fotos?**
Con el conjunto de prueba inventado: UUID 72 %, RFC 83 % y total 90 %. El requisito pedía 95 %, así que se resuelve con «Por confirmar». Falta medirlo con escaneos reales. (Dato de pruebas locales.)

**¿Qué es «Por confirmar» y qué es la confirmación automática?**
Es el estado de una factura leída de PDF o foto: el sistema la leyó, pero falta confirmar que la leyó bien. El administrador puede encender un interruptor con un umbral (90 % por omisión): si todos los campos clave lo alcanzan, la lectura se confirma sola; apagado, todo va a «Por confirmar». Confirmar es solo la lectura: la clasificación sigue siendo del contador.

**¿Qué validaciones hace del XML?**
Estructura contra el esquema oficial del SAT, que conceptos e impuestos sumen el total, que el UUID no se repita y que el RFC receptor corresponda al cliente.

**¿Cómo sabe si una factura está cancelada?**
Consulta el estado ante el SAT (vigente, cancelada o no encontrada), lo guarda con su fecha y reconsulta las del periodo abierto. Una cancelada no entra al resumen. Las facturas inventadas salen «no encontrada».

**¿Qué pasa si el servicio del SAT no responde?**
La consulta se reintenta con pausas; si sigue fallando, la factura queda sin consultar y se puede reconsultar con un botón.

**¿Maneja otras monedas?**
Sí: toma el tipo de cambio de la factura y muestra el equivalente en pesos, que es lo que entra al resumen. Si falta el tipo de cambio, avisa.

## 4. Clasificación

**¿Cómo clasifica una factura?**
Por cada concepto, en este orden: clave asignada a mano, regla por emisor, regla base por palabra clave (430), sugerencia por la división de la clave del SAT y, si nada aplica, sin clasificar.

**¿El sistema usa inteligencia artificial?**
Todavía no: se decidió dejarla para una fase posterior. La clasificación actual se hace con reglas y claves del SAT, que son exactas y repetibles. La integración de IA está planeada al final y siempre con aprobación del contador.

**¿Puede el contador corregir una clasificación?**
Sí: aprobar, corregir (se guarda el historial con quién, cuándo, de qué a qué y por qué) o rechazar. Al corregir, el sistema ofrece crear una regla para ese emisor, que se crea solo si el contador acepta.

**¿Cómo se manejan las deducciones y el IVA acreditable?**
Cada categoría trae una marca de deducible y cada factura puede cambiarla. El IVA acreditable sigue una regla única (por ejemplo, tasa 0 % y tasa fronteriza del 8 % se tratan por separado).

**¿Qué son las reglas por emisor?**
Una instrucción «las facturas de este RFC siempre van a esta categoría». Se aplican antes de las reglas base.

## 5. Alertas y revisión

**¿Qué alertas muestra?**
Monto atípico respecto al historial del emisor, posible factura repetida con otro UUID, pago en efectivo sobre el límite (2,000 pesos por omisión, configurable), emisor nuevo, PPD sin complemento de pago y emisor en la lista 69-B.

**¿Qué es la lista 69-B?**
Es una lista pública del SAT (artículo 69-B del Código Fiscal) de contribuyentes que detectó facturando operaciones inexistentes. Si un proveedor aparece como Presunto o Definitivo, sus facturas pueden dejar de ser deducibles. El sistema avisa en la factura, como alerta para revisar y no como acusación. Se carga en Configuración.

**¿Qué es una PPD sin complemento?**
Una factura pagada en parcialidades o diferida que debería tener un complemento de pago relacionado y no lo tiene. El sistema lo avisa.

## 6. Resumen, exportación y cierre

**¿Qué trae el resumen del periodo?**
Por cliente y mes: ingresos, gastos, IVA trasladado y acreditable y retenciones, por categoría, y cuántas facturas quedan fuera y por qué.

**¿Qué facturas no entran al resumen?**
Las canceladas, las duplicadas, las que siguen por revisar o por confirmar, las de tipo pago y las que el contador rechazó. Se muestran con su motivo.

**¿Qué es la estimación de IVA?**
IVA trasladado menos acreditable, marcado claramente como preliminar y no definitivo, y fuera de las exportaciones.

**¿Cómo se exporta?**
A Excel, CSV y PDF, con el resumen y el detalle. Cada exportación queda en la bitácora.

**¿Qué pasa al cerrar un periodo?**
No se puede cerrar con facturas por revisar o por confirmar. Una vez cerrado, no se reabre; cambiar una factura aprobada de ese periodo exige un motivo que queda en la bitácora.

## 7. Seguridad y control de acceso

**¿Cómo se aísla la información entre clientes y despachos?**
Con seguridad a nivel de fila en la base de datos (RLS): cada persona solo ve lo de su despacho y, si es contador o auxiliar, solo los clientes que el administrador le asignó. Hay pruebas automáticas de ese aislamiento.

**¿Quién puede asignar clientes a un auxiliar o contador? ¿Hay un máximo?**
Solo el administrador, desde «Clientes» en la lista de usuarios. No hay máximo. Una persona nueva entra sin clientes y no ve ninguna factura hasta que se los asignan.

**¿Qué es el portal del cliente?**
Un rol que entra solo a su propia página: sube archivos y ve el estado de los suyos. No ve clasificaciones, notas internas, la bitácora ni a otros clientes.

**¿Qué es la verificación en dos pasos?**
Además de la contraseña, la persona escribe un código de 6 dígitos que genera una app en su teléfono. El administrador puede exigirla por persona. (Construida con el sistema de códigos de Supabase; falta probarla con una cuenta real.)

**¿Qué significa «Quitar su app de códigos»?**
Es la opción para cuando una persona perdió o cambió su teléfono: elimina la app de códigos que tenía vinculada para que pueda vincular una nueva en su siguiente inicio de sesión. No cambia su contraseña ni borra su cuenta. Solo la hace el administrador y pide confirmación; mientras no vincule una nueva app, entra solo con su contraseña, salvo que los dos pasos estén marcados como obligatorios, en cuyo caso se le pedirá configurarla de nuevo.

**¿Qué son los «archivos bloqueados al subir» o rechazados?**
Archivos que la revisión de seguridad detuvo al subirse (posible virus, tipo no permitido o tamaño excesivo). No se guardan; solo queda la constancia con el nombre, el tamaño, el origen y el motivo.

**¿Se puede alterar la bitácora?**
No. La base de datos rechaza cualquier modificación o borrado, incluso del administrador. Registra quién subió, corrigió, aprobó, exportó y cerró.

**¿Se guardan las contraseñas temporales?**
No. La contraseña temporal se muestra una sola vez al administrador y no se guarda ni se anota en la bitácora; solo queda registrado que se restableció.

**¿Dónde viven las claves secretas?**
Solo en el servidor. Hay una prueba automática que verifica que la clave de servicio no llegue al navegador.

## 8. Alcance, límites y honestidad

**¿Qué se probó y qué no?**
Hay más de 500 pruebas automáticas que pasan. Lo que falta es probar todo el flujo en pantalla con datos reales y medir rendimiento y precisión fuera de las pruebas locales. (Dato a actualizar al terminar la revisión.)

**¿Qué requisitos del documento original quedaron fuera?**
El aviso de privacidad y los derechos ARCO (por ser un proyecto escolar no público) y la inteligencia artificial (pospuesta). Se puede explicar como decisión de alcance.

**¿Y el correo electrónico dedicado por cliente?**
Está construido, pero quedó pospuesto: falta configurar un dominio y un servicio de correo entrante. El enlace con contraseña cubre la recepción sin cuenta.

**¿Escala a muchas facturas?**
Con pruebas locales y 100 mil facturas, algunas consultas tardan más de 2 segundos; hay una propuesta de mejora sin aplicar. Para 1,500 pendientes la bandeja responde en unas décimas de segundo. Las pruebas con grandes volúmenes quedaron en segundo plano.

**¿Qué tecnología usa?**
Next.js 16 y React 19 con TypeScript, Tailwind 4, y Supabase (base de datos Postgres con seguridad por fila, autenticación y almacenamiento). Se publica en Vercel.

**¿Cuánto tiempo conserva las facturas?**
Cinco años contados desde el 30 de abril del año siguiente a su emisión, como regla de retención; se pueden exportar o eliminar los datos de un cliente al terminar la relación. El inicio del plazo es un supuesto que debe validar un contador.

**¿Una factura cancelada es un «error»?**
No debería serlo: es una factura bien leída que el SAT marca como cancelada y por eso no entra al resumen. Hoy el sistema la cuenta como «Con error», lo cual es una observación por corregir (C-04 en `observaciones-revision.md`).

**¿Por qué una factura recibida dice «Ingreso»?**
Porque «Ingreso» es el tipo de comprobante del CFDI: lo que el emisor registró al venderle al cliente. Para el cliente del despacho, esa misma factura es un gasto (el sistema lo dice como «Recibida: es un gasto del cliente»). Es una etiqueta que conviene aclarar en pantalla (C-08).

**¿Por qué sale «Prioridad alta: primera factura de este proveedor»?**
El sistema marca como prioritarias las facturas de un emisor que aún no tenía historial, para que el contador las mire con más cuidado. Con un cliente nuevo todas lo son, por eso se anotó como observación (C-07).

**¿Por qué el SAT dice «No encontrada» en las facturas de prueba?**
Porque están inventadas: el SAT no las conoce. En una factura real timbrada debe salir «Vigente» o «Cancelada».

**¿El objetivo es que el contador solo apruebe o que se aprueben solas?**
El objetivo es que el contador solo apruebe: el sistema hace todo el trabajo previo (recibir, leer, validar, proponer) y el contador decide. Hoy cada factura la aprueba una persona (una por una o en lote) y no se aprueban solas, porque el documento de requisitos exige la aprobación de un contador. Lo que sí es automático es confirmar la lectura de un PDF o foto cuando su confianza supera el umbral. La aprobación automática de la clasificación se plantea como una mejora futura con condiciones estrictas.

**¿Por qué pide confirmación al aprobar?**
Porque una factura aprobada queda fija: ya no se puede corregir sin motivo y entra al resumen. La confirmación evita aprobar por error.

**¿Qué pasa al rechazar una factura?**
Se pide un motivo (hasta 200 caracteres). La factura sale de la clasificación y del resumen, se conserva con su motivo y queda en la bitácora.

**¿Qué pasa al corregir una categoría?**
Se guarda el cambio con quién, cuándo y de qué a qué, y se ofrece crear una regla para ese emisor; la regla solo se crea si el contador la acepta.

**¿Cómo se cierra un periodo?**
Con un asistente de cuatro pasos: consultar al SAT las facturas del mes, comprobar que no queden pendientes, guardar una copia opcional del resumen y cerrar. Al cerrar, el resumen queda fijo y el periodo no se puede reabrir; cualquier cambio posterior a una factura exige un motivo que queda en la bitácora.

**¿Se puede cerrar un periodo con facturas pendientes?**
No: todas deben estar aprobadas o rechazadas, y ninguna por confirmar.

**¿Qué se anota en la bitácora?**
Cada subida, aprobación, corrección (con cuántos conceptos), rechazo (con su motivo), regla creada o borrada, consulta al SAT, exportación, cierre de periodo, cambio de rol, restablecimiento de contraseña y más. Se puede filtrar por persona, acción, cliente, fechas y texto, y exportar a CSV.

**¿Qué pasa si llega una factura de un mes ya cerrado?**
Llega como pendiente y el resumen cerrado no cambia. Para aprobarla, corregirla o rechazarla hay que escribir un motivo (mínimo 5 letras) que queda en la bitácora con el nombre de quien decide.

**¿Cómo se reparte una factura que llega sin elegir cliente?**
Por el RFC: si el emisor o el receptor es un cliente del despacho, va a su repositorio. Si no coincide con ninguno, queda en «Sin cliente» hasta que el administrador o el contador la asigne (se comprueba que el RFC corresponda) o la descarte con un motivo; descartar no borra el archivo.

**¿Se podría integrar inteligencia artificial? ¿Cuánto tardaría y habría una opción gratuita?**
Sí. Una prueba de concepto (sugerir la categoría de los conceptos que las reglas no resuelven, con confianza y explicación) tomaría de 8 a 12 horas y una versión completa de 20 a 25. Hay opciones gratuitas con límites (por ejemplo la capa gratuita de Gemini o de Groq, o un modelo local), pero las gratuitas no garantizan que los datos no se usen para entrenar, así que con facturas reales haría falta un proveedor de pago con condiciones de no entrenamiento (RNF-13). En todos los casos el contador sigue aprobando y el sistema vuelve a las reglas si la IA falla o se agota el límite.

**¿Por qué la consulta al SAT debe hacerse antes de cerrar?**
Porque una factura cancelada después del cierre cambiaría un resumen que ya quedó fijo. Consultar justo antes de cerrar garantiza que las canceladas ya salieron del resumen.

<!-- Agregar aquí las preguntas nuevas que vayan saliendo durante la revisión. -->
