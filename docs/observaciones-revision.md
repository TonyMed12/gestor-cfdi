# Observaciones de la revisión

Lista viva de lo que se va viendo al recorrer el sistema. **Durante la revisión no se cambia código**: cada observación se anota aquí con dónde está, qué cambio se pide y cómo se sabe que quedó. Al final se aplican todas en un solo prompt (sección 4).

Reglas que valen para todas las observaciones:
- **Tamaños:** se conservan los de la escala del sistema (`text-display`, `text-title`, `text-subtitle`, `text-body`, `text-small`, `text-micro`) y las alturas mínimas de botón (40, 44 y 48 px). Ningún cambio los reduce.
- **Colores:** salen de los tokens de `src/app/globals.css` (acento `#0e7c66`, éxito, aviso, error, información, neutro). No se introducen colores sueltos. El texto debe cumplir contraste mínimo 4.5:1 y los bordes de campos y botones 3:1.
- **Solo modo claro y pantalla de PC** por ahora.
- Las animaciones respetan «reducir movimiento» (la regla ya está en `globals.css`).
- Cada cambio pasa `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build`.

Estados: **Pendiente** (anotada, sin aplicar) · **Aplicada**. Las decisiones del dueño están en la sección 2.

---

## 0. Objetivo del proyecto y nivel de automatización

**Objetivo:** que el contador **solo apruebe**: el sistema recibe, lee, valida, propone y ordena; el contador interviene únicamente para decidir (revisión por excepción). Hoy el contador aprueba o corrige **cada factura** (o varias en lote); ninguna factura se aprueba sola. Esa es la regla RN-05 del documento de requisitos («ninguna sugerencia se vuelve definitiva sin aprobación de una persona con rol de contador»). El mismo documento deja como **pregunta abierta** si se permite aceptar automáticamente las sugerencias de muy alta confianza.

Niveles de automatización:

| Nivel | Qué hace el sistema | Estado |
|---|---|---|
| 0 | Nada: captura manual | Es lo que el proyecto reemplaza |
| 1 | Lee y valida; el contador aprueba cada factura o un lote | **Hecho** (aprobar, corregir, rechazar, aprobar en lote) |
| 2 | Confirma solo la **lectura** de un PDF o foto cuando todos sus campos superan el umbral (90 %) | **Hecho** (interruptor de confianza, T5; por probar) |
| 3 | **Aprueba solo la clasificación** cuando se cumplen condiciones estrictas | **Decidido (D-03): se hará**, con interruptor apagado por omisión (O-17) |
| 4 | Sugiere con inteligencia artificial lo que las reglas no resuelven | Pospuesto |

**Nivel 3 (autorizado por el dueño, ver O-17):** interruptor del administrador, apagado por omisión, que apruebe solas únicamente las facturas que cumplan **todas**: XML (no PDF ni foto), estado SAT vigente, categoría por clave asignada a mano o regla por emisor (nunca por sugerencia de división), sin alertas (monto atípico, repetida, efectivo, 69-B, emisor nuevo), periodo abierto y monto menor a un tope configurable. Cada aprobación automática queda en la bitácora marcada como automática, se muestra «Aprobada automáticamente» en pantalla y el contador puede revisarla por muestreo y corregirla mientras el periodo esté abierto. El resto sigue pasando por el contador.

---

## 1. Observaciones del dueño

### O-01. Botones: animaciones y transiciones suaves, con colores que se distingan
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`).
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
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`). Voz decidida: **impersonal** (D-01).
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
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre).
- **Dónde:** `src/app/dashboard/page.tsx`. Hoy el encabezado solo muestra «ITMorelia · Mes en curso: diciembre 2026» (`contexto` de `<EncabezadoPagina>`, con la función `mesEnCurso`).
- **Observación:** no hay una fecha clara ni la hora; se pide algo más vistoso, del estilo «Hoy es jueves 2 de diciembre · 8:30 p. m.».
- **Cambio a realizar:** agregar a la derecha del saludo una insignia o tarjeta pequeña con un ícono de calendario, el día de la semana, el día y el mes en letras, y la hora en formato de 12 horas («8:30 p. m.»), en la zona horaria `America/Mexico_City`. La hora se actualiza cada minuto en el navegador (componente de cliente) y la fecha cambia sola a medianoche. En pantallas angostas pasa debajo del saludo. El mes en curso se conserva en el contexto o se integra en la misma insignia.
- **Criterio a cumplir:** la fecha y la hora coinciden con las de la Ciudad de México; no aparece aviso de hidratación en consola; se actualiza sin recargar; usa un elemento `<time datetime="…">`; usa los colores `accent-soft` / `accent-soft-text` y el tamaño `text-small` o `text-body`; no desplaza ni comprime el saludo.

