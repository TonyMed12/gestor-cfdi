# Guion de la demostración final (N3)

Tarea N3 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (S4-11).

**Criterio de aceptación:** el ensayo se hace con datos de prueba y dura lo que dura la presentación.

**Duración:** 20 minutos de demostración más 5 de preguntas. Si la presentación dura otra cosa, usa la columna «versión de 10 min» de la sección 3. **Estado:** el guion está escrito; el ensayo cronometrado no se ha hecho (sección 6).

La historia que se cuenta es la de la sección 0 del documento 14: el despacho **recibe**, el sistema **lee y valida**, **reparte**, **clasifica**, el contador **aprueba**, el sistema **resume**, **exporta y cierra**, y todo queda en la **bitácora**.

## 1. Papeles

| Papel | Qué hace |
|---|---|
| Presentador | Habla y conduce. No toca el teclado |
| Operador | Maneja la aplicación. Tiene abiertas las pestañas en orden |
| Apoyo | Lleva el cronómetro, avisa «faltan 2 minutos» por sección y tiene listo el plan B |

## 2. Preparación

### Un día antes

- [ ] Base **de demostración** (un proyecto de Supabase aparte, nunca la del despacho), instalada con el [manual](07-manual-instalacion.md) y con todos los scripts al día.
- [ ] Aplicación publicada y `https://…/api/salud` en verde. Además, la aplicación corriendo en la computadora del operador (`npm run dev`) apuntando a la misma base: es el plan B.
- [ ] Usuarios creados y probados: **administrador** (con dos pasos activados), **contador**, **auxiliar**.
- [ ] Tres clientes dados de alta. Sirve el conjunto de `pruebas/conjunto-resumen/` (lee su `LEEME.md`): el RFC del cliente es `CEJ190312AB1` («Consultores Ejemplo SC»). Los otros dos clientes solo necesitan existir, con un par de facturas ya aprobadas, para que el tablero no se vea vacío.
- [ ] **Cliente principal, mes de octubre de 2026, ya trabajado a la mitad:** sube antes ocho de los once XML de `pruebas/conjunto-resumen/xml/` y aprueba cinco. Deja tres en la bandeja.
- [ ] **Carpeta «DEMO» en el escritorio** con lo que se subirá en vivo:
  - `1-lote/`: los tres XML restantes del conjunto (incluye `08-cancelada.xml` y `11-internet-dolares.xml` si no se subieron).
  - `2-duplicado.xml`: copia de uno ya subido.
  - `3-ajeno.xml`: un XML cuyo RFC no es de ningún cliente (cambia el RFC en una copia; no validará el sello, pero sirve para mostrar el rechazo).
  - `4-factura.pdf`: un PDF con texto de una factura, de menos de 4 MB.
  - `5-escaneo.jpg`: una foto legible de una factura, de menos de 4 MB (solo si se va a mostrar el OCR).
- [ ] Un periodo anterior (septiembre de 2026) **cerrado**, para mostrar el candado.
- [ ] **Lista 69-B** cargada en Configuración, y en la carpeta DEMO un XML de prueba cuyo emisor esté en ella.
- [ ] Enlace de envío del cliente generado, con su contraseña anotada.
- [ ] Capturas de pantalla de cada paso y un video del flujo completo (plan B).
- [ ] Respaldo de la base de demostración después de prepararla: si un ensayo la ensucia, se restaura.

Aviso: el estado ante el SAT de facturas inventadas será «no encontrada». Dilo antes de que lo pregunten, o usa dos o tres facturas reales del propio equipo.

### Treinta minutos antes

- [ ] Internet probado, y el teléfono listo para compartir datos.
- [ ] Sesiones abiertas: navegador normal como **contador**; ventana de incógnito como **administrador**; otro navegador sin sesión para el enlace del cliente.
- [ ] Pestañas en orden: tablero, cliente principal, bandeja, resumen, bitácora.
- [ ] Zoom del navegador al 125 %, notificaciones apagadas, carpeta DEMO abierta.
- [ ] Una subida de prueba de un XML a un cliente secundario, para «calentar» la aplicación (la primera lectura tras un rato sin uso tarda más).

## 3. Guion

