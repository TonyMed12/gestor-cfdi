# Lista completa de tareas pendientes

Corte: 2 de diciembre de 2026. Quedan unas 15 horas para la entrega.

**Alcance:** Proyecto escolar, no público. Por decisión del dueño: no hay aviso de privacidad ni solicitudes ARCO, no se usa IA y las pruebas con cantidades enormes de facturas pasan a segundo plano. Lo importante es que el flujo funcione de principio a fin y cubra lo que pide el documento de requisitos. Los scripts de Supabase 27 al 43 ya están ejecutados.

**Estado:** «Construido» significa que existe en el código y tiene pruebas automáticas (489 pasan). Nada se ha probado todavía en pantalla contra Supabase real: eso es la tarea T1.

## 1. Tareas

### Bloque 1. Probar el flujo (empezar ya)

| Id | Tarea | Qué hacer | Horas | Quién |
|---|---|---|---|---|
| T1 | Recorrer el flujo completo en pantalla | Ingresar, subir el conjunto pruebas/conjunto-resumen/, revisar, aprobar, ver el resumen, exportar y cerrar. Anotar lo que falle o confunda; de aquí salen más tareas. | 2 | A |
| T2 | Ensayar la demostración | Seguir docs/49 completo con cronómetro y dejar lista la carpeta DEMO. Se hace al final, con todo lo demás integrado. | 1.5 | A |

### Bloque 2. Lo que falta para que funcione

| Id | Tarea | Qué hacer | Horas | Quién |
|---|---|---|---|---|
| T3 | Usuarios: restablecer contraseña y cambiar rol | Hoy el inicio de sesión dice «pide al administrador una contraseña nueva» y no existe cómo. Agregar ambas acciones en /usuarios, con confirmación y registro en bitácora. | 2 | B |
| T4 | Archivos «sin cliente»: asignar o descartar | En la bandeja de entrada, botón para asignar el archivo a un cliente existente o descartarlo. | 1.5 | B |
| T5 | Interruptor de confianza en Configuración | Ver sección 3. Encendido: lo leído con todos sus campos con confianza igual o mayor al umbral (90 %) se confirma solo. Apagado: todo lo que no sea XML va a «Por confirmar». Mostrar el porcentaje en la lista y en la ficha, y dejar en la bitácora que fue confirmación automática. | 3 | C |
| T6 | Correo entrante para la demostración | Poner CORREO_ENTRANTE_DOMINIO y CORREO_ENTRANTE_SECRETO, crear scripts/simular-correo.mjs que mande un correo de prueba con un XML al webhook, y cambiar el mensaje «pídeselo a quien administra la instalación» por uno claro. Si se contrata un servicio, ver sección 2. | 2 | C |
| T7 | Cargar la lista 69-B del SAT | En /configuracion usar «Descargar de la dirección oficial» (el archivo está disponible, 4.5 MB) o subir el CSV. Comprobar que una factura de un emisor en la lista muestre el aviso en la bandeja y en la revisión. | 0.5 | D |
| T8 | Correo del cliente para el aviso de faltantes (RF-49) | La tabla clientes no guarda correo ni teléfono, y el aviso al cliente sale sin destinatario. Agregar el campo y usarlo. | 1 | B |
| T9 | Atajos de teclado en la revisión (RNF-18) | Aprobar, rechazar, corregir y pasar a la siguiente factura con el teclado, para revisar en menos de 15 segundos. | 1.5 | C |

### Bloque 3. Calidad y claridad

| Id | Tarea | Qué hacer | Horas | Quién |
|---|---|---|---|---|
| T10 | Unificar nombres de lo mismo | «Excluida» / «Fuera del resumen» / «Rechazada»; «Clasificado» (archivo) / «Aprobada» (factura); «Resúmenes por periodo» / «Resumen del periodo»; «PPD sin complemento» / «PPD sin complemento de pago»; «Fecha de certificación» / «Fecha de timbrado». | 1.5 | D |
| T11 | Suavizar mensajes técnicos | Quitar «falta ejecutar supabase/37-…» y nombres de variables de entorno de lo que ve un contador; dejarlos solo en la documentación. | 1 | D |
| T12 | Dependencias vulnerables | npm audit: 1 crítica (cross-spawn, transitiva) y 8 moderadas, entre ellas fast-xml-parser, que se usa directamente. Actualizar y volver a correr las pruebas. | 1 | D |
| T13 | Comprobar la búsqueda por folio fiscal (RF-08) | En la bandeja y en el repositorio del cliente: UUID completo y parcial, que lleve a la factura y que muestre el equivalente en pesos. | 1 | D |
| T14 | Actualizar el guion y los manuales | Quitar privacidad y ARCO de docs/49, 07, 08, 14, 20 y 50. Agregar el interruptor de confianza y el correo al guion. | 1 | D |

