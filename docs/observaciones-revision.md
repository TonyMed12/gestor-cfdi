# Observaciones de la revisión

Lista viva de lo que se va viendo al recorrer el sistema. **Durante la revisión no se cambia código**: cada observación se anota aquí con dónde está, qué cambio se pide y cómo se sabe que quedó. Al final se aplican todas en un solo prompt (sección 4).

Reglas que valen para todas las observaciones:
- **Tamaños:** se conservan los de la escala del sistema (`text-display`, `text-title`, `text-subtitle`, `text-body`, `text-small`, `text-micro`) y las alturas mínimas de botón (40, 44 y 48 px). Ningún cambio los reduce.
- **Colores:** salen de los tokens de `src/app/globals.css` (acento `#0e7c66`, éxito, aviso, error, información, neutro). No se introducen colores sueltos. El texto debe cumplir contraste mínimo 4.5:1 y los bordes de campos y botones 3:1.
- **Solo modo claro y pantalla de PC** por ahora.
- Las animaciones respetan «reducir movimiento» (la regla ya está en `globals.css`).
- Cada cambio pasa `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build`.

Estados: **Pendiente** (anotada, sin aplicar) · **Decisión** (falta que el dueño elija) · **Aplicada**.

---

## 0. Objetivo del proyecto y nivel de automatización

**Objetivo:** que el contador **solo apruebe**: el sistema recibe, lee, valida, propone y ordena; el contador interviene únicamente para decidir (revisión por excepción). Hoy el contador aprueba o corrige **cada factura** (o varias en lote); ninguna factura se aprueba sola. Esa es la regla RN-05 del documento de requisitos («ninguna sugerencia se vuelve definitiva sin aprobación de una persona con rol de contador»). El mismo documento deja como **pregunta abierta** si se permite aceptar automáticamente las sugerencias de muy alta confianza.

Niveles de automatización:

| Nivel | Qué hace el sistema | Estado |
|---|---|---|
| 0 | Nada: captura manual | Es lo que el proyecto reemplaza |
| 1 | Lee y valida; el contador aprueba cada factura o un lote | **Hecho** (aprobar, corregir, rechazar, aprobar en lote) |
| 2 | Confirma solo la **lectura** de un PDF o foto cuando todos sus campos superan el umbral (90 %) | **Hecho** (interruptor de confianza, T5; por probar) |
| 3 | **Aprueba solo la clasificación** cuando se cumplen condiciones estrictas | **Sin hacer: requiere decisión D-03** |
| 4 | Sugiere con inteligencia artificial lo que las reglas no resuelven | Pospuesto |

**Propuesta para el nivel 3 (si el dueño lo autoriza):** interruptor del administrador, apagado por omisión, que apruebe solas únicamente las facturas que cumplan **todas**: XML (no PDF ni foto), estado SAT vigente, categoría por clave asignada a mano o regla por emisor (nunca por sugerencia de división), sin alertas (monto atípico, repetida, efectivo, 69-B, emisor nuevo), periodo abierto y monto menor a un tope configurable. Cada aprobación automática queda en la bitácora marcada como automática, se muestra «Aprobada automáticamente» en pantalla y el contador puede revisarla por muestreo y corregirla mientras el periodo esté abierto. El resto sigue pasando por el contador.

---

## 1. Observaciones del dueño

