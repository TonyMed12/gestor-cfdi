# Resultado de las tareas pendientes (documento 53)

Fecha: 2 de diciembre de 2026. Rama `tareas-pendientes`. No se ha hecho ningún push.

## 1. Antes de usarlo

Ejecutar en Supabase, **en orden**, los scripts `44` a `51` de `supabase/`. El 44 y el 48 van solos (sin `begin`/`commit`). El proyecto de Supabase es compartido: avisar al equipo.

## 2. Recorrido en pantalla (T1): no se hizo

El recorrido completo necesita iniciar sesión y los scripts ejecutados. La tabla queda para llenarse.

| Paso | Resultado (bien / falla / confunde) | Pantalla | Qué pasó |
|---|---|---|---|
| *(pendiente)* | | | |

## 3. Estado por tarea

| Tarea | Estado | Qué falta comprobar |
|---|---|---|
| T3 restablecer contraseña y cambiar rol | Hecha, por probar | En pantalla |
| T4 archivos sin cliente | Hecha, por probar | En pantalla. Se permite asignar un documento en el que no se reconoció ningún RFC |
| T5 confirmación automática | Hecha, por probar | Ver nota 1 |
| T8 correo y teléfono del cliente | Hecha, por probar | En pantalla |
| T9 atajos de teclado | Hecha, por probar | Cronometrar una revisión (menos de 15 s) |
| T10 nombres unificados | Hecha, por probar | Revisión visual |
| T11 mensajes sin términos técnicos | Hecha, por probar | Los nombres de scripts siguen solo en comentarios del código |
| T12 dependencias | Hecha | `npm audit`: 0 vulnerabilidades |
| T13 búsqueda por folio | Hecha, por probar | Los casos y el tiempo (menos de 100 ms con 2,200 facturas) se probaron en una base simulada; falta en pantalla |
| T14 documentación | Hecha | Manual cotejado contra el código, no contra la pantalla (capturas: T20). El script 40 y `backlog-scrum.md` conservan menciones históricas |
| T15 bitácora | Hecha, por probar | Con filtro de cliente o texto, se filtra en el servidor de la aplicación |
| T16 categorías | Parcial | Ver nota 2 |
| T19 más de 1000 pendientes | Hecha, por probar | Con el script 51 la base filtra, ordena y pagina. Probada con 1,500 pendientes en una base simulada (primera página: unos 0.2 s); falta medir en Supabase |
| T17 cifras de alertas en el tablero | Hecha, por probar | Con el script 51 se cuentan en la base; solo facturas «Por revisar» |
| T18 vista previa del archivo original | No comprobada | La política de contenido ya permite el dominio de Supabase en imágenes y marcos; falta abrirlo con sesión y revisar la consola |
| T22 aciertos de categoría | Hecha, por probar | El origen de la propuesta se calcula con las reglas de hoy (no se guardaba el de entonces) |
| T23 fotos giradas | Hecha | Probada con escaneos sintéticos a 90, 180 y 270 grados (`PRUEBAS_OCR=1`); falta con fotos reales |
| T24 complemento de nómina | Hecha, por probar | Las nóminas ya guardadas no se rellenan; la muestra es un XML recortado, sin sello |
| T25 estimación de IVA | Hecha, por probar | En pantalla |
| T21 ofrecer regla por emisor | Hecha, por probar | Solo en facturas recibidas y cuando la corrección va a una sola categoría del despacho |
| T1 recorrido, T2 ensayo, T7 lista 69-B, T20 capturas | No hechas | Requieren a una persona (sesión, cronómetro, permiso de descarga, capturas) |
| O1–O7 e IA | No tocadas | No correspondían |

## 4. Notas para quien revisa

1. **T5, contradicción en el documento:** dice que con el interruptor apagado el resultado es idéntico al de antes, y también que apagado todo lo que no es XML va a «Por confirmar». Se siguió el criterio de aceptación: **con el interruptor apagado, todo PDF o foto queda «Por confirmar»**, aunque antes un PDF con buen texto pasaba a «Por revisar».
2. **T16:** una categoría usada por facturas aprobadas o de meses cerrados **no se puede borrar** (así esas facturas no cambian). Las demás en uso piden categoría de destino.
3. T3: una persona no puede restablecer su propia contraseña desde «Usuarios».
4. Commits: desde T8 se agrupan varias tareas por commit para ir más rápido; el documento pedía uno por tarea.
5. Los documentos `estado-de-requisitos.pdf` y `lista-completa-pendientes.pdf` que cita el documento 53 no están en el repositorio.

## 5. Recorrido en pantalla del 2 de diciembre (con Supabase real, scripts 44 a 51 ya aplicados)

Hecho con la sesión del administrador en `http://localhost:3000`. Solo lectura salvo que se diga lo contrario. El panel del navegador era angosto, así que lo visto es la versión de pantalla chica; falta mirar el escritorio.

| Paso | Pantalla | Resultado | Notas |
|---|---|---|---|
| 1 | Tablero | Bien | Saludo, nombre del despacho en el menú, cifras con color (rojo para errores, ámbar para faltantes), «Con alertas» y «Emisores en la lista 69-B» en 0, «Qué hacer hoy» y tabla por cliente |
| 2 | Usuarios (lectura) | Bien | Lista con rol, clientes («3 de 3» con «Cambiar»), dos pasos con «Restablecer», estado y «Más opciones». Falta probar restablecer contraseña y cambiar rol con un usuario de prueba |

### Hallazgos

1. **El tablero pone lo menos urgente arriba.** Las dos cifras de alertas y la tabla «Categorías propuestas que se aprobaron sin corregir» salen antes que las cifras de pendientes y que «Qué hacer hoy». Con pocos datos, esa tabla dice «Pocos datos» en todas sus filas y empuja lo importante hacia abajo. Propuesta: primero «Qué hacer hoy» y las cifras de pendientes, luego las alertas, la tabla por cliente y, al final y plegada, la de aciertos.
2. **Hay 3 archivos con error** de AGRO CONCENTRADORA ALCANTAR. Revisar el motivo de cada uno en el paso de cargas.
3. **Hay 13 facturas por revisar** de ese mismo cliente: sirven para probar la bandeja, los atajos y la regla por emisor.
4. **No usar a Cesar Díaz ni a Daniel Roque para probar** restablecer contraseña o cambiar rol: son personas reales del equipo. Crear un usuario de prueba para eso.