### Bloque 4. Lo que estaba como «si hay tiempo» (se hace todo)

| Id | Tarea | Qué hacer | Horas | Quién |
|---|---|---|---|---|
| T15 | Bitácora: buscador, filtros y más acciones | Buscar y filtrar por persona, acción, cliente y fecha. Registrar también reconsultar al SAT, reintentar lectura, editar cliente, generar enlace y los cambios de categorías, claves, reglas y usuarios. Mostrar bien los registros que no reconoce. | 3 | B |
| T16 | Categorías: borrar, y editar o borrar las propias de un cliente (RF-29) | Hoy solo se pueden crear. Impedir borrar una categoría que tenga facturas, o pedir a cuál moverlas. | 2 | B |
| T17 | Tablero: alertas de anomalías y de la lista 69-B | Mostrar cuántas facturas tienen alertas y cuáles emisores están en la lista, con enlace a cada una. | 1.5 | D |
| T18 | Vista previa del PDF con la política de contenido (CSP) | Abrir el PDF original incrustado desde Supabase y comprobar que next.config.ts no lo bloquea. | 0.5 | A |
| T19 | Bandeja con muchos pendientes | Con más de 1,000 pendientes, getFacturasPorRevisar pide todas de una vez y Supabase corta en 1,000. Contar y ordenar en la base. | 1.5 | C |
| T20 | Capturas del manual de usuario | Tomar las 46 capturas que pide docs/08 y cotejar los textos con las pantallas. Dejarlo para el final. | 3 | A |

### Bloque 5. Brechas contra el documento de requisitos (opcionales)

| Id | Tarea | Qué hacer | Horas | Quién |
|---|---|---|---|---|
| T21 | Proponer una regla al corregir (RF-37) | Al corregir la categoría de una factura, ofrecer «crear una regla para este emisor» para que el contador la apruebe. | 2 | C |
| T22 | % de sugerencias aceptadas sin cambios (RNF-06) | Medir por cliente y por mes cuántas propuestas del sistema (regla o clave) aprueba el contador sin cambiarlas. Mostrarlo en el tablero. | 2 | C |
| T23 | Fotos giradas en el OCR (RF-16) | Detectar y enderezar imágenes giradas 90 o 180 grados antes de leerlas. | 2 | C |

Suma: 38 horas de trabajo entre cuatro personas.

## 2. Correo entrante gratis

**Recomendación para la demostración.** No contratar nada: usar el webhook con un correo simulado (T6). El recorrido que se demuestra es el mismo (dirección del cliente, adjuntos, lectura, SAT, clasificación y «Últimos correos») y no depende de un dominio, de DNS ni de que la app esté publicada.

**Si se quiere correo real.** Postmark es el más simple: su dirección de pruebas admite el «+» y no pide dominio propio. Su plan gratuito (100 correos al mes) existe, pero las fuentes que consulté no coinciden en si incluye recibir correo: hay que confirmarlo en su página de precios antes de contar con él. Con cualquier servicio hace falta que la app tenga una dirección pública (publicada o con un túnel) y el límite de Vercel de unos 4.5 MB por petición.

**Lo que no es gratis de verdad.** SendGrid y Mailgun piden dominio propio con registro MX; Cloudflare Email Routing es gratis pero también necesita un dominio y un programa intermedio.

## 3. Interruptor de confianza (por confirmar)

**Cómo está hoy.** Un XML siempre es exacto y entra directo. Todo lo leído de un PDF o de una foto queda en «Por confirmar» hasta que una persona lo confirme (RN-06: no entra al resumen mientras tanto). Cada campo ya tiene una confianza de 0 a 100; por debajo de 85 se marca para revisar.