### O-01. Botones: animaciones y transiciones suaves, con colores que se distingan
- **Estado:** Pendiente.
- **Dónde:** `src/components/ui/Boton.tsx` (`clasesBoton`, `Boton`, `BotonEnlace`, hoy solo con `transition-colors`). También los botones sueltos que no usan ese componente: `src/components/Sidebar.tsx` (botón «Menú»), `src/components/BotonSalir.tsx`, `src/components/ui/Pestanas.tsx`, `src/components/ui/Ayuda.tsx`, `src/components/BuscadorUuid.tsx`, `src/app/usuarios/MenuUsuario.tsx` (elementos del menú «Acciones»), «Agregar un usuario», «Agregar cliente» y los botones de las tarjetas.
- **Observación:** los botones cambian de golpe y entre sus estados casi no se nota la diferencia.
- **Cambio a realizar:**
  1. Transición de 150 a 200 ms (`ease-out`) en color de fondo, borde, color de texto y sombra.
  2. Estados claramente distintos para cada variante (`primario`, `secundario`, `sutil`, `peligro`, `peligro-sutil`): reposo, cursor encima (más oscuro o con fondo), pulsado (un poco más oscuro y `active:scale-[0.98]`), foco con teclado (`focus-visible`, anillo del acento) y deshabilitado (opacidad visible y cursor `not-allowed`).
  3. El botón «cargando» mantiene su ancho y muestra el giro sin saltar.
  4. Los botones que abren algo (menú «Acciones», «Agregar un usuario», «Agregar cliente») animan su ícono (giro de la flecha o del «+» al abrir).
  5. Un único lugar de estilos: que los botones sueltos reutilicen `clasesBoton`.
- **Criterio a cumplir:** en cada variante se distinguen a simple vista los cinco estados; la transición dura entre 150 y 200 ms; no hay cambio de tamaño ni salto de diseño; con «reducir movimiento» no hay animación; la altura mínima sigue siendo 40, 44 o 48 px según el tamaño; el contraste del texto es de al menos 4.5:1 en todos los estados.

### O-02. Indicaciones bajo el título de cada pantalla: más formales y entendibles para cualquier persona
- **Estado:** Decisión (falta elegir la voz; ver D-01) y Pendiente.
- **Dónde:** la propiedad `descripcion` de `<EncabezadoPagina>` en cada pantalla (`src/app/**/page.tsx`). Ejemplo citado: `src/app/usuarios/page.tsx`, hoy «Aquí das de alta a las personas de tu despacho y decides qué hace cada una y qué clientes ve.».
- **Observación:** el tono es demasiado coloquial («tu despacho», «Aquí das de alta…»). Debe ser más formal, sin perder claridad para quien no sabe de contabilidad ni de sistemas.
- **Cambio a realizar:** reescribir todas las indicaciones de encabezado con un registro formal y sencillo: frases cortas, sin tecnicismos, sin diminutivos ni modismos, una o dos oraciones. Propuestas (impersonales, para no depender de la decisión D-01):

| Pantalla | Texto actual | Propuesta |
|---|---|---|
| Usuarios | Aquí das de alta a las personas de tu despacho y decides qué hace cada una y qué clientes ve. | Alta de las personas del despacho, con su rol y los clientes que atiende cada una. |
| Tablero | Tu tablero: mira cuánto trabajo hay pendiente con las facturas de tus clientes y por dónde empezar hoy. | Resumen del trabajo pendiente con las facturas de los clientes y orden sugerido para atenderlo. |
| Clientes | Abre un cliente para ver sus facturas, subirle archivos y consultar sus periodos. Cada cliente tiene su propio repositorio, separado de los demás. | Consulta de facturas, archivos y periodos de cada cliente. Cada cliente cuenta con un repositorio propio, separado de los demás. |
| Bandeja de entrada | Sube facturas en XML, PDF o foto sin elegir cliente: cada una se lee y va sola al repositorio de su emisor o receptor. | Carga de facturas en XML, PDF o foto sin elegir cliente: cada una se lee y se envía al repositorio que le corresponde según su RFC. |
| Resumen del periodo | Elige un cliente y uno de sus meses para ver sus totales por categoría, exportarlos y cerrar el periodo. | Totales por categoría de un cliente y un mes, con opción de exportarlos y cerrar el periodo. |
| Configuración | Ajusta las alertas y la confirmación de lecturas. Ninguna opción aprueba facturas. Cada cambio queda en la bitácora. | Ajustes de las alertas y de la confirmación de lecturas. Ninguna opción aprueba facturas; cada cambio queda registrado en la bitácora. |
| Categorías | Los grupos contables con los que se clasifican las facturas… puedes editarla o agregar las que necesite tu despacho. | Grupos contables con los que se clasifican las facturas y se arma el resumen de cada periodo. La lista inicial es una propuesta que puede modificarse. |
| Claves del SAT | Cada concepto de una factura trae una clave del SAT. Elige a qué categoría pertenece cada una y las facturas con esa clave se clasifican solas. | Cada concepto de una factura incluye una clave del SAT. Al asignarle una categoría, las facturas con esa clave se clasifican automáticamente. |
| Reglas por emisor | Para un proveedor (o cliente) cuyas facturas siempre caen en la misma categoría: escribe su RFC una vez y sus facturas se clasifican solas. | Para un proveedor o cliente cuyas facturas pertenecen siempre a la misma categoría: al registrar su RFC una vez, sus facturas se clasifican automáticamente. |
| Archivos rechazados | Consulta qué archivos detuvo la revisión de seguridad, de dónde llegaron y por qué. Esos archivos no se guardaron: solo queda su nombre, tamaño y motivo. | Archivos que la revisión de seguridad detuvo al subirse, con su origen y su motivo. No se guardaron: solo se conserva su nombre, tamaño y motivo. |
| Clientes de una persona | Marca los clientes que atiende y guarda. Solo verá esos clientes y sus facturas, archivos, periodos y resúmenes. | Selección de los clientes que atiende esta persona. Solo tendrá acceso a esos clientes y a sus facturas, archivos, periodos y resúmenes. |
| Ficha del cliente | Los archivos de este cliente, cómo recibir sus facturas y lo que falta por hacer con ellas. | Archivos del cliente, formas de recibir sus facturas y pendientes por atender. |
| Bitácora | El registro de quién hizo cada acción y cuándo. | Registro de las acciones realizadas, con la persona y la fecha en que se hicieron. |
| Clientes eliminados | El registro de los clientes cuyos datos se borraron. | Registro de los clientes cuyos datos fueron eliminados. |

  Los textos de avisos, ayudas, diálogos y botones se revisan con el mismo criterio.
