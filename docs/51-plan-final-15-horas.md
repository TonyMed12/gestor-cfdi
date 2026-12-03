# Plan final: lo que falta, lo que sobra y cómo repartirlo

Corte: 2 de diciembre de 2026. Quedan unas 15 horas para la entrega.

**Alcance:** Proyecto escolar, no público. Por decisión del dueño: no hay aviso de privacidad ni solicitudes ARCO, y las pruebas con cantidades enormes de facturas pasan a segundo plano. Lo importante es que el flujo funcione de principio a fin y tenga lo necesario.

## 1. Hecho

- main unificado con la rama final (pendientes-y-diseno) y publicado en GitHub.
- Scripts de Supabase 27 al 43 ejecutados (por el dueño).
- Quitados el aviso de privacidad y las solicitudes ARCO: pantallas, menú, enlaces, paso del alta de cliente, tarjeta en Datos del cliente, variables AVISO_* y pruebas.
- Bandeja de revisión limpia: sin datos de ejemplo (mock-data), sin la tarjeta de sugerencia automática que siempre marcaba 0. Sus filtros por cliente, periodo y tipo son reales.
- Verificación: tsc y eslint sin errores; 489 pruebas pasan, 0 fallan, 7 omitidas.

## 2. Recibir por correo electrónico

**Qué ya está hecho.** El código completo: cada cliente genera su dirección facturas+alias@dominio, un webhook (/api/correo/entrante) recibe el correo, pasa cada adjunto por la subida normal (revisor de seguridad, lectura, SAT, clasificación) y la ficha muestra «Últimos correos». El script 42 ya está ejecutado.

**Qué falta.** Solo configuración: (1) CORREO_ENTRANTE_DOMINIO, (2) CORREO_ENTRANTE_SECRETO de 24 caracteres o más, (3) la aplicación con una dirección pública y (4) un servicio que reciba el correo y lo mande al webhook. El mensaje que ves sale porque falta la variable del dominio.

**¿Es viable?.** Sí, para la demostración. Hay dos caminos. Camino simple (recomendado para la entrega): poner un dominio cualquiera y el secreto, generar la dirección de un cliente y mandar el correo simulado con curl al webhook, con el formato genérico de docs/42 sección 5. Demuestra todo el recorrido sin contratar nada. Camino real: Postmark (o SendGrid/Mailgun) con su dirección de pruebas, que admite el «+» y no exige dominio propio, más la aplicación publicada (por ejemplo en Vercel) o un túnel, porque el servicio necesita una dirección que alcanzar. Límite: en Vercel un correo con adjuntos de más de unos 4.5 MB no llega.

**Dónde se ponen las variables.** Local: archivo .env.local. Publicado: variables de entorno del hospedaje; después, volver a desplegar.

## 3. Interruptor de confianza (por confirmar)

**Cómo está hoy.** Un XML siempre es exacto y entra directo. Todo lo leído de un PDF o de una foto queda en «Por confirmar» y una persona debe confirmarlo. Cada campo ya tiene una confianza de 0 a 100 (src/lib/confianza.ts); por debajo de 85 se marca para revisar.

**Lo que se propone.** Un interruptor en /configuracion (solo administrador) con un umbral, 90 % por omisión. ENCENDIDO: si TODOS los campos de la lectura (UUID, RFC, total, fecha) tienen confianza igual o mayor al umbral, la factura se confirma sola y pasa a la bandeja de revisión; si alguno queda por debajo, se queda en «Por confirmar». APAGADO: todo lo que no sea XML va a «Por confirmar», como hoy. En ambos casos se muestra el porcentaje de confianza.

**Qué se supone aquí.** Que «confirmar» es confirmar LA LECTURA (que el sistema leyó bien los datos). La aprobación de la clasificación sigue siendo del contador. Si se quiere que también la clasificación se apruebe sola, es otra decisión y cambia una regla central del proyecto (RN-05).

**Qué hay que tener en cuenta.** Con la precisión medida del OCR (UUID 72 %, RFC 83 %, total 90 %) casi ninguna foto superaría el 90 %. Un PDF con texto sí: sus campos traen 99 de confianza. Hay que guardar en la bitácora quién tenía el interruptor y que la confirmación fue automática, para que se distinga de una humana.

## 4. Para entender

**Lista 69-B.** Es una lista pública del SAT (artículo 69-B del Código Fiscal) de contribuyentes a los que detectó facturando operaciones que no existen (las llamadas «factureras»). Sus situaciones son: Presunto, Desvirtuado, Definitivo y Sentencia favorable. Si un proveedor está como Presunto o Definitivo, las facturas que recibiste de él pueden dejar de ser deducibles. El sistema compara el RFC del emisor con la lista y avisa en la factura. La lista se carga a mano en Configuración; mientras no se importe, no avisa nada.

**Por confirmar.** Es el estado de una factura leída de un PDF o de una foto: el sistema leyó los datos, pero hay que confirmar que los leyó bien antes de que entre a la revisión. Un XML nunca queda por confirmar.

