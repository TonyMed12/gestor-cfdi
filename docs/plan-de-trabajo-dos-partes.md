# Plan de trabajo en dos partes (para trabajar en paralelo)

Todo lo pendiente del sistema, dividido entre **dos personas** que pueden trabajar al mismo tiempo sin pisarse los archivos. Cada tarea trae un resumen y el criterio clave; el detalle completo de las observaciones (identificadores O-xx, C-xx y UX-xx) está en `docs/observaciones-revision.md` (en el repositorio) y el diseño de la clasificación (CL-xx) en `docs/clasificacion-por-reglas.md` (se entrega aparte).

Voz de los textos: **impersonal** (sin «tú» ni «usted»). Solo modo claro y pantalla de PC.

---

## 0. Reglas para trabajar juntos

**Ramas.** `main` es la base. Cada persona trabaja en su rama: `parte-a/diseno` y `parte-b/logica`. Se integran en `main` con pull request, en el orden de la sección 4. Sin coautoría (`Co-Authored-By`) en ningún commit. Un commit por tarea, con el mensaje `A-03. …` o `B-02. …`.

**Cada persona solo toca sus archivos** (propiedad por archivo). Si necesita un cambio en un archivo de la otra, lo pide con un mensaje y lo hace la dueña o el dueño.

| Parte A: diseño y pantallas | Parte B: lógica, datos y clasificación |
|---|---|
| `src/components/**` (incluye `ui/`, `Sidebar`, `menu`) | `src/lib/**` (incluye `datos.ts`, `cierre.ts`, `bitacora*.ts`, `anomalias*.ts`, todo `clasificacion/`) |
| `src/app/globals.css` | `supabase/**` (scripts nuevos **del 52 al 69**) |
| `src/app/dashboard/**`, `bandeja/**`, `revision/**`, `entrada/**`, `resumen/page.tsx` | `src/app/usuarios/**`, `configuracion/**`, `bitacora/**`, `categorias/**`, `claves/**`, `reglas/**` |
| `src/app/clientes/**` | `src/app/resumen/CerrarPeriodo.tsx` y `src/app/resumen/acciones.ts` |
| `src/app/login/**` | `pruebas/**` (todas las pruebas automáticas) |

Nadie edita `package.json` ni `next.config.ts` sin avisar. Las pruebas que comparan textos las actualiza la persona que cambia el texto.

**Contratos entre las dos partes** (para no esperarse):
1. **`DialogoAviso`** (tarea A-05): la Parte A lo crea **primero** (en las primeras 2 horas) y lo sube a `main`. La Parte B lo usa en el cierre (B-03). Interfaz: `<DialogoAviso abierto titulo tono ("aviso" | "error" | "info") alCerrar accion?={{ etiqueta, href | onClick }}>mensaje</DialogoAviso>`.
2. **Facturas canceladas** (B-01 y A-08): B agrega `canceladas: number` al tipo `Cliente` y deja de contarlas en `conError`; A muestra el campo. Mientras no esté, A programa contra el campo con valor 0 por omisión.
3. **Confianza de la clasificación** (B-08 y A-17): B entrega en cada concepto `confianza`, `motivo` y `dudoso`; A los muestra en la revisión.
4. **Bitácora** (`bitacora.ts`, `bitacora-texto.ts`): solo la edita B. Si A necesita una acción nueva, la pide.

**Antes de cada commit:** `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build` sin errores (hoy: 543 pruebas, 534 pasan, 0 fallan, 9 omitidas).

**Niveles de prioridad:** **P1** antes de la entrega del 4 de diciembre (rápido y visible); **P2** a continuación; **P3** después.

---

## 1. Parte A: diseño y pantallas

Horas aproximadas: **P1 ≈ 21 h · P2 ≈ 22 h · P3 ≈ 10 h o más**.

### P1: antes de la entrega