### O-04. Tablero: reescribir el texto «Tu tablero: mira cuánto trabajo hay pendiente con las facturas de tus clientes y por dónde empezar hoy.»
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre). (se resuelve junto con O-02).
- **Dónde:** `src/app/dashboard/page.tsx`, `descripcion` de `<EncabezadoPagina>`.
- **Observación:** el texto empieza repitiendo «Tu tablero», es largo y coloquial.
- **Cambio a realizar:** sustituirlo por una frase formal y corta (propuesta en O-02): «Resumen del trabajo pendiente con las facturas de los clientes y orden sugerido para atenderlo.»
- **Criterio a cumplir:** una sola oración de menos de 20 palabras, sin repetir el nombre de la pantalla, mismo tamaño y color que el resto de las indicaciones.

### O-05. Tablero: «Qué hacer hoy» se ve muy tenue y no se distingue que lleva prioridad
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre).
- **Dónde:** `src/app/dashboard/page.tsx`, la tarjeta «Qué hacer hoy» (usa `<Tarjeta>` con fondo y borde iguales a los de las demás tarjetas).
- **Observación:** al abrir el tablero no se ve que «Qué hacer hoy» es lo primero que hay que atender; tiene el mismo peso visual que el resto.
- **Cambio a realizar:** destacar la tarjeta con un borde o franja del color de acento (`accent`), fondo `accent-tint`, título más grande (`text-title`) y un indicador de prioridad (por ejemplo, «Prioridad 1» en la primera tarea y los números en círculos rellenos con el color de su urgencia: error, aviso o información). El botón de la primera tarea pasa a variante `primario` y los demás quedan `secundario`.
- **Criterio a cumplir:** a primera vista (sin leer) se identifica «Qué hacer hoy» como el bloque principal y la primera tarea como la más urgente; solo hay un botón primario en el bloque; contraste del texto de al menos 4.5:1; mismos tamaños de la escala del sistema.

### O-06. Registrar en la bitácora «quitar la app de códigos» y «exigir o dejar opcionales los dos pasos» (antes C-03)
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`). **Confirmada por el dueño.**
- **Dónde:** `src/app/usuarios/acciones.ts` (`restablecerDosPasos`, `exigirDosPasos`), `src/lib/bitacora.ts`, `src/lib/bitacora-texto.ts` y un script nuevo de `supabase/` que amplíe el tipo `accion_bitacora`.
- **Observación:** esas dos acciones bajan la seguridad de una cuenta y no dejan rastro, a diferencia de restablecer contraseña y cambiar rol.
- **Cambio a realizar:** registrar ambas en la bitácora, con la persona afectada y quién las hizo, antes de ejecutar el cambio (como se hace con la contraseña). Agregar los textos legibles y los filtros de la bitácora.
- **Criterio a cumplir:** cada acción aparece en la bitácora con fecha, administrador y persona afectada; si la bitácora no puede registrarla, la acción no se hace; el filtro por acción de la bitácora las incluye; hay prueba automática de permisos (solo administrador).

### O-07. Facturas canceladas contadas como «Con error» (antes C-04)
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre). **Confirmada por el dueño.**
- **Dónde:** `src/app/dashboard/page.tsx` (tarjeta «Con error» y la tarea «Resuelve N archivos con error»), `src/app/clientes/[clienteId]/page.tsx` (filtro `estado=error`, lista y «Siguiente paso»), `src/lib/datos.ts` (cómo se asigna el estado).
- **Observación:** los 3 archivos «Con error» de AGRO CONCENTRADORA ALCANTAR son XML bien leídos de facturas **canceladas ante el SAT**. El tablero dice «No se pudieron leer» y el siguiente paso sugiere «Reintentar» o pedir el archivo de nuevo, que no aplica.
- **Cambio a realizar:** mostrar las canceladas con su propio estado («Cancelada ante el SAT»; tono aviso o neutro), no contarlas en «Con error» y limitar «Con error» a fallos reales de lectura. Separar el texto de ayuda según el motivo.
- **Criterio a cumplir:** una factura cancelada no aumenta la cifra «Con error» ni genera la tarea «Resuelve archivos con error»; su insignia dice «Cancelada»; el texto no pide reintentar ni reenviar; el filtro de la ficha permite ver las canceladas aparte.

### O-08. Contradicción «SAT: Sin consultar» y «Cancelada ante el SAT» (antes C-05)
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre). **Confirmada por el dueño.**
- **Dónde:** lista de archivos de la ficha del cliente (insignia `SAT:`) y el dato guardado de estado SAT de esas facturas.
- **Observación:** el mismo archivo muestra «SAT: Sin consultar» y, a la vez, «Cancelada ante el SAT».
- **Cambio a realizar:** que la insignia refleje el estado guardado (cancelada) y, si la cancelación vino de otra fuente, que se indique cuál; si el dato falta, completarlo al reconsultar.
- **Criterio a cumplir:** la insignia SAT y el motivo del archivo nunca se contradicen.

### O-09. Descripciones de las tarjetas y títulos de sección: más serias, igualmente entendibles
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`). Voz decidida: **impersonal** (D-01). Se resuelve junto con O-02.
- **Dónde:** el texto bajo el título de cada tarjeta y de cada sección (`<Tarjeta descripcion=…>` y encabezados numerados). Ejemplo citado: pantalla de revisión, `src/app/revision/[facturaId]/RevisionClient.tsx`, sección «3. Tu decisión» con la descripción «Aprueba si todo está bien, corrige las categorías o rechaza la factura.».
- **Observación:** el tono es coloquial y se dirige al lector con «tú» («Tu decisión»). Se pide un registro más serio y claro. Se **interpretó** que el título «3. Tu decisión» debe pasar a «3. Decisión sobre la factura», como en la pantalla de resultado, que ya dice «3. Decisión»; confirmar si se quería otro título.
- **Cambio a realizar:** reescribir los títulos y descripciones de tarjetas con el mismo criterio de O-02. Propuesta para este ejemplo: título «3. Decisión sobre la factura»; descripción «Apruebe la clasificación si es correcta, corrija las categorías o rechace la factura.» (o, impersonal: «Aprobación de la clasificación, corrección de las categorías o rechazo de la factura.»).
- **Criterio a cumplir:** el título de la sección es el mismo antes y después de decidir; ningún título usa «Tu»; descripciones de una o dos oraciones; mismos tamaños y colores.