| # | Sección | 20 min | Versión de 10 min |
|---|---|---|---|
| 1 | El problema y el recorrido | 1:30 | 1:00 |
| 2 | Recibir | 3:00 | 1:30 |
| 3 | Leer, validar y repartir | 3:00 | 1:30 |
| 4 | Clasificar y aprobar | 4:00 | 2:30 |
| 5 | Resumen del periodo | 3:00 | 2:00 |
| 6 | Exportar y cerrar | 2:30 | 1:00 |
| 7 | Bitácora, roles y seguridad | 2:00 | 0:30 (solo bitácora) |
| 8 | Cierre | 1:00 | — |
| | **Total** | **20:00** | **10:00** |

### 1. El problema y el recorrido (1:30)

- **Se dice:** «Un despacho recibe cada mes cientos de facturas por WhatsApp y USB, y las captura a mano. Este sistema las recibe, las lee, propone su clasificación y arma el resumen del mes. La decisión fiscal siempre es del contador: nada queda firme sin su aprobación.»
- **Se muestra:** el tablero, ya con sesión iniciada. Señalar los tres clientes y sus pendientes.

### 2. Recibir (3:00)

1. Abrir el cliente principal y subir la carpeta `1-lote/` completa. **Decir** mientras carga: «Acepta XML, PDF, imágenes y ZIP».
2. En el otro navegador, abrir el **enlace de envío**, poner la contraseña y subir un archivo como lo haría el cliente, sin cuenta. **Decir:** «El cliente no ve nada del despacho: solo sube».
3. Mencionar la bandeja de entrada del despacho: ahí se asigna o se descarta lo que llegó sin cliente.

### 3. Leer, validar y repartir (3:00)

1. Volver al cliente: los archivos ya están leídos. Abrir uno y mostrar los datos del comprobante y el estado ante el SAT.
2. Subir `2-duplicado.xml`: el sistema lo rechaza. **Decir:** «Un folio fiscal existe una sola vez por cliente».
3. Subir `3-ajeno.xml`: se rechaza con su motivo. **Decir:** «Cada XML se valida contra el esquema oficial del SAT, se revisa que las sumas cuadren y que el RFC sea del cliente; una factura recibida solo va al cliente cuyo RFC es el receptor».
4. Mostrar la factura **cancelada**: queda fuera de los resúmenes.
5. En **Configuración** (administrador), mostrar el interruptor de **confirmación automática** y su confianza mínima: apagado, todo PDF o foto queda «Por confirmar». Subir `4-factura.pdf` y mostrar los campos leídos con su nivel de confianza. **Decir:** «Si llega el XML, el XML manda sobre el PDF».

### 4. Clasificar y aprobar (4:00)

1. Abrir la **bandeja**: ordenada por prioridad. Señalar por qué una está arriba («primera factura de este proveedor» o «conceptos sin categoría»).
2. Abrir la factura del emisor de la lista 69-B y señalar su aviso. Abrir una factura: cada concepto trae su categoría propuesta y de dónde salió (clave asignada, regla por emisor, regla base). **Aprobar.**
3. Abrir otra, **corregir** la categoría de un concepto y aprobar. **Decir:** «La corrección queda en el historial y, si quiero, como regla para la próxima».
4. **Rechazar** una con motivo.
5. Buscar una factura por un fragmento de su folio fiscal y usar un filtro (por emisor o por monto).

### 5. Resumen del periodo (3:00)

1. **Resumen** > cliente principal > octubre de 2026.
2. Recorrer: ingresos, gastos, IVA trasladado y acreditable, retenciones, por categoría.
3. **Decir y señalar:** «La cancelada, la rechazada y las que están por confirmar no entran. La de dólares entra convertida con el tipo de cambio de su fecha».
4. Comparar un total con la cifra esperada del conjunto (`pruebas/conjunto-resumen/esperado.json`), que se lleva anotada: «Estas cifras las calculamos a mano y coinciden».

### 6. Exportar y cerrar (2:30)

1. **Exportar** el resumen a Excel y a PDF; abrir el Excel dos segundos.
2. **Cerrar el periodo.** Intentar cambiar una factura del periodo cerrado: pide motivo y lo registra.
3. Mostrar septiembre, ya cerrado, con quién lo cerró y cuándo.

### 7. Bitácora, roles y seguridad (2:00)