| Id | Qué hacer | Archivos | Criterio clave | Horas |
|---|---|---|---|---|
| A-01 | **Rótulo de la prioridad (O-11).** «Empieza por esta: es la más urgente» pasa a **«Prioridad urgente»**; «Empieza por esta: es la primera de la lista» pasa a «Primera de la lista»; `aria-label` «Factura de mayor prioridad» | `bandeja/page.tsx` (líneas 225 y 231) | No queda «Empieza por esta» en ninguna pantalla | 0.5 |
| A-02 | **Texto de «Por categoría» (O-10).** «Suma por categoría de las facturas aprobadas de este cliente en todos sus meses, antes de impuestos. No incluye las pendientes, rechazadas ni canceladas. Los totales oficiales de cada mes están en el resumen del periodo.» | `clientes/[clienteId]/page.tsx` (línea 290) | El texto dice qué suma, qué excluye y dónde ver los totales | 0.5 |
| A-03 | **Descripciones de encabezado y de tarjetas en las pantallas de la Parte A (O-02, O-04, O-09).** Redactar en voz impersonal y en una o dos oraciones. Tablero: «Resumen del trabajo pendiente con las facturas de los clientes y orden sugerido para atenderlo.» Clientes: «Consulta de facturas, archivos y periodos de cada cliente. Cada cliente cuenta con un repositorio propio, separado de los demás.» Bandeja de entrada: «Carga de facturas en XML, PDF o foto sin elegir cliente: cada una se lee y se envía al repositorio que le corresponde según su RFC.» Resumen: «Totales por categoría de un cliente y un mes, con opción de exportarlos y cerrar el periodo.» Ficha: «Archivos del cliente, formas de recibir sus facturas y pendientes por atender.» Revisión: título **«3. Decisión sobre la factura»** (igual antes y después de decidir) y descripción «Apruebe la clasificación si es correcta, corrija las categorías o rechace la factura.» sin voz de «tú» | `dashboard`, `clientes`, `entrada`, `bandeja`, `resumen/page.tsx`, `revision` | Sin modismos ni «Tu»; máximo 2 oraciones y 30 palabras; mismos tamaños y colores | 2 |
| A-04 | **«Qué hacer hoy» destacado (O-05).** Borde o franja de acento, fondo `accent-tint`, título `text-title`, «Prioridad 1» en la primera tarea, números con el color de su urgencia y botón `primario` solo en la primera tarea | `dashboard/page.tsx` | Se identifica como el bloque principal a primera vista; un solo botón primario | 2 |
| A-05 | **`DialogoAviso` (O-15, decisión D-05).** Ventana modal sobre `<dialog>` nativo, con ícono por tono, título, mensaje y botón de acción; foco atrapado y Esc. Se abre sola al intentar una acción bloqueada y se conserva el aviso en línea. **Subirlo a `main` en las primeras 2 horas** | `components/ui/DialogoAviso.tsx` (nuevo), `guia-diseno` | Accesible con teclado y lector de pantalla; mismos colores y tamaños; sin dependencia nueva | 4 |
| A-06 | **Fecha y hora en el tablero (O-03).** Insignia con ícono de calendario, día de la semana, día y mes, y hora en 12 horas («Hoy es jueves 2 de diciembre · 8:30 p. m.»), zona `America/Mexico_City`, actualizada cada minuto en el navegador, con `<time datetime>` | `dashboard/page.tsx` y un componente de cliente | Coincide con la hora de la Ciudad de México; sin aviso de hidratación | 2 |
| A-07 | **Botones con transiciones y estados claros (O-01).** Transición de 150 a 200 ms; reposo, cursor encima, pulsado (`active:scale-[0.98]`), foco con teclado y deshabilitado bien distintos en cada variante; el botón «cargando» no cambia de ancho; íconos que giran al abrir (menú «Acciones», «Agregar…»). Los botones sueltos reutilizan `clasesBoton` | `components/ui/Boton.tsx`, `Sidebar.tsx`, `BotonSalir.tsx`, `ui/Pestanas.tsx`, `ui/Ayuda.tsx`, `BuscadorUuid.tsx` | Cinco estados distinguibles; altura mínima 40/44/48 px; contraste 4.5:1; sin animación con «reducir movimiento» | 4 |
| A-08 | **Canceladas no son «error» (O-07, parte de pantalla).** En tablero y ficha del cliente, mostrar las canceladas con su estado propio («Cancelada ante el SAT», tono aviso o neutro) con el campo `canceladas` que entrega B-01; la tarea «Resuelve N archivos con error» solo cuenta fallos de lectura | `dashboard/page.tsx`, `clientes/[clienteId]/page.tsx` | Una cancelada no suma a «Con error» ni pide reintentar | 1.5 |
| A-09 | **Resultado de subida (C-06 y C-17).** La etiqueta final coincide con el estado real («Leído», «Por revisar») y un archivo **sin cliente** se muestra como «Recibido, sin cliente» (tono aviso), no como error, con enlace a «Asignar a un cliente» | `components/SubidorXml.tsx`, `clientes/[clienteId]/SubirArchivos.tsx`, `entrada/**` | Nunca «Leído y guardado» junto a «Recibido»; un sin cliente no cuenta como fallido | 2 |
| A-10 | **Rótulo del tipo de comprobante (C-08).** En una factura recibida, mostrar primero «Gasto del cliente» y el tipo del CFDI como dato secundario («Tipo de comprobante: Ingreso (del emisor)») | `components/ui/VistaFactura.tsx`, `bandeja/page.tsx` | No hay una palabra «Ingreso» sola junto a una factura recibida | 1.5 |
| A-11 | **Doble punto y motivo repetido (C-12).** Quitar el punto sobrante del motivo de rechazo y mostrar el motivo una sola vez en «Excluidas del resumen» | `revision/[facturaId]/RevisionClient.tsx`, `resumen/page.tsx` | El motivo aparece una vez y sin puntuación duplicada | 0.5 |