### Paréntesis del 2 de diciembre (noche)

### O-10. Ficha del cliente, tarjeta «Por categoría»: texto más específico
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`).
- **Dónde:** `src/app/clientes/[clienteId]/page.tsx` (línea 290, `descripcion` de la tarjeta «Por categoría»). Texto actual: «Solo facturas aprobadas, de todos los periodos. Es una versión preliminar: los totales de cada mes están en el resumen del periodo.»
- **Observación:** el texto es vago («versión preliminar») y no dice qué se suma, qué se deja fuera ni dónde están las cifras oficiales.
- **Cambio a realizar:** reescribirlo diciendo qué contiene y qué no. Propuesta: «Suma por categoría de las facturas aprobadas de este cliente en todos sus meses, antes de impuestos. No incluye las pendientes, rechazadas ni canceladas. Los totales oficiales de cada mes están en el resumen del periodo.»
- **Criterio a cumplir:** el texto responde qué se suma, qué se excluye y dónde ver los totales de un mes; el enlace «Ver el resumen» queda junto a él; mismo tamaño y color (`text-body`, `text-text-muted`).

### O-11. Bandeja: «Empieza por esta: es la más urgente» por un rótulo formal
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`).
- **Dónde:** `src/app/bandeja/page.tsx` (línea 231, la tarjeta destacada de la primera factura; también su `aria-label` «Empieza por esta factura» en la línea 225).
- **Observación:** el texto es coloquial.
- **Cambio a realizar:** «Prioridad urgente» cuando el orden es por prioridad. Cuando el orden lo elige la persona, en lugar de «Empieza por esta: es la primera de la lista», usar «Primera de la lista». El `aria-label` pasa a «Factura de mayor prioridad».
- **Criterio a cumplir:** los rótulos coinciden con los pedidos, mantienen el estilo `text-micro` en mayúsculas con color `accent-soft-text`, y no aparece «Empieza por esta» en ninguna pantalla.