1. En la ventana del **administrador**: **Bitácora**. Buscar lo que se acaba de hacer: subió, aprobó, corrigió, exportó, cerró, con usuario y hora. **Decir:** «No se puede modificar ni borrar».
2. **Usuarios:** los cuatro roles. Mencionar: el auxiliar captura pero no aprueba; cada contador ve solo sus clientes asignados; verificación en dos pasos; cada despacho solo ve lo suyo; todo viaja por HTTPS.

### 8. Cierre (1:00)

- **Se dice:** lo que quedó demostrado (el recorrido completo de un mes), los números medidos ([47-rendimiento-lectura.md](47-rendimiento-lectura.md): un XML se lee en menos de un segundo) y lo que sigue. Dar paso a preguntas.

## 4. Plan B

| Qué falla | Qué se hace | Quién |
|---|---|---|
| No hay internet en la sala | Compartir datos desde el teléfono. Si tampoco: video grabado | Apoyo |
| La aplicación publicada no carga | Cambiar a `http://localhost:3000` (ya está corriendo, misma base) y seguir sin comentarlo de más | Operador |
| Supabase no responde (ni publicada ni local funcionan) | Video grabado del flujo, con el presentador narrando sobre él | Apoyo |
| Una subida se queda pensando más de 15 segundos | Seguir con los archivos que ya estaban cargados desde la preparación; no esperar | Operador |
| Un archivo se rechaza y no era lo esperado | «Así se ve un rechazo», leer el motivo en voz alta y continuar con el siguiente | Presentador |
| El SAT no responde | Decirlo: «la consulta al SAT se reintenta sola; la factura queda sin consultar y no bloquea el trabajo» | Presentador |
| El PDF o el escaneo tarda o se lee mal | Mostrar el que se dejó ya leído en la preparación; es la sección que se recorta primero | Operador |
| La sesión caducó o pide el código de dos pasos | Tener el teléfono con la app de códigos a la mano; entrar de nuevo | Operador |
| Se va el tiempo | Recortar en este orden: PDF y escaneo (3.5), búsqueda y filtros (4.5), usuarios (7.2), enlace del cliente (2.2). Nunca recortar: aprobar, resumen, bitácora | Apoyo avisa |
| Alguien se equivoca de botón y cambia datos | Seguir. Para el siguiente ensayo, restaurar la base de demostración | — |

Regla general: nunca arreglar en vivo. Si algo no sale a la primera, se dice qué debía pasar, se enseña la captura y se sigue.

## 5. Preguntas probables

| Pregunta | Respuesta corta | Dónde está |
|---|---|---|
| ¿Qué pasa si se cae? | Monitoreo cada cinco minutos, alerta y meta de 99.5 % | [46](46-disponibilidad-y-monitoreo.md) |
| ¿Y si se pierden los datos? | Respaldo diario cifrado y restauración en menos de cuatro horas (procedimiento listo; simulacro pendiente si aún no se hizo) | [45](45-respaldos-y-restauracion.md) |
| ¿Aguanta muchas facturas? | Medido con 100 mil en una base de prueba local; ver resultados y pendientes | [48](48-carga-listados.md) |
| ¿Un despacho puede ver a otro? | No; hay pruebas automáticas de aislamiento | [17](17-aislamiento-entre-despachos.md) |
| ¿Cuánto tarda en leer? | Ver mediciones | [47](47-rendimiento-lectura.md) |
| ¿Usa inteligencia artificial? | La clasificación es por reglas; la IA es opcional y no decide | Documento 14, paquete K |

Responder con lo medido. Si algo no está medido o no está hecho, decirlo así.

## 6. Ensayos

Mínimo dos ensayos completos con cronómetro, el último en la sala o con el mismo proyector e internet. Después de cada uno, restaurar la base de demostración al estado de la sección 2.

| Fecha | Duración total | Sección más larga de lo planeado | Qué falló | Qué se cambió |
|---|---|---|---|---|
| *(pendiente)* | | | | |

**Qué no se pudo verificar:** este guion no se ha ensayado. Los tiempos por sección son una propuesta y se ajustan con el primer ensayo. Las pantallas se describen según el código y el documento 14; si un botón se llama distinto, manda la pantalla. Antes del primer ensayo hay que confirmar en la aplicación real cada paso de la sección 3, sobre todo: el rechazo del duplicado y del XML ajeno, la lectura del PDF, exportar a PDF y el cambio con motivo en un periodo cerrado. La tarea M5 (un mes de tres clientes comparado contra captura manual), de la que depende N3, no es parte de este trabajo.