### P2: a continuación

| Id | Qué hacer | Archivos | Criterio clave | Horas |
|---|---|---|---|---|
| A-12 | **Resumen del periodo con hilo (O-16).** Orden: selector y estado (Abierto o Cerrado); tres tarjetas (incluidas, pendientes, excluidas); cifras; totales por categoría; facturas que quedan fuera; estimación de IVA; aciertos plegados; exportar; cerrar. Las ayudas junto a cada cifra | `resumen/page.tsx` | De arriba abajo se lee qué periodo, cuánto suma, de dónde sale, qué quedó fuera y cómo cerrarlo; las tres tarjetas suman el total de facturas | 5 |
| A-13 | **Grupos y subcategorías bien separados (O-13).** Cada grupo con su cabecera y conteo en una insignia, borde o fondo suave y 16 a 24 px entre grupos, en «Totales por categoría», «Excluidas del resumen», conceptos de la revisión y «Por categoría» | `resumen/page.tsx`, `revision/**`, `clientes/[clienteId]/page.tsx` | Se ve dónde termina un grupo y empieza otro | 3 |
| A-14 | **Aviso de factura tras el cierre (C-18).** Mensaje «Llegó 1 factura después del cierre» con enlace a revisarla, usando `DialogoAviso` solo al entrar si hay urgentes y el aviso en línea siempre | `resumen/page.tsx` | Aparece con pendientes en un periodo cerrado y desaparece al decidirlas | 1.5 |
| A-15 | **Factura aprobada de un periodo cerrado (C-14).** Mostrar «Periodo cerrado el …» y la acción «Cambiar con motivo» (mínimo 5 letras) para administrador y contador | `revision/[facturaId]/RevisionClient.tsx` | Sin motivo no se guarda; el cambio queda en la bitácora | 3 |
| A-16 | **Solo categorías del lado correcto (C-10).** En facturas recibidas, el selector de corrección no ofrece categorías de ingreso, y al revés | `revision/[facturaId]/RevisionClient.tsx` | Una recibida no muestra «Otros ingresos», «Servicios prestados» ni «Ventas de bienes» | 1.5 |
| A-17 | **Revisión en dos columnas (C-09 y UX-04).** Documento a la izquierda, decisión fija a la derecha, progreso «3 de 16» y acceso a la siguiente. Mostrar la confianza, el motivo y la alternativa que entrega B-08 (CL-07) | `revision/[facturaId]/RevisionClient.tsx` | Los tres botones siempre visibles sin desplazarse; la propuesta dice por qué | 6 |
| A-18 | **Botones y tablas sin desbordes (C-11).** «Crear la regla», la tabla de corrección y la acción «Borrar» de las reglas quedan visibles sin cortarse en 1024 px | `revision/**`, `components/ui/Tabla.tsx`, `reglas` (pedir a B el cambio en `reglas/**`) | Ningún botón de acción queda fuera de pantalla | 2 |

### P3: después, si el dueño las confirma