### O-12. Comillas: cambiar «…» por "…" en todo el sistema
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`).
- **Dónde:** textos de pantalla, exportaciones y bitácora. Hay unas **181 líneas en 84 archivos** de `src/` con « ». Los que más tienen: `src/app/clientes/[clienteId]/archivos/[archivoId]/page.tsx` (15), `src/app/revision/[facturaId]/RevisionClient.tsx` (13), `src/lib/pdf-resumen.ts` (8), `src/lib/exportar-resumen.ts` (6), `src/components/ui/Asistente.tsx` (6), `CorregirLectura.tsx` (5), `src/app/bandeja/page.tsx` (5), `src/lib/bitacora-texto.ts` (4), `VistaFactura.tsx` (4), `Boton.tsx` (4), `src/app/entrada/ArchivoSinCliente.tsx` (4) y `src/app/clientes/[clienteId]/page.tsx` (4).
- **Observación:** el sistema usa comillas angulares («Honorarios y servicios profesionales»). Se pidió usar comillas dobles.
- **Cambio a realizar:** reemplazar cada « y » por comillas dobles rectas `"`: `Categoría propuesta: «Honorarios y servicios profesionales»` pasa a `Categoría propuesta: "Honorarios y servicios profesionales"`. En JSX usar `&quot;` o `{'"'}` para no romper la regla de lint de entidades sin escapar; en cadenas de código, escaparlas. Si se prefiere la comilla tipográfica curva (“ ”), decirlo antes de aplicar. Actualizar las pruebas que comparan textos.
- **Criterio a cumplir:** `grep -rn "«\|»" src` no devuelve resultados; ningún texto queda con una sola comilla; `tsc`, `eslint`, las pruebas y la compilación pasan; las exportaciones (PDF, Excel, CSV) y la bitácora también muestran las comillas nuevas.

### O-13. Subcategorías y grupos: que se distinga dónde termina una y empieza otra
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`). **Confirmar pantalla:** se entendió que se refiere a las listas agrupadas por categoría o por motivo.
- **Dónde:** (1) `src/app/resumen/page.tsx`, «Totales por categoría» (el detalle de facturas de cada categoría) y «Excluidas del resumen», donde los grupos «Pendiente de aprobar · 7 facturas» y «Excluida del resumen: Cancelada ante el SAT · 3 facturas» quedan pegados, sin separación; (2) `src/app/revision/[facturaId]/RevisionClient.tsx`, «Conceptos de la factura y su categoría»; (3) `src/app/clientes/[clienteId]/page.tsx`, «Por categoría».
- **Observación:** al leer, no se nota dónde acaba un grupo y empieza el siguiente.
- **Cambio a realizar:** darle a cada grupo una cabecera propia (nombre y conteo en una insignia), un borde o fondo suave que lo encierre, separación vertical de 16 a 24 px entre grupos y filas con separador fino. Usar solo `border-border`, `surface-muted` y el acento del sistema.
- **Criterio a cumplir:** en cada una de esas pantallas se identifica a simple vista el inicio y el final de cada grupo; las filas de un grupo no se mezclan con las del siguiente; sin cambios de tamaño de letra ni colores nuevos.

### O-14. Cerrar un periodo: la consulta al SAT debe ser obligatoria
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`). **Decisión recomendada:** sí, obligatoria.
- **Dónde:** `src/app/resumen/CerrarPeriodo.tsx` (paso 1; la casilla «Continuar sin consultar ahora», línea 258), `src/lib/cierre.ts`, la acción de servidor que cierra y la función de base de datos de `supabase/22-cierre-de-periodo.sql`.
- **Observación:** hoy se puede cerrar «sin consultar» marcando una casilla. Una factura cancelada después del cierre rompe un resumen ya fijo (RN-01, RF-22).
- **Cambio a realizar:** quitar la casilla. El cierre exige que todas las facturas incluidas tengan una consulta al SAT con menos de 24 horas (valor configurable) y se valida **en el servidor** (y, de ser posible, en la función de base de datos), no solo en pantalla. Única excepción: si el servicio del SAT falla tras los reintentos, se permite «Cerrar con la consulta pendiente» pidiendo un motivo de al menos 5 letras, que se guarda en la bitácora y en el registro del cierre.
- **Criterio a cumplir:** sin consulta reciente no se puede cerrar (ni llamando directamente a la acción); con el servicio caído, el cierre con excepción exige motivo y queda registrado; la bitácora muestra la consulta y, en su caso, la excepción; hay pruebas automáticas de ambos caminos.