**Bitácora y cierre de mes.** La bitácora nunca se puede modificar ni borrar, en ningún momento: la base de datos rechaza cualquier cambio, aun del administrador. El cierre de periodo es otra cosa: al cerrar el mes, las facturas aprobadas quedan protegidas; cambiar una exige escribir un motivo, que queda en la bitácora, y un periodo cerrado no se reabre. Para cerrar no debe haber facturas por revisar ni por confirmar.

## 5. Imprescindible (en este orden)

| # | Tarea | Qué hacer | Horas |
|---|---|---|---|
| 1 | Recorrer el flujo completo en pantalla | Con la base ya instalada: ingresar, subir el conjunto de pruebas/conjunto-resumen/, revisar, aprobar, ver el resumen, exportar y cerrar. Anotar todo lo que falle o confunda. Es lo primero: de aquí salen más tareas. | 2 |
| 2 | Usuarios: cambiar contraseña y rol | Hoy el inicio de sesión dice «pide al administrador una contraseña nueva» y no hay forma de hacerlo. Agregar en /usuarios: restablecer contraseña y cambiar rol (con confirmación y registro en bitácora). | 2 |
| 3 | Interruptor de confianza en Configuración | Nuevo, ver sección 3. Interruptor del administrador: ENCENDIDO, lo leído con confianza igual o mayor al umbral (90 %) se confirma solo; APAGADO, todo lo que no sea XML va a «Por confirmar». Mostrar el porcentaje de confianza en la lista y en la ficha. | 3 |
| 4 | Recibir por correo electrónico | Ver sección 2. Poner CORREO_ENTRANTE_DOMINIO y CORREO_ENTRANTE_SECRETO, probar con curl, y decidir si se contrata el servicio de correo o se demuestra solo con el webhook. Cambiar el mensaje «pídeselo a quien administra la instalación» por uno que entienda un contador. | 2 |
| 5 | Archivos «sin cliente»: asignar o quitar | La bandeja de entrada no tiene botón para asignar un archivo sin cliente a uno existente ni para descartarlo. | 1.5 |
| 6 | Unificar nombres de lo mismo | «Excluida» / «Fuera del resumen» / «Rechazada»; «Clasificado» (archivo) / «Aprobada» (factura); «Resúmenes por periodo» (menú) / «Resumen del periodo» (pantalla); «PPD sin complemento» / «PPD sin complemento de pago»; «Fecha de certificación» / «Fecha de timbrado». | 1.5 |
| 7 | Suavizar mensajes técnicos | Quitar «falta ejecutar supabase/37-…» y nombres de variables de entorno de lo que ve un contador. Dejarlos solo en la documentación. | 1 |
| 8 | Dependencias vulnerables | npm audit: 1 crítica (cross-spawn, transitiva) y 8 moderadas, entre ellas fast-xml-parser, que sí se usa directamente. Actualizar, correr las pruebas y confirmar que sigue leyendo CFDI. | 1 |
| 9 | Comprobar la búsqueda por folio fiscal | En la bandeja y en el repositorio del cliente: UUID completo y parcial, que lleve a la factura y que muestre el equivalente en pesos. | 1 |
| 10 | Actualizar el guion y los manuales | Quitar privacidad y ARCO de docs/49 (guion), 07, 08, 14, 20 y 50. Agregar el interruptor de confianza al guion. | 1 |
| 11 | Ensayar la demostración | Seguir docs/49 completo con cronómetro. Dejar preparado el material de la carpeta DEMO. | 1.5 |

## 6. Si hay tiempo

- Bitácora: buscador y filtros; registrar reconsultar al SAT, reintentar lectura, editar cliente y generar enlace.
- Borrar categorías; editar o borrar las propias de un cliente.
- Tablero: mostrar las alertas de anomalías y de la lista 69-B.
- Importar la lista 69-B en /configuracion (hace falta el CSV oficial del SAT).
- Revisar la vista previa del PDF con la política de contenido (CSP) de next.config.ts.
- Bandeja con muchos pendientes (tope de 1,000 filas de Supabase).
- Capturas del manual de usuario (46) si queda tiempo.

## 7. Se omite

- Aviso de privacidad y solicitudes ARCO (ya quitados). Las columnas aviso_* que dejó el script 40 siguen en la base sin usarse; no estorban.
- Pruebas con 100 mil facturas y la propuesta de políticas RLS rápidas.
- Precisión del OCR con escaneos reales.
- Despliegue con HTTPS, respaldos y mediciones de disponibilidad, salvo lo necesario para la demostración.
- Eliminar clientes con cuenta de portal.

## 8. Cómo repartir

| Persona | Tareas | Nota |
|---|---|---|
| A | Tareas 1 y 11 | Recorrido en pantalla y ensayo. Debe empezar de inmediato: lo que encuentre alimenta a los demás. |
| B | Tareas 2 y 5 | Usuarios (contraseña y rol) y archivos sin cliente. Tocan /usuarios y /entrada. |
| C | Tareas 3 y 4 | Interruptor de confianza y correo entrante. Tocan configuración, lectura y la ficha del cliente. |
| D | Tareas 6, 7, 8, 9 y 10 | Nombres, mensajes, dependencias, folio fiscal y documentos. |

Las tareas 3 y 4 de C y la 2 de B no tocan los mismos archivos. A debe empezar primero.