- **Criterio a cumplir:** ninguna indicación usa modismos ni dirige al lector con un «tú» coloquial (según D-01); cada una tiene como máximo dos oraciones y 30 palabras; se entiende sin conocer el sistema; no cambia el tamaño ni el color del texto (`text-body`, `text-text-muted`); las pruebas que comparen textos se actualizan.

### O-03. Tablero: fecha y hora visibles, con presentación estética
- **Estado:** Pendiente.
- **Dónde:** `src/app/dashboard/page.tsx`. Hoy el encabezado solo muestra «ITMorelia · Mes en curso: diciembre 2026» (`contexto` de `<EncabezadoPagina>`, con la función `mesEnCurso`).
- **Observación:** no hay una fecha clara ni la hora; se pide algo más vistoso, del estilo «Hoy es jueves 2 de diciembre · 8:30 p. m.».
- **Cambio a realizar:** agregar a la derecha del saludo una insignia o tarjeta pequeña con un ícono de calendario, el día de la semana, el día y el mes en letras, y la hora en formato de 12 horas («8:30 p. m.»), en la zona horaria `America/Mexico_City`. La hora se actualiza cada minuto en el navegador (componente de cliente) y la fecha cambia sola a medianoche. En pantallas angostas pasa debajo del saludo. El mes en curso se conserva en el contexto o se integra en la misma insignia.
- **Criterio a cumplir:** la fecha y la hora coinciden con las de la Ciudad de México; no aparece aviso de hidratación en consola; se actualiza sin recargar; usa un elemento `<time datetime="…">`; usa los colores `accent-soft` / `accent-soft-text` y el tamaño `text-small` o `text-body`; no desplaza ni comprime el saludo.

### O-04. Tablero: reescribir el texto «Tu tablero: mira cuánto trabajo hay pendiente con las facturas de tus clientes y por dónde empezar hoy.»
- **Estado:** Pendiente (se resuelve junto con O-02).
- **Dónde:** `src/app/dashboard/page.tsx`, `descripcion` de `<EncabezadoPagina>`.
- **Observación:** el texto empieza repitiendo «Tu tablero», es largo y coloquial.
- **Cambio a realizar:** sustituirlo por una frase formal y corta (propuesta en O-02): «Resumen del trabajo pendiente con las facturas de los clientes y orden sugerido para atenderlo.»
- **Criterio a cumplir:** una sola oración de menos de 20 palabras, sin repetir el nombre de la pantalla, mismo tamaño y color que el resto de las indicaciones.