**Lo que se propone.** Un interruptor en /configuracion (solo administrador) con un umbral, 90 % por omisión. Encendido: si todos los campos de la lectura (UUID, RFC, total y fecha) llegan al umbral, la lectura se confirma sola; si alguno queda abajo, se queda en «Por confirmar». Apagado: todo lo que no sea XML va a «Por confirmar». En ambos casos se muestra el porcentaje.

**Qué se supone.** Que «confirmar» es confirmar la lectura (que el sistema leyó bien), no aprobar la clasificación, que sigue siendo del contador (RN-05). El documento de requisitos plantea esta misma duda como pregunta abierta de la sección 4.

**Qué hay que tener presente.** Con la precisión medida del OCR casi ninguna foto llegaría al 90 %; un PDF con texto sí, porque sus campos traen 99. La confirmación automática debe quedar en la bitácora marcada como tal, para distinguirla de una humana.

## 4. Qué falta frente a los requisitos originales

| Grupo | Cumple | Parcial | Falta | Omitido o sin IA | Detalle |
|---|---|---|---|---|---|
| RF 1 a 50 (funcionales) | 40 | 6 | 2 | 2 | Parcial: RF-03 (correo sin configurar), RF-10 (sin complemento de nómina), RF-16 (fotos giradas), RF-24 (69-B sin cargar), RF-29 (categorías sin borrar), RF-49 (cliente sin correo). Falta: RF-37 (proponer regla), RF-44 (estimación de IVA, «podría»). Sin IA: RF-33 y RF-38. |
| RNF 1 a 25 (no funcionales) | 10 | 8 por medir | 2 | 5 | Por medir con el sistema real: RNF-01, 02, 03, 05, 07, 15, 16, 17. Falta: RNF-06 (aceptadas sin cambios) y RNF-18 (atajos). Omitidos: RNF-12 (privacidad) y los de IA 13, 20, 21 y 25. |
| RN 1 a 8 (reglas de negocio) | 8 | 0 | 0 | 0 | Con el interruptor de confianza, RN-06 cambia: lo confirmado solo entraría al resumen. Hay que dejarlo claro en pantalla. |

- La prioridad «Debe» del documento incluía RNF-12 (privacidad), que se quitó por decisión del dueño: conviene decirlo al presentar.
- RNF-05 (OCR al 95 %) no se cumple con las pruebas sintéticas; el diseño lo cubre con «Por confirmar» y con el interruptor de la sección 3.
- RNF-04 (100 % de coincidencia en XML) se probó con 68 XML sintéticos; el documento pide XML reales. Hay XML reales en la carpeta facturas2 del proyecto que se pueden sumar.

## 5. Se omite

- Aviso de privacidad y solicitudes ARCO (RNF-12): ya quitados por decisión del dueño. Las columnas aviso_* del script 40 quedan sin uso en la base.
- Todo lo de IA (RF-33, RF-38, RNF-13, RNF-20, RNF-21, RNF-25): descartado por decisión del dueño.
- Estimación preliminar de IVA (RF-44): el documento la marca como «podría».
- Interpretar el complemento de nómina (parte de RF-10): hoy se reconoce el tipo Nómina pero no se lee su complemento.
- Pruebas con 100 mil facturas y políticas RLS rápidas (RNF-03).
- Mejorar la precisión del OCR a 95 % (RNF-05): hoy UUID 72 %, RFC 83 %, total 90 %. Por eso existe «Por confirmar».
- Despliegue con HTTPS, respaldos y medición de disponibilidad (RNF-07, 15, 16), salvo lo necesario para la demostración.
- Eliminar clientes con cuenta de portal (D5).

## 6. Reparto

| Persona | Tareas | Nota |
|---|---|---|
| A | T1, T2, T18, T20 | Probar, ensayar y documentar con capturas. T1 empieza de inmediato. |
| B | T3, T4, T8, T15, T16 | Usuarios, archivos sin cliente, correo del cliente, bitácora y categorías. |
| C | T5, T6, T9, T19, T21, T22, T23 | Interruptor de confianza, correo, atajos, bandeja y OCR. |
| D | T7, T10, T11, T12, T13, T14, T17 | 69-B, nombres, mensajes, dependencias, folio fiscal, documentos y tablero. |