### O-15. Mensajes urgentes como ventana emergente
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre). Decisión D-05: componente propio sobre `<dialog>`.
- **Dónde:** mensajes bloqueantes como «Faltan 7 facturas por revisar: apruébalas o recházalas antes de cerrar» (`src/lib/cierre.ts`, líneas 27 y 45), el aviso «Quedan 7 facturas por revisar en octubre 2026» del resumen (`src/app/resumen/page.tsx`), el paso 2 de `src/app/resumen/CerrarPeriodo.tsx`, y otros que impiden continuar (sesión vencida, servicio del SAT caído, error al guardar).
- **Observación:** esos mensajes salen como un recuadro dentro de la página y pasan desapercibidos.
- **Cambio a realizar:** crear un componente `DialogoAviso` (ventana modal estilo SweetAlert, con el mismo patrón de `DialogoConfirmacion`: `<dialog>` nativo, foco atrapado, Esc para cerrar) con ícono según el tono, título, una o dos frases y un botón principal con la acción (por ejemplo «Ver en la bandeja»). Se abre solo al intentar una acción bloqueada y al entrar a un paso que no se puede cumplir. El aviso en la página se conserva como recordatorio. Los avisos informativos siguen siendo en línea o breves (toast).
- **Criterio a cumplir:** al intentar cerrar con pendientes aparece la ventana con la cifra exacta, un botón que lleva a resolverlas y otro para cerrar; no se puede pasar por alto; accesible con teclado y lector de pantalla; mismos tamaños y colores del sistema.

### O-16. Resumen del periodo: ordenar la pantalla para que cuente una historia (y cantidades verificadas)
- **Estado:** Aplicada (comprobada en pantalla el 3 de diciembre).
- **Dónde:** `src/app/resumen/page.tsx` (captura del dueño: AGRO CONCENTRADORA ALCANTAR, octubre 2026).
- **Observación:** la pantalla no tiene un hilo claro. Hoy el orden es: selector, aviso de pendientes, cifras, estimación de IVA, aciertos, totales por categoría, excluidas, exportar y cerrar, y las ayudas «¿Qué significa cada cifra?» quedan sueltas. **Las cantidades sí coinciden** (ver V-01).
- **Cambio a realizar:** ordenar así: (1) selector de cliente y periodo con el estado «Abierto» o «Cerrado»; (2) tres tarjetas del estado del periodo: incluidas, pendientes y excluidas; (3) cifras del periodo; (4) totales por categoría; (5) facturas que quedan fuera, agrupadas (O-13); (6) estimación de IVA (secundaria); (7) aciertos de categorías, plegados; (8) exportar; (9) cerrar el periodo. El aviso de pendientes sale como ventana (O-15) y se conserva en línea. Las ayudas de cada cifra van junto a la cifra.
- **Criterio a cumplir:** de arriba abajo se lee: qué periodo, en qué estado, cuánto suma, de dónde sale, qué quedó fuera, cómo exportarlo y cómo cerrarlo; las tres tarjetas de estado suman el total de facturas del periodo; sin colores ni tamaños nuevos.

### O-17. Aprobación automática de facturas con interruptor (nivel 3, decisión D-03)
- **Estado:** Pendiente de comprobar en pantalla (programada y en `main`). **Autorizada por el dueño.** Es una función nueva, distinta del interruptor de confirmación automática de lectura (T5, ya hecho): aquel confirma que un PDF o foto se **leyó** bien; este aprueba la **clasificación** de una factura.
- **Dónde:** `src/app/configuracion/` (nueva tarjeta y formulario, a imitación de `FormLimiteEfectivo.tsx`), `src/app/clientes/[clienteId]/acciones.ts` (lugar donde se guarda una factura leída del XML), `src/lib/datos.ts` (reglas de clasificación y alertas), `src/app/revision/[facturaId]/acciones.ts` (aprobar), `src/lib/bitacora.ts` y `src/lib/bitacora-texto.ts`, y un script nuevo de `supabase/` (desde el 52).
- **Observación:** el objetivo del proyecto es que el contador solo apruebe; el nivel 3 reduce todavía más su intervención en los casos de bajo riesgo, sin quitarle el control.
- **Cambio a realizar:**
  1. **Configuración (solo administrador):** interruptor «Aprobar solas las facturas de bajo riesgo», **apagado por omisión**, y un tope de monto configurable (por omisión 10,000 pesos). Cada cambio queda en la bitácora con quién lo hizo.
  2. **Condiciones** (todas a la vez): la factura viene de un **XML** (no PDF ni foto); estado ante el SAT **vigente** con consulta de menos de 24 horas; **todas** sus categorías vienen de clave asignada a mano o de regla por emisor (nunca de reglas base ni de la sugerencia por división); **sin alertas** (monto atípico, repetida con otro UUID, pago en efectivo sobre el límite, emisor en la lista 69-B, PPD sin complemento, falta de tipo de cambio); periodo **abierto**; total en pesos menor o igual al tope.
  3. **Dónde se decide:** en una función de base de datos nueva (por ejemplo `aprobar_factura_automatica(p_factura)`) que **vuelve a comprobar todas las condiciones** y es la única que puede aprobar sin una persona; la aplicación la llama al guardar la factura. Nunca solo en pantalla.
  4. **Registro:** nueva acción de bitácora «Aprobación automática» (sin usuario, como la confirmación automática), con las condiciones que se cumplieron; marca en la factura (`aprobada_automaticamente`, fecha). En pantalla se muestra «Aprobada automáticamente» en bandeja, revisión y resumen.
  5. **Control del contador:** filtro en la bandeja «Aprobadas automáticamente» para revisarlas por muestreo y acción «Devolver a revisión» (con motivo, mientras el periodo esté abierto) que la regresa a «Por revisar» y queda en la bitácora. Hoy una factura aprobada ya no se corrige; esta es la única excepción y solo para las automáticas.
  6. **Documentación del cambio de regla:** RN-05 («ninguna sugerencia se vuelve definitiva sin aprobación de un contador») se cumple porque el contador (o el administrador) **autoriza la regla** al encender el interruptor y fija el tope; dejarlo escrito en el texto del interruptor.