Propuestas de diseño **UX-01 a UX-16** (un solo botón primario, paleta de estados única, menos saturación, tablas con encabezado fijo y orden, búsqueda global Ctrl+K, primeros pasos, errores en línea, permisos explicados, deshacer, textos uniformes, accesibilidad, PDF con encabezado, guía de diseño y movimiento sobrio). Se piden por identificador. **≈ 10 h o más.**

---

## 2. Parte B: lógica, datos y clasificación

Horas aproximadas: **P1 ≈ 25 h · P2 ≈ 21 h · P3 ≈ 25 h o más**.

### P1: antes de la entrega

| Id | Qué hacer | Archivos | Criterio clave | Horas |
|---|---|---|---|---|
| B-01 | **Canceladas no son error (O-07, parte de datos).** Contar las canceladas aparte (`canceladas` en `Cliente`), dejar `conError` solo para fallos de lectura y separar el texto de ayuda según el motivo. **Avisar a A cuando esté** | `lib/datos.ts`, `lib/types.ts`, `clientes/[clienteId]/acciones.ts` | Una cancelada no aumenta «Con error» | 3 |
| B-02 | **SAT sin contradicción (O-08).** La insignia SAT refleja el estado guardado (cancelada) y, si el dato falta, se completa al reconsultar. Comprobar por qué hay archivos con motivo «Cancelada ante el SAT» y «SAT: Sin consultar» | `lib/datos.ts`, `lib/sat.ts`, acciones del cliente | Insignia y motivo nunca se contradicen | 1.5 |
| B-03 | **Consulta al SAT obligatoria para cerrar (O-14).** Quitar la casilla «Continuar sin consultar ahora». El cierre exige consulta con menos de 24 horas (configurable), validada **en el servidor** (y en la función de base de datos si es posible). Excepción: servicio del SAT caído tras reintentos, con motivo de 5 letras o más guardado en bitácora. Usar `DialogoAviso` (A-05) para el aviso de pendientes y de consulta | `resumen/CerrarPeriodo.tsx`, `resumen/acciones.ts`, `lib/cierre.ts`, script nuevo | No se puede cerrar sin consulta reciente ni llamando directo a la acción; pruebas de ambos caminos | 4 |
| B-04 | **Bitácora de dos pasos (O-06).** Registrar «quitar la app de códigos» y «exigir o dejar opcionales los dos pasos» antes de hacer el cambio; script que amplíe `accion_bitacora`; textos y filtros | `usuarios/acciones.ts`, `lib/bitacora.ts`, `lib/bitacora-texto.ts`, script nuevo | Cada acción aparece con fecha, administrador y persona; si no se puede registrar, no se hace | 3 |
| B-05 | **Bitácora más clara (C-15 y C-16).** El cierre y la exportación dicen «2 incluidas y 1 excluida», no «3 facturas»; el filtro «Corrigió o rechazó» se separa en «Corrigió la clasificación» y «Rechazó una factura» | `lib/bitacora-texto.ts`, `bitacora/page.tsx` | El número coincide con el del resumen cerrado; cada opción devuelve lo que dice | 1.5 |
| B-06 | **Prioridad (C-07).** «Primera factura de este proveedor» pasa a aviso informativo; la prioridad «alta» queda para cancelada, monto atípico, lista 69-B o efectivo sobre el límite | `lib/datos.ts`, `lib/anomalias.ts` | En un cliente nuevo no todo es «alta» | 2 |
| B-07 | **Nómina como gasto y egreso que hereda (CL-04).** Un CFDI de nómina emitido por el cliente se clasifica como gasto «Sueldos y salarios»; un egreso con relacionado hereda su categoría con importe negativo; pago y traslado no se clasifican | `lib/clasificacion/**` (nuevo), `lib/datos.ts` | Casos de aceptación de la sección 10 de `clasificacion-por-reglas.md` | 5 |
| B-08 | **Esqueleto del motor (CL-01).** Módulo `lib/clasificacion/` con las capas, el tipo `ResultadoClasificacion` (categoría, capa, origen, confianza, motivo, dudoso, alternativas, deducible, alertas) y pruebas del contrato; `elegirCategoria` pasa a llamarlo con el mismo contrato | `lib/clasificacion/**`, `lib/categorias-por-defecto.ts` | Todas las pruebas actuales siguen pasando | 4 |
| B-09 | **Descripciones en las pantallas de la Parte B (O-02, O-09).** Usuarios: «Alta de las personas del despacho, con su rol y los clientes que atiende cada una.» Configuración: «Ajustes de las alertas y de la confirmación de lecturas. Ninguna opción aprueba facturas; cada cambio queda registrado en la bitácora.» Categorías, claves, reglas, archivos rechazados, bitácora y clientes eliminados con el mismo criterio (tabla de la observación O-02) | `usuarios`, `configuracion`, `categorias`, `claves`, `reglas`, `bitacora` | Mismo criterio que A-03 | 1 |