### O-05. Tablero: «Qué hacer hoy» se ve muy tenue y no se distingue que lleva prioridad
- **Estado:** Pendiente.
- **Dónde:** `src/app/dashboard/page.tsx`, la tarjeta «Qué hacer hoy» (usa `<Tarjeta>` con fondo y borde iguales a los de las demás tarjetas).
- **Observación:** al abrir el tablero no se ve que «Qué hacer hoy» es lo primero que hay que atender; tiene el mismo peso visual que el resto.
- **Cambio a realizar:** destacar la tarjeta con un borde o franja del color de acento (`accent`), fondo `accent-tint`, título más grande (`text-title`) y un indicador de prioridad (por ejemplo, «Prioridad 1» en la primera tarea y los números en círculos rellenos con el color de su urgencia: error, aviso o información). El botón de la primera tarea pasa a variante `primario` y los demás quedan `secundario`.
- **Criterio a cumplir:** a primera vista (sin leer) se identifica «Qué hacer hoy» como el bloque principal y la primera tarea como la más urgente; solo hay un botón primario en el bloque; contraste del texto de al menos 4.5:1; mismos tamaños de la escala del sistema.

### O-06. Registrar en la bitácora «quitar la app de códigos» y «exigir o dejar opcionales los dos pasos» (antes C-03)
- **Estado:** Pendiente. **Confirmada por el dueño.**
- **Dónde:** `src/app/usuarios/acciones.ts` (`restablecerDosPasos`, `exigirDosPasos`), `src/lib/bitacora.ts`, `src/lib/bitacora-texto.ts` y un script nuevo de `supabase/` que amplíe el tipo `accion_bitacora`.
- **Observación:** esas dos acciones bajan la seguridad de una cuenta y no dejan rastro, a diferencia de restablecer contraseña y cambiar rol.
- **Cambio a realizar:** registrar ambas en la bitácora, con la persona afectada y quién las hizo, antes de ejecutar el cambio (como se hace con la contraseña). Agregar los textos legibles y los filtros de la bitácora.
- **Criterio a cumplir:** cada acción aparece en la bitácora con fecha, administrador y persona afectada; si la bitácora no puede registrarla, la acción no se hace; el filtro por acción de la bitácora las incluye; hay prueba automática de permisos (solo administrador).

### O-07. Facturas canceladas contadas como «Con error» (antes C-04)
- **Estado:** Pendiente. **Confirmada por el dueño.**
- **Dónde:** `src/app/dashboard/page.tsx` (tarjeta «Con error» y la tarea «Resuelve N archivos con error»), `src/app/clientes/[clienteId]/page.tsx` (filtro `estado=error`, lista y «Siguiente paso»), `src/lib/datos.ts` (cómo se asigna el estado).
- **Observación:** los 3 archivos «Con error» de AGRO CONCENTRADORA ALCANTAR son XML bien leídos de facturas **canceladas ante el SAT**. El tablero dice «No se pudieron leer» y el siguiente paso sugiere «Reintentar» o pedir el archivo de nuevo, que no aplica.
- **Cambio a realizar:** mostrar las canceladas con su propio estado («Cancelada ante el SAT»; tono aviso o neutro), no contarlas en «Con error» y limitar «Con error» a fallos reales de lectura. Separar el texto de ayuda según el motivo.
- **Criterio a cumplir:** una factura cancelada no aumenta la cifra «Con error» ni genera la tarea «Resuelve archivos con error»; su insignia dice «Cancelada»; el texto no pide reintentar ni reenviar; el filtro de la ficha permite ver las canceladas aparte.

### O-08. Contradicción «SAT: Sin consultar» y «Cancelada ante el SAT» (antes C-05)
- **Estado:** Pendiente. **Confirmada por el dueño.**
- **Dónde:** lista de archivos de la ficha del cliente (insignia `SAT:`) y el dato guardado de estado SAT de esas facturas.
- **Observación:** el mismo archivo muestra «SAT: Sin consultar» y, a la vez, «Cancelada ante el SAT».
- **Cambio a realizar:** que la insignia refleje el estado guardado (cancelada) y, si la cancelación vino de otra fuente, que se indique cuál; si el dato falta, completarlo al reconsultar.
- **Criterio a cumplir:** la insignia SAT y el motivo del archivo nunca se contradicen.