- **Criterio a cumplir:** con el interruptor apagado el sistema se comporta exactamente como hoy; encendido, una factura XML con SAT vigente, categoría por regla de emisor o clave a mano, sin alertas y por menos del tope se aprueba sola y queda en la bitácora marcada como automática; cualquier condición que falle la deja en «Por revisar»; la función se puede probar con la base de pruebas en memoria (casos: cumple, SAT no vigente, categoría por regla base, con alerta, periodo cerrado, sobre el tope, PDF); «Devolver a revisión» funciona solo en automáticas y en periodo abierto.
- **Nota para la demostración:** con facturas inventadas el SAT responde «no encontrada» y ninguna se aprobaría sola. Probarlo con el SAT simulado (`SAT_URL_CONSULTA`) o con facturas reales.
- **Punto abierto:** que PDF o foto con confirmación automática también puedan aprobarse solos queda para una segunda etapa, después de medir la precisión real del OCR.

---

## 2. Decisiones

Tomadas por el dueño el 2 de diciembre:

| Id | Tema | Decisión |
|---|---|---|
| D-01 | Voz de los textos | **Impersonal** («Alta de las personas del despacho…»): sin «tú» ni «usted». Se aplica en pantallas, avisos, diálogos y exportaciones |
| D-02 | Etiquetas de dos pasos | Se dejan **Obligatorios** / **Opcionales** (el dueño no recordó otra cosa) |
| D-03 | Aprobación automática de facturas (nivel 3) | **Sí, se hará**, con un interruptor **apagado por omisión**. Ver O-17 |
| D-04 | Confirmaciones al aprobar y rechazar | Se **mantienen** |
| D-05 | Ventana de avisos urgentes | **Componente propio** sobre `<dialog>`, sin SweetAlert2. «A ver cómo queda»: se revisa en pantalla al terminar |
| D-06 | Inteligencia artificial | **Después de la entrega**; se presenta como la siguiente fase |

Aclaraciones que el dueño no contestó (se aplican por omisión, corregir si no es lo que se quiere): O-13 se aplica a los grupos del resumen, a la lista de conceptos de la revisión y a «Por categoría»; O-09 cambia «3. Tu decisión» por «3. Decisión sobre la factura»; C-07 (proveedor nuevo ya no sube la prioridad a «alta»); C-06 a C-18 se aplican todas.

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

**V-01. Cantidades del resumen verificadas (AGRO CONCENTRADORA ALCANTAR, octubre 2026):** 12 facturas = 2 incluidas + 7 pendientes + 3 canceladas ante el SAT (7 + 3 = 10 excluidas). Gastos $151,695.00 = $151,195.00 (Compras de mercancía) + $500.00 (Honorarios). IVA acreditable $80.00 = IVA de la factura de honorarios; la de mercancía va a tasa 0 %. Gastos deducibles $151,695.00 (ambas categorías son deducibles). Estimación preliminar: $0.00 − $80.00 = −$80.00. La tarjeta «Por categoría» de la ficha del cliente muestra las mismas dos filas. **Todo coincide.** Aparece además una factura de JOSE GUADALUPE MARTINEZ TINAJERO por $20,301.00 como pendiente y otra igual como cancelada: podría ser una sustitución; revisar con el contador si es un caso de «factura repetida con otro UUID».

---

**Comprobadas en pantalla el 3 de diciembre (cuenta de contador):** O-03, O-04, O-05, O-07, O-08, O-15 y O-16; C-08, C-09 (a 1366 × 900) y C-10; de C-13, las teclas `C` y `R`. Con el cliente ficticio "Consultoria Prueba Norte SC" se comprobó además: subida de un ZIP con 11 XML (C-06), aprobar con la tecla `A`, corregir y aprobar, rechazar (C-12), aprobar en lote, tecla `N`, categorías según la factura (C-10), cierre de octubre (O-14, con consulta reciente) y "Cambiar con motivo" en una aprobada de un periodo cerrado (C-14). Falta lo que requiere cuenta de administrador (O-06, O-17, C-16), el cierre con el SAT caído y la tecla `?`.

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