### P2: a continuación

| Id | Qué hacer | Archivos | Criterio clave | Horas |
|---|---|---|---|---|
| B-10 | **Prefijos por jerarquía (CL-02).** Reglas por clase (6 dígitos), familia (4) y segmento (2), generadas del catálogo del SAT (`catCFDI_V_4_20261106.xls`, en el historial de git); sustituye a las 14 divisiones | `lib/clasificacion/**`, `scripts/` | Cobertura medida con el conjunto de referencia | 6 |
| B-11 | **Palabras clave y reglas de concepto (CL-03).** Diccionario con normalización, palabras completas y exclusiones | `lib/clasificacion/**` | «papel» no se activa con «papelera» | 4 |
| B-12 | **Motivo, confianza y dudoso (CL-06).** Capas con confianza fija, desempate y «Clasificación dudosa» con su alternativa; se entrega a A para la revisión (A-17) | `lib/clasificacion/**`, `lib/datos.ts` | Cada concepto trae `motivo`; dos capas en conflicto dan `dudoso` | 5 |
| B-13 | **Conjunto de referencia y métricas (CL-08).** 300 conceptos etiquetados por un contador, prueba automática e informe de errores | `pruebas/clasificacion/**` | Cobertura ≥ 90 %, precisión Alta ≥ 97 %, global ≥ 85 % | 6 |

### P3: después

- **B-14. Aprobación automática (O-17, decisión D-03).** Interruptor en Configuración (apagado por omisión) y tope de monto; función de base de datos `aprobar_factura_automatica` que vuelve a comprobar XML, SAT vigente (consulta de menos de 24 horas), categoría por clave a mano o regla de emisor, sin alertas, periodo abierto y monto bajo el tope; bitácora «Aprobación automática»; filtro y «Devolver a revisión» con motivo. **≈ 8 h.** Requiere B-12.
- **B-15 a B-20 (CL-05, CL-09 a CL-14).** Uso del CFDI y forma de pago, deducibilidad por reglas, categorías con subcategorías, reglas en la base y pantalla «Probar», aprendizaje por historial, emisores conocidos y perfil fiscal del cliente. **≈ 40 h.**

---

## 3. Paso final conjunto (una sola persona, al terminar las dos partes)

| Id | Qué hacer | Horas |
|---|---|---|
| F-01 | **Comillas (O-12).** Reemplazar «…» por "…" en las ~181 líneas de ~84 archivos de `src/` (pantallas, exportaciones y bitácora); en JSX usar `&quot;`; actualizar las pruebas de textos. Se hace **al final** porque toca casi todos los archivos y chocaría con las dos partes | 2 |
| F-02 | Pasada de textos: comprobar la voz impersonal en todo el sistema | 1 |
| F-03 | `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test`, `npm run build` y recorrido en pantalla con administrador, contador, auxiliar y cliente | 2 |

---

## 4. Orden de integración

1. **A-05 (`DialogoAviso`)** a `main` en las primeras 2 horas: desbloquea a la Parte B.
2. **B-01** a `main` apenas esté: desbloquea A-08.
3. Cada parte integra sus tareas **P1** en `main` por pull requests pequeños (una o dos tareas), con las pruebas en verde.
4. Después las **P2**, y al final el **paso F** una sola persona.
5. Nadie hace `push` directo a `main`. Cada pull request lo revisa la otra persona.

---

## 5. Balance

| | P1 | P2 | P3 |
|---|---|---|---|
| Parte A | ≈ 21 h | ≈ 22 h | ≈ 10 h o más |
| Parte B | ≈ 25 h | ≈ 21 h | ≈ 48 h o más |
| Paso final | 5 h | | |

Con la entrega el 4 de diciembre no alcanza para todo. Lo recomendable es cerrar las **P1** de ambas partes y el paso final, y dejar las P2 y P3 como siguiente fase ya diseñada.