### O-09. Descripciones de las tarjetas y títulos de sección: más serias, igualmente entendibles
- **Estado:** Decisión (voz, ver D-01) y Pendiente. Se resuelve junto con O-02.
- **Dónde:** el texto bajo el título de cada tarjeta y de cada sección (`<Tarjeta descripcion=…>` y encabezados numerados). Ejemplo citado: pantalla de revisión, `src/app/revision/[facturaId]/RevisionClient.tsx`, sección «3. Tu decisión» con la descripción «Aprueba si todo está bien, corrige las categorías o rechaza la factura.».
- **Observación:** el tono es coloquial y se dirige al lector con «tú» («Tu decisión»). Se pide un registro más serio y claro. Se **interpretó** que el título «3. Tu decisión» debe pasar a «3. Decisión sobre la factura», como en la pantalla de resultado, que ya dice «3. Decisión»; confirmar si se quería otro título.
- **Cambio a realizar:** reescribir los títulos y descripciones de tarjetas con el mismo criterio de O-02. Propuesta para este ejemplo: título «3. Decisión sobre la factura»; descripción «Apruebe la clasificación si es correcta, corrija las categorías o rechace la factura.» (o, impersonal: «Aprobación de la clasificación, corrección de las categorías o rechazo de la factura.»).
- **Criterio a cumplir:** el título de la sección es el mismo antes y después de decidir; ningún título usa «Tu»; descripciones de una o dos oraciones; mismos tamaños y colores.

---

## 2. Decisiones pendientes

| Id | Tema | Opciones |
|---|---|---|
| D-01 | Voz de los textos de la aplicación | **Impersonal** («Alta de las personas del despacho…»), **usted** («Dé de alta…») o mantener **tú**. Hoy casi todo el sistema trata de «tú». Elegir una y aplicarla en pantallas, avisos, diálogos y manual |
| D-03 | **Nivel 3 de automatización** (aprobar solas las facturas que cumplan condiciones estrictas) | **Sí**, con el interruptor y las condiciones de la sección 0; **no** (el contador siempre aprueba cada una, como pide RN-05); o **después**, junto con la IA. Hoy no existe |
| D-04 | Confirmaciones al aprobar y rechazar | Hoy aprobar abre un diálogo de confirmación y rechazar pide un motivo y luego otro diálogo. Si el objetivo es que el contador «solo apruebe», puede restar rapidez: dejar el diálogo solo para rechazar y ofrecer «Deshacer» al aprobar, o mantenerlo porque una factura aprobada ya no se puede corregir |
| D-02 | Etiquetas de dos pasos en la lista de usuarios | Hoy: **Obligatorios** / **Opcionales**. El texto original de la petición llegó cortado; confirmar si se quería otra cosa |

---

## 3. Detectadas por Claude al revisar (por confirmar con el dueño)

| Id | Dónde | Observación | Cambio propuesto | Criterio |
|---|---|---|---|---|
| C-01 | Todas las pantallas con indicación de encabezado | Ver O-02 | Ver O-02 | Ver O-02 |
| C-02 | Panel angosto del navegador | En pantallas chicas las tablas se desplazan de lado y el menú «Acciones» queda cerca del borde | Revisar en celular cuando se retome el diseño móvil (hoy fuera de alcance) | Ninguna tabla oculta su columna de acciones sin que se note |

| C-03 | Confirmada por el dueño: ver O-06 | | | |

| C-04 | Confirmada por el dueño: ver O-07 | | | |
| C-05 | Confirmada por el dueño: ver O-08 | | | |