## 3.3 Inteligencia artificial: tiempo y opciones gratuitas (respuesta del 2 de diciembre)

**Tiempo estimado** (un desarrollador, sin contar el repaso del contador):
- **Prueba de concepto:** de 8 a 12 horas. Interruptor de IA, sugerir la categoría de los conceptos sin regla con confianza y explicación, tabla de trazabilidad, rótulo «Sugerencia de IA» en bandeja y revisión, límite de llamadas y pruebas con respuestas simuladas (el detalle de esas tareas está en el commit `1e25f06` del historial de git, archivo `docs/53-prompt-tareas-pendientes.md`).
- **Completa:** de 20 a 25 horas. Agrega el tratamiento fiscal sugerido (deducible, IVA, retenciones), control de costos por cliente, medición de aceptación y documento de privacidad (IA4, IA7 y IA8).
- **Recomendación:** no meterla antes de la entrega del 4 de diciembre. Corregir primero las observaciones y presentar la IA como la fase siguiente ya diseñada.

**Opciones sin costo** (los límites cambian; confirmar en cada proveedor antes de usarlos):
- **Google Gemini API, capa gratuita:** límites por proyecto y por día que no están garantizados. Las condiciones de la capa gratuita indican que Google puede usar los datos para mejorar sus productos y que personas pueden revisarlos, por lo que **no es apta para facturas reales** (choca con RNF-13); sirve con datos ficticios.
- **Groq, capa gratuita:** sin tarjeta, con límites por minuto y por día que varían por modelo y que hay que consultar en su consola.
- **Modelo local (por ejemplo Ollama):** gratis y privado, pero corre en una computadora propia: no funciona en Vercel y es más lento.
- **API de pago con condiciones de no entrenamiento:** la opción correcta para datos reales (RNF-13). No es gratuita.

**Condiciones comunes:** la clave solo en el servidor, manejo del error 429 por límite de uso (volver a las reglas sin fallar), y enviar solo concepto, clave del SAT, unidad e importe, sin RFC, nombres ni folios.

---

## 3.4 Propuestas de diseño y experiencia de usuario (por confirmar)

Propuestas de Claude para que el sistema se vea serio, distinguible y sin saturación. **No se aplican con el prompt de la sección 4** hasta que el dueño confirme cuáles quiere; se señala el identificador para pedirlas (por ejemplo «aplicar UX-01, UX-04 y UX-09»). Mismas reglas: tamaños y colores de los tokens, solo modo claro y PC.

