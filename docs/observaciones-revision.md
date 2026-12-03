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

---

## 2. Decisiones pendientes

| Id | Tema | Opciones |
|---|---|---|
| D-01 | Voz de los textos de la aplicación | **Impersonal** («Alta de las personas del despacho…»), **usted** («Dé de alta…») o mantener **tú**. Hoy casi todo el sistema trata de «tú». Elegir una y aplicarla en pantallas, avisos, diálogos y manual |
| D-02 | Etiquetas de dos pasos en la lista de usuarios | Hoy: **Obligatorios** / **Opcionales**. El texto original de la petición llegó cortado; confirmar si se quería otra cosa |

---

## 3. Detectadas por Claude al revisar (por confirmar con el dueño)

| Id | Dónde | Observación | Cambio propuesto | Criterio |
|---|---|---|---|---|
| C-01 | Todas las pantallas con indicación de encabezado | Ver O-02 | Ver O-02 | Ver O-02 |
| C-02 | Panel angosto del navegador | En pantallas chicas las tablas se desplazan de lado y el menú «Acciones» queda cerca del borde | Revisar en celular cuando se retome el diseño móvil (hoy fuera de alcance) | Ninguna tabla oculta su columna de acciones sin que se note |

| C-03 | `src/app/usuarios/acciones.ts` (`restablecerDosPasos`, `exigirDosPasos`) | Quitar la app de códigos a una cuenta, o dejar de exigirle los dos pasos, baja la seguridad de esa cuenta y **no queda registrado en la bitácora** (sí quedan restablecer contraseña y cambiar rol) | Registrar ambas acciones en la bitácora con la persona afectada y quién las hizo (valores nuevos de `accion_bitacora`, script 52, y texto en `src/lib/bitacora-texto.ts`) | Cada una aparece en la bitácora con su fecha, el administrador y la persona; la lista de filtros de la bitácora incluye las acciones nuevas |

| C-04 | Tablero (`src/app/dashboard/page.tsx`, tarea «Resuelve N archivos con error» y tarjeta «Con error»), ficha del cliente (`src/app/clientes/[clienteId]/page.tsx`, filtro `estado=error`) y el «Siguiente paso» de esa ficha | Los 3 archivos «Con error» de AGRO CONCENTRADORA ALCANTAR no tienen un fallo de lectura: son XML bien leídos de facturas **canceladas ante el SAT**. Aun así el tablero dice «No se pudieron leer» y el siguiente paso sugiere «Reintentar» o «pídeselo de nuevo al cliente», que no aplica | Mostrar las canceladas con su propio estado («Cancelada ante el SAT», tono aviso o neutro) y no contarlas en «Con error»; limitar «Con error» a fallos reales de lectura; separar el texto del siguiente paso según el motivo | Una factura cancelada no aumenta la cifra «Con error» ni genera la tarea «Resuelve archivos con error»; su insignia dice «Cancelada»; el texto de ayuda no pide reintentar ni reenviar |
| C-05 | Lista de archivos de la ficha del cliente (insignia `SAT:`) | Esos mismos archivos muestran «SAT: Sin consultar» y, a la vez, «Cancelada ante el SAT». Se contradicen: si ya se sabe que está cancelada, la consulta se hizo | Que la insignia SAT refleje el estado guardado (cancelada) o, si la cancelación vino de otra fuente, que lo diga | La insignia SAT y el motivo nunca se contradicen para el mismo archivo |

| C-06 | Resultado de la subida de archivos (`src/app/clientes/[clienteId]/SubirArchivos.tsx`, paso 3 «Resultado») | Cada archivo dice «Leído y guardado: …» y, al lado, una etiqueta «Recibido». Dos estados distintos para lo mismo; «Recibido» sugiere que aún no se lee | Mostrar la etiqueta de estado real del archivo después de leerlo (por ejemplo «Leído» o «Por revisar») | La etiqueta y el texto del archivo nunca se contradicen y no cambian de tamaño ni de color |
| C-07 | Bandeja de revisión (`src/app/bandeja/page.tsx` y la prioridad en `src/lib/datos.ts`) | Las 3 facturas del cliente nuevo salen con «Prioridad alta: Primera factura de este proveedor». Con un cliente nuevo todo es «alta», así que «Empieza por esta: es la más urgente» pierde sentido | Que «primera factura de este proveedor» sea una alerta informativa y no suba la prioridad; reservar «alta» para cancelada, monto atípico, 69-B o efectivo sobre el límite. Decidir el criterio con el contador | En un cliente nuevo no todas las facturas son «alta»; el orden por prioridad distingue casos realmente urgentes |
| C-08 | Vista de la factura (`src/components/ui/VistaFactura.tsx`) y miniatura de la bandeja | La factura de un gasto recibido muestra «INGRESO» / «CFDI · INGRESO» porque es el tipo de comprobante del emisor. Quien revisa puede entender que es un ingreso del cliente, cuando es un gasto | Rotular «Tipo de comprobante: Ingreso (del emisor)» o mostrar primero «Gasto del cliente» y dejar el tipo del CFDI como dato secundario | No hay una palabra «Ingreso» sola junto a una factura recibida; la relación con el cliente se lee de un vistazo |
| C-09 | Pantalla de revisión (`src/app/revision/[facturaId]/RevisionClient.tsx`) | Los botones de decisión («3. Tu decisión») quedan al final de una pantalla larga; hay que bajar mucho tras comparar el documento. Revisar en pantalla de escritorio, donde puede que ya queden a la vista | Si en escritorio quedan lejos, fijar una barra de decisión (aprobar, corregir, rechazar y atajos) visible al pie o en una columna lateral | En un escritorio de 1080 px, los tres botones están visibles sin desplazarse al revisar una factura de 2 a 3 conceptos |

---

## 4. Prompt para aplicar todo al final

> Eres un desarrollador que continúa un proyecto existente (Next.js 16, Supabase, Tailwind 4) en `main` actualizado. Aplica **todas** las observaciones del archivo `docs/observaciones-revision.md` que estén en estado «Pendiente», en una rama `diseno/observaciones`, con un commit por observación y **sin coautoría**. No hagas `push`.
> Reglas: conserva los tamaños (escala `text-display` a `text-micro`, alturas de botón de 40, 44 y 48 px) y los colores de los tokens de `src/app/globals.css`; no agregues colores sueltos; solo modo claro y pantalla de PC; respeta `prefers-reduced-motion`; los textos en español de México, formales y comprensibles según la decisión D-01.
> Para cada observación cumple el criterio escrito en el archivo y verifica en pantalla (`npm run dev`) antes de marcarla como «Aplicada». Al terminar corre `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build`, y entrega una tabla con cada observación, el archivo cambiado y el resultado de su criterio.