| C-06 | Resultado de la subida de archivos (`src/app/clientes/[clienteId]/SubirArchivos.tsx`, paso 3 «Resultado») | Cada archivo dice «Leído y guardado: …» y, al lado, una etiqueta «Recibido». Dos estados distintos para lo mismo; «Recibido» sugiere que aún no se lee | Mostrar la etiqueta de estado real del archivo después de leerlo (por ejemplo «Leído» o «Por revisar») | La etiqueta y el texto del archivo nunca se contradicen y no cambian de tamaño ni de color |
| C-07 | Bandeja de revisión (`src/app/bandeja/page.tsx` y la prioridad en `src/lib/datos.ts`) | Las 3 facturas del cliente nuevo salen con «Prioridad alta: Primera factura de este proveedor». Con un cliente nuevo todo es «alta», así que «Empieza por esta: es la más urgente» pierde sentido | Que «primera factura de este proveedor» sea una alerta informativa y no suba la prioridad; reservar «alta» para cancelada, monto atípico, 69-B o efectivo sobre el límite. Decidir el criterio con el contador | En un cliente nuevo no todas las facturas son «alta»; el orden por prioridad distingue casos realmente urgentes |
| C-08 | Vista de la factura (`src/components/ui/VistaFactura.tsx`) y miniatura de la bandeja | La factura de un gasto recibido muestra «INGRESO» / «CFDI · INGRESO» porque es el tipo de comprobante del emisor. Quien revisa puede entender que es un ingreso del cliente, cuando es un gasto | Rotular «Tipo de comprobante: Ingreso (del emisor)» o mostrar primero «Gasto del cliente» y dejar el tipo del CFDI como dato secundario | No hay una palabra «Ingreso» sola junto a una factura recibida; la relación con el cliente se lee de un vistazo |
| C-09 | Pantalla de revisión (`src/app/revision/[facturaId]/RevisionClient.tsx`) | Los botones de decisión («3. Tu decisión») quedan al final de una pantalla larga; hay que bajar mucho tras comparar el documento. Revisar en pantalla de escritorio, donde puede que ya queden a la vista | Si en escritorio quedan lejos, fijar una barra de decisión (aprobar, corregir, rechazar y atajos) visible al pie o en una columna lateral | En un escritorio de 1080 px, los tres botones están visibles sin desplazarse al revisar una factura de 2 a 3 conceptos |

| C-10 | Selector de corrección de la revisión (`src/app/revision/[facturaId]/RevisionClient.tsx`) | En una factura **recibida** (gasto) la lista de categorías ofrece también «Otros ingresos», «Servicios prestados» y «Ventas de bienes» | Mostrar solo categorías de gasto en facturas recibidas y solo de ingreso en las emitidas (como ya lo hace la clasificación automática) | Al corregir una factura recibida no aparece ninguna categoría de ingreso, y viceversa |
| C-11 | Revisión y Reglas (`RevisionClient.tsx`, `src/app/reglas/page.tsx`) | En ancho angosto, el botón «Crear la regla: siempre a «Gastos no deducibles»» se recorta, la tabla de corrección se desplaza de lado y el botón «Borrar» de una regla queda fuera de pantalla | Hacer que esos botones se ajusten en varias líneas y que la acción de cada regla quede visible. Verificar también en escritorio | Ningún botón de acción queda fuera de la pantalla ni con el texto cortado en 1024 px de ancho |
| C-12 | Resultado de rechazar (`RevisionClient.tsx`) y «Excluidas del resumen» (`src/app/resumen/page.tsx`) | El motivo sale con doble punto («…flujo..») y, en el resumen, la frase «Excluida del resumen: motivo» aparece repetida | Quitar el punto sobrante y mostrar el motivo una sola vez | El motivo aparece una vez y sin puntuación duplicada |
| C-13 | Aprobar y rechazar (`RevisionClient.tsx`) | **Probado en pantalla con 3 facturas de Prueba 1:** aprobar (con diálogo), corregir y aprobar (con regla ofrecida y creada), y rechazar (con motivo y diálogo) funcionan; el resumen de octubre dio gastos 4,800, deducibles 4,000 e IVA acreditable 640, como se esperaba. El atajo `R` no abrió el motivo en la prueba automática; falta probar los atajos con teclado real | Probar `A`, `C`, `R`, `N` y `?` con teclado físico | Cada atajo hace lo indicado y no actúa dentro de campos de texto |