| Id | Dónde | Propuesta | Criterio a cumplir |
|---|---|---|---|
| UX-01 | Todas las pantallas | **Un solo botón primario** por pantalla o tarjeta; lo demás secundario o sutil. Revisar bandeja, resumen, ficha del cliente y configuración | A primera vista se identifica la acción principal de cada pantalla |
| UX-02 | `src/components/ui/Insignia.tsx` y su uso | **Paleta de estados única** con guía: verde = correcto, ámbar = atención, rojo = error o bloqueo, azul = información, gris = neutro. Máximo dos insignias por fila | El mismo estado tiene siempre el mismo color y texto en todo el sistema |
| UX-03 | Tablero y resumen | **Menos saturación:** como máximo cuatro cifras visibles por bloque; el resto plegado. Las ayudas «¿Qué es…?» se reúnen en un solo glosario | Ningún bloque muestra más de cuatro cifras ni más de una ayuda abierta a la vez |
| UX-04 | Revisión de una factura (`RevisionClient.tsx`) | En escritorio, **dos columnas**: documento a la izquierda y decisión fija a la derecha, con progreso «3 de 16» y acceso a la siguiente. Amplía C-09 | Los tres botones de decisión están siempre visibles sin desplazarse |
| UX-05 | `src/components/ui/Tabla.tsx` | Encabezado fijo al desplazar, ordenar por columna, selector de filas por página (10, 25, 50) y acciones por fila en un menú «Acciones» como el de usuarios | Una tabla larga conserva su encabezado visible y se puede ordenar |
| UX-06 | Menú superior | **Búsqueda global** (atajo Ctrl+K) por folio fiscal, RFC, cliente y archivo | Escribir un folio o RFC lleva a la factura o al cliente en menos de 2 segundos |
| UX-07 | Tablero sin datos | **Primeros pasos** para una persona nueva: dar de alta un cliente, subir una factura, aprobar y cerrar, con el avance marcado | Un despacho vacío muestra los pasos; desaparecen al completarlos |
| UX-08 | Formularios | Errores **en línea** con foco en el primer campo con error, formatos automáticos (RFC en mayúsculas, importes en pesos) y mensajes que dicen la causa y qué hacer | Ningún error aparece solo arriba ni sin decir cómo corregirlo |
| UX-09 | Acciones por rol | Lo que un rol no puede hacer aparece **deshabilitado con su explicación** («Solo el administrador o el contador pueden aprobar») en lugar de desaparecer o fallar | Un auxiliar ve por qué no puede aprobar |
| UX-10 | Descartar archivo, borrar regla | **Deshacer** durante 10 segundos tras acciones reversibles, sin cambiar las confirmaciones de aprobar y rechazar (D-04) | Se puede recuperar lo descartado o borrado sin pasar por el historial |
| UX-11 | Listados con filtros y paginación | Mantener el contenido anterior atenuado mientras carga el siguiente, con un indicador discreto, en vez de parpadear o vaciar la tabla | Paginar no deja la pantalla en blanco |
| UX-12 | Textos de todo el sistema | **Redacción uniforme:** voz impersonal (D-01), verbos de acción consistentes, mensajes de error con causa y siguiente paso, y un glosario único | Una misma acción se llama igual en botón, diálogo y bitácora |
| UX-13 | Accesibilidad | Contraste mínimo de 4.5:1 en textos grises, objetivos de al menos 40 px, orden de foco en diálogos y en el menú «Acciones», resultados anunciados con `aria-live` y estados que no dependan solo del color | Se recorre cada pantalla solo con teclado y con lector de pantalla |
| UX-14 | Exportaciones (`src/lib/pdf-resumen.ts`, `exportar-resumen.ts`) | PDF del resumen con **encabezado del despacho** (nombre, periodo, estado Abierto o Cerrado, fecha y hora de generación) y tablas legibles | El PDF se entiende impreso sin abrir el sistema |
| UX-15 | `/guia-diseno` | Mantenerla como **fuente única** de componentes y agregar una lista de comprobación por pantalla antes de entregar; unificar el esqueleto de carga duplicado | Cada pantalla nueva pasa la lista de comprobación |
| UX-16 | Movimiento | Transiciones sobrias de 150 a 200 ms, sin rebotes en pantallas internas; el inicio de sesión conserva su escena | Ninguna animación distrae del trabajo; con «reducir movimiento» no hay ninguna |

---

## 4. Prompt para aplicar todo al final (listo para entregar)

> Eres un desarrollador que continúa un proyecto existente: lector y clasificador de facturas (CFDI) para despachos contables en México (Next.js 16, React 19, TypeScript, Tailwind 4, Supabase). Trabajas sobre `main` actualizado, en una rama `diseno/observaciones`, con **un commit por observación** y **sin coautoría** (`Co-Authored-By`) en ningún commit. No hagas `push`.
>
> **Qué aplicar.** Todas las observaciones de este archivo: **O-01 a O-17** (del dueño) y **C-01 a C-18** (detectadas al revisar), salvo las que digan «Decisión». Los cambios de base de datos van en scripts nuevos de `supabase/` numerados desde el 52, repetibles sin error y con su prueba.
>
> **Decisiones tomadas por el dueño** (sección 2): D-01 voz **impersonal**; D-02 etiquetas «Obligatorios» y «Opcionales»; D-03 **sí** se implementa la aprobación automática (O-17), con interruptor apagado por omisión; D-04 **mantener** las confirmaciones al aprobar y rechazar; D-05 componente propio sobre `<dialog>`, sin SweetAlert2; D-06 **no** integrar IA.
>
> **Reglas.** Conserva los tamaños de la escala del sistema (`text-display` a `text-micro`) y las alturas de botón (40, 44 y 48 px). Usa solo los colores de los tokens de `src/app/globals.css`. Solo modo claro y pantalla de PC. Respeta `prefers-reduced-motion`. Textos en español de México. No agregues dependencias sin avisar.
>
> **Cómo.** Para cada observación cumple el criterio escrito y verifícalo en pantalla (`npm run dev`) con una cuenta de administrador antes de marcarla «Aplicada»; las de base de datos se prueban con una base de pruebas. Al terminar corre `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build`, y entrega una tabla con cada observación, los archivos cambiados y el resultado de su criterio, más la lista de lo que no se pudo hacer y por qué.