| C-14 | Pantalla de revisión de una factura **ya aprobada** de un periodo cerrado (`src/app/revision/[facturaId]/RevisionClient.tsx`) | Probado: una factura **pendiente** que llega a un mes cerrado sí muestra «Periodo cerrado: octubre 2026» y pide el «Motivo del cambio» (mínimo 5 letras), correcto. Pero una factura **ya aprobada** de ese mes solo dice «ya cuenta en el resumen»: no avisa que el periodo está cerrado ni ofrece ninguna forma de cambiarla con motivo, aunque el cierre promete que se puede | Mostrar «Periodo cerrado el 2 dic 2026» también en las aprobadas y ofrecer «Cambiar con motivo» a administrador y contador, con el campo de motivo obligatorio (script 22) | Una factura aprobada de un periodo cerrado muestra el candado y la acción de cambio con motivo; sin motivo no se guarda; el cambio queda en la bitácora |
| C-15 | Bitácora y cierre (`src/lib/bitacora-texto.ts`, acción `cerro_periodo`) | La bitácora dice «Octubre 2026 de Prueba 1 · 3 facturas», pero el cierre dice que el resumen quedó fijo con **2** facturas incluidas (la tercera está excluida) | Escribir «2 incluidas y 1 excluida» (o el desglose) en el detalle del cierre y de la exportación | El número de facturas de la bitácora coincide con el del resumen cerrado |
| C-16 | Filtro «Acción» de la bitácora (`src/app/bitacora/page.tsx`) | Aparece «Corrigió o rechazó» en el filtro, aunque los registros ya dicen «Corrigió la clasificación» y «Rechazó una factura» | Separar el filtro en «Corrigió la clasificación» y «Rechazó una factura» (y que «Confirmación automática» no caiga ahí) | Cada opción del filtro coincide con el texto de los registros que devuelve |

| C-17 | Resultado de la subida en la bandeja de entrada (`src/app/entrada/page.tsx` y `src/components/SubidorXml.tsx`) | **Probado:** un XML de un RFC que no es de ningún cliente queda en «Sin cliente», pero el resultado lo marca como «Error», dice «1 no se pudo recibir» y pide «vuelve a intentarlo». No es un error: el archivo se recibió y está esperando que se le asigne cliente | Tratarlo como «Recibido, sin cliente» (tono aviso, no error), contarlo como recibido y llevar a «Asignar a un cliente» en lugar de pedir reintentar | Un archivo sin cliente no se cuenta como fallido ni como error; el mensaje dice qué hacer a continuación |
| C-18 | Resumen de un periodo cerrado (`src/app/resumen/page.tsx`) | **Probado:** una factura que llega después del cierre aparece bien en «Excluidas del resumen» como «Pendiente de aprobar» y el resumen cerrado no cambia, pero el encabezado no avisa que **llegó una factura nueva a un mes ya cerrado** | Agregar un aviso «Llegó 1 factura después del cierre» con enlace a revisarla | El aviso aparece cuando hay facturas pendientes en un periodo cerrado y desaparece al decidirlas |

**Probado sin observaciones (T4 y cierre):** el reparto automático por RFC (un XML con el RFC de Prueba 1 llegó solo a su repositorio); asignar un archivo sin cliente a un cliente equivocado se rechaza con un mensaje claro («El RFC del cliente (…) no es el emisor (…) ni el receptor (…) de la factura»); descartar pide un motivo de 3 a 300 caracteres y deja el archivo en «Descartados (1)», sin borrarlo.

---

## 3.1 Avance del recorrido en pantalla (2 de diciembre, con Supabase real)

| Paso | Estado | Qué se comprobó |
|---|---|---|
| Tablero | Probado | Saludo, cifras con color, etapas, alertas; observaciones O-03, O-04, O-05 |
| Usuarios | Probado | Lista, menú de acciones, restablecer contraseña y cambiar rol (por el dueño), asignación de clientes |
| Clientes y ficha | Probado | Lista, ficha, archivos con error (C-04) |
| Subida de archivos | Probado | 3 XML a Prueba 1, leídos y guardados (C-06) |
| Bandeja de revisión y revisión | Probado | Aprobar, corregir (con regla), rechazar (C-07 a C-13) |
| Resumen del periodo | Probado | Cifras correctas contra el cálculo a mano; estimación de IVA |
| Cierre del periodo | Probado | Asistente de 4 pasos (consulta al SAT, pendientes, copia opcional, cierre); octubre de Prueba 1 quedó **Cerrado** (C-14, C-15) |
| Bitácora | Probado | Filtros y registros de subida, aprobación, corrección, regla, rechazo, cierre y exportación (C-15, C-16) |
| Exportar | Parcial | Hay un registro de exportación a PDF hecho por el dueño; falta revisar el contenido y probar Excel y CSV |
| Bandeja de entrada y «sin cliente» (T4) | Probado | Reparto por RFC, asignar con RFC equivocado (rechazo claro) y descartar con motivo (C-17) |
| Factura que llega a un periodo cerrado (RN-07) | Probado | Pide motivo para decidir; el resumen cerrado no cambia (C-14, C-18) |
| Configuración (T5 y T7) | Pendiente | Interruptor de confianza y carga de la lista 69-B |
| Categorías (T16) | Pendiente | Editar y borrar |
| Roles auxiliar y cliente | Pendiente | Que cada uno vea solo lo suyo |
| Enlace del cliente y portal | Pendiente | Generar enlace, subir con contraseña |
| Verificación en dos pasos | Pendiente | Alta y reto con una cuenta real (requiere TOTP activo en Supabase) |
| Atajos de teclado | Pendiente | Probar con teclado físico |

---

## 3.2 Cobertura estimada (2 de diciembre, noche)

Alcance: **76 requisitos** (los 83 del documento menos 7 omitidos por decisión: IA y privacidad).

| Medida | Cantidad | Porcentaje | Qué significa |
|---|---|---|---|
| Construido (código y pruebas automáticas) | 76 de 76 | ≈ 100 % | Todo lo del alcance existe en el código |
| Listo de punta a punta | 66 de 76 | ≈ 87 % | Quedan 10 que dependen de operación real: correo (RF-03), cargar la lista 69-B (RF-24) y las mediciones de rendimiento, precisión del OCR, disponibilidad y respaldos (RNF-01, 02, 03, 05, 15, 16, 17 y 07 en su parte de respaldo) |
| **Probado en pantalla con datos reales** | ≈ 33 de 76 | **≈ 43 %** | Cuenta completos los verificados y la mitad de los verificados en parte |
| Medido en el despliegue real | 0 de 8 | 0 % | Aún no se mide rendimiento, precisión ni respaldos fuera de pruebas locales |

Por flujo: el recorrido principal con XML, desde subir hasta cerrar el periodo y la bitácora, está probado de principio a fin. **Sin probar todavía:** PDF y foto (OCR y confirmación automática), ZIP, duplicados, enlace del cliente y portal, roles de auxiliar y cliente, dos pasos, configuración y lista 69-B, categorías y claves, exportar a Excel y CSV, y las alertas reales (monto atípico, repetida, efectivo).

El número es una estimación para orientar el trabajo, no una medición: se actualiza al terminar cada paso del recorrido.

---

## 4. Prompt para aplicar todo al final

> Eres un desarrollador que continúa un proyecto existente (Next.js 16, Supabase, Tailwind 4) en `main` actualizado. Aplica **todas** las observaciones del archivo `docs/observaciones-revision.md` que estén en estado «Pendiente», en una rama `diseno/observaciones`, con un commit por observación y **sin coautoría**. No hagas `push`.
> Reglas: conserva los tamaños (escala `text-display` a `text-micro`, alturas de botón de 40, 44 y 48 px) y los colores de los tokens de `src/app/globals.css`; no agregues colores sueltos; solo modo claro y pantalla de PC; respeta `prefers-reduced-motion`; los textos en español de México, formales y comprensibles según la decisión D-01.
> Para cada observación cumple el criterio escrito en el archivo y verifica en pantalla (`npm run dev`) antes de marcarla como «Aplicada». Al terminar corre `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build`, y entrega una tabla con cada observación, el archivo cambiado y el resultado de su criterio.
