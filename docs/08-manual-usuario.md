# Manual de usuario

Tarea N2 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md). Para quien usa la aplicación «Lector de facturas» en un despacho contable, y para los clientes del despacho que envían sus facturas. No hace falta saber de sistemas. Para instalarla, ve al [manual de instalación](07-manual-instalacion.md).

> **Estado de este manual.** Describe cómo se usa cada pantalla según el código de la rama `pendientes-y-diseno`. **Todavía no se ha recorrido en la aplicación con datos**: si un botón o un mensaje se llama distinto en pantalla, manda la pantalla y hay que corregir aquí. Las secciones del tablero, la lista de clientes, la ficha del cliente (con sus periodos, faltantes y datos) y el detalle del archivo se escribieron mientras esas pantallas se estaban rediseñando: son las primeras que hay que volver a comparar (ver «Qué revisar al tomar las capturas», al final).

> **Faltan las capturas.** El criterio de la tarea pide una captura de la aplicación real en cada flujo. No se han tomado. Cada lugar donde va una está marcado así: `> **Captura pendiente (C-00):** pantalla y qué debe mostrar`. Al tomarla, guarda la imagen en `docs/capturas/` con el mismo número (`C-01.png`), sustituye el marcador por la imagen y marca la casilla de la lista de abajo. Usa datos de prueba, nunca los de un cliente real.

## Lista de capturas por tomar

| | N.º | Pantalla | Qué debe mostrar |
|---|---|---|---|
| [ ] | C-01 | Iniciar sesión | El formulario con «Correo», «Contraseña» y el botón «Entrar» |
| [ ] | C-02 | Verificación en dos pasos, alta | «Paso 2 de 3: escanea este código con la app», con el código QR (de una cuenta de prueba) |
| [ ] | C-03 | Verificación en dos pasos, al entrar | «Paso 2 de 2: escribe el código de tu app» |
| [ ] | C-04 | Tablero | Las cinco cifras, «Qué hacer hoy» y «Pendientes por cliente» con al menos tres clientes |
| [ ] | C-05 | Clientes y archivos | Las tarjetas de clientes con sus insignias y el botón «Agregar cliente» |
| [ ] | C-06 | Agregar un cliente | El paso «Aviso de privacidad» con la casilla marcada |
| [ ] | C-07 | Bandeja de entrada | «Paso 3 de 3: resultado» con un archivo recibido y uno con error, y la tarjeta «Sin cliente» |
| [ ] | C-08 | Ficha del cliente, «Archivos» | Las pestañas, las tres cifras y la lista con archivos en distintos estados |
| [ ] | C-09 | Ficha del cliente, «Recibir facturas» | «Subir facturas» en el paso 3, con el resultado de cada archivo |
| [ ] | C-10 | Ficha del cliente, «Enlace de envío» | El enlace y la contraseña temporal recién generada (oculta con puntos) |
| [ ] | C-11 | Ficha del cliente, «Correo para facturas» | La dirección y la tabla «Últimos correos» con un correo recibido |
| [ ] | C-12 | Enlace del cliente | «Paso 1 de 4: escribe la contraseña» |
| [ ] | C-13 | Enlace del cliente | El resultado y el aviso «Tu contador ya tiene lo que enviaste» |
| [ ] | C-14 | Portal «Mis facturas» | Las cifras «Listos», «En proceso», «Con error» y la lista «Archivos enviados» |
| [ ] | C-15 | Ficha del cliente, archivo con error | Un archivo «Con error» con su motivo y el botón «Reintentar» |
| [ ] | C-16 | Archivos rechazados por seguridad | La tabla «Constancia de rechazos» con un renglón |
| [ ] | C-17 | Detalle de un archivo PDF | «El documento» a la izquierda y «Lectura del documento» a la derecha, con un campo de «Confianza baja» y su formulario de corrección abierto |
| [ ] | C-18 | Detalle de un archivo PDF | El aviso «Por confirmar: todavía no entra a ningún resumen» con el botón «Confirmar la lectura» |
| [ ] | C-19 | Bandeja de revisión | Las cifras, los filtros, «Empieza por esta» y la tabla con varias facturas |
| [ ] | C-20 | Bandeja de revisión | El diálogo «Vista rápida de la factura» |
| [ ] | C-21 | Revisión de una factura | Las dos columnas: «El documento» y los pasos de la decisión |
| [ ] | C-22 | Revisión de una factura | El modo de corrección y el diálogo «¿Guardar la corrección y aprobar esta factura?» |
| [ ] | C-23 | Revisión de una factura | El campo «Motivo del rechazo» |
| [ ] | C-24 | Bandeja de revisión | Varias casillas marcadas y el resultado de «Aprobar seleccionadas» |
| [ ] | C-25 | Bandeja de revisión | Una fila con alertas («PPD sin complemento de pago», «Falta el tipo de cambio») |
| [ ] | C-26 | Revisión de una factura | El aviso «Para revisar: emisor en la lista 69-B» |
| [ ] | C-27 | Revisión de una factura | La tarjeta «Moneda y tipo de cambio» con el formulario abierto |
| [ ] | C-28 | Categorías | «Agregar categoría» y una categoría abierta con «Editar» |
| [ ] | C-29 | Claves del SAT | La tabla con varias claves marcadas y la barra «Asignar a las seleccionadas» |
| [ ] | C-30 | Reglas por emisor | «Nueva regla» y la tabla con una regla |
| [ ] | C-31 | Faltantes de un cliente | La tabla «Documentos que faltan» con los tres tipos |
| [ ] | C-32 | Faltantes, «Avisar al cliente» | El paso «Mandarlo» con los tres botones |
| [ ] | C-33 | Resumen del periodo | Las siete cifras y la tabla «Por categoría» |
| [ ] | C-34 | Resumen del periodo | La tarjeta «Exportar el resumen» |
| [ ] | C-35 | Resumen del periodo | «Cerrar el periodo», paso «Cerrar», con la lista de comprobación |
| [ ] | C-36 | Revisión de una factura de un periodo cerrado | El aviso «Periodo cerrado» con el campo «Motivo del cambio» |
| [ ] | C-37 | Periodos de un cliente | La tabla «Periodos mensuales» con uno abierto y uno cerrado |
| [ ] | C-38 | Usuarios del despacho | «Agregar un usuario» y la tabla «Personas con acceso» |
| [ ] | C-39 | Clientes asignados | La lista con casillas y la barra «Guardar asignación» |
| [ ] | C-40 | Configuración del despacho | Las dos tarjetas: efectivo y lista 69-B |
| [ ] | C-41 | Bitácora | La tabla con registros de varios tipos y «Exportar a CSV» |
| [ ] | C-42 | Datos de un cliente | «Aviso de privacidad», «Retención de cinco años» y «Exportar todos los datos» |
| [ ] | C-43 | Datos de un cliente | «Eliminar los datos del cliente», paso «Confirmar» (con un cliente de prueba) |
| [ ] | C-44 | Clientes eliminados | La tabla «Registro de eliminaciones» |
| [ ] | C-45 | Solicitudes ARCO | Las cifras, «Registrar una solicitud» y una solicitud por responder |
| [ ] | C-46 | Aviso de privacidad | El inicio de la página, con la versión |

---

## 1. Cómo trabaja la aplicación

La aplicación acompaña a cada factura por cinco etapas. Las pantallas del proceso las muestran arriba, en una barra con cinco pasos, y marcan en cuál estás:

| Etapa | Qué pasa | Dónde |
|---|---|---|
| 1. **Recibir** | Llegan los archivos: los sube el despacho o los manda el cliente | «Bandeja de entrada», ficha del cliente, enlace de envío, correo, portal |
| 2. **Leer** | La aplicación lee cada archivo, lo valida, pregunta al SAT si la factura está vigente y propone una categoría | «Clientes y archivos» |
| 3. **Revisar** | Una persona aprueba, corrige o rechaza cada factura | «Bandeja de revisión» |
| 4. **Resumir** | Las facturas aprobadas se suman por categoría en el resumen del mes | «Resumen del periodo» |
| 5. **Cerrar** | Se exporta el resumen y se cierra el mes | «Resumen del periodo» |

Tres ideas que conviene tener presentes:

- **Nada queda firme sin que una persona lo apruebe.** La aplicación propone; el administrador o el contador deciden.
- **El XML manda.** El XML es la factura; el PDF y la foto son copias. Una factura leída de un PDF o de una foto puede tener errores de lectura, y cuando llega su XML, el XML la reemplaza.
- **Todo queda anotado.** Subir, aprobar, corregir, rechazar, exportar y cerrar quedan en la bitácora con el nombre de quien lo hizo y la hora.

Casi todas las pantallas terminan con un recuadro **«Siguiente paso»** (o **«Todo al día»**) que dice qué conviene hacer después y trae el botón para ir. Junto a los términos fiscales hay una ayuda **«¿Qué es esto?»**.

## 2. Qué puede hacer cada quien

El menú solo muestra lo que tu rol puede usar. Tu nombre y tu rol aparecen abajo del menú, junto a «Verificación en dos pasos», «Cerrar sesión» y «Aviso de privacidad».

### Administrador

Ve a **todos los clientes** del despacho y todo el menú: «Tablero», «Bandeja de entrada», «Clientes y archivos», «Bandeja de revisión», «Resumen del periodo», «Categorías», «Claves del SAT», «Reglas por emisor» y el grupo «Administración» («Usuarios», «Archivos rechazados», «Clientes eliminados», «Solicitudes ARCO», «Bitácora», «Configuración»).

Puedes hacer todo lo del contador y además:

- Crear usuarios, activarlos o desactivarlos, exigirles la verificación en dos pasos y restablecerla.
- Decidir qué clientes atiende cada contador y cada auxiliar.
- Cambiar la configuración (límite de efectivo, lista 69-B).
- Consultar y exportar la bitácora.
- Eliminar los datos de un cliente y consultar el registro de clientes eliminados.
- Llevar el registro de solicitudes ARCO.
- Consultar los archivos rechazados por seguridad.

### Contador

Ves solo **los clientes que el administrador te asignó**. Tu menú no tiene el grupo «Administración».

- Dar de alta clientes, editar su nombre, desactivarlos y agregarles categorías propias.
- Subir facturas y generar el enlace de envío y la dirección de correo de un cliente.
- Corregir y confirmar lecturas de PDF o foto.
- Aprobar, corregir y rechazar facturas, una por una o varias a la vez; marcar la deducibilidad; capturar el tipo de cambio.
- Agregar y editar categorías, asignar categorías a las claves del SAT, crear y borrar reglas por emisor.
- Generar el aviso al cliente con sus faltantes.
- Consultar al SAT, exportar el resumen y cerrar periodos.
- Descargar la exportación completa de los datos de un cliente (sin la bitácora).

No puedes: crear usuarios, cambiar la configuración, ver la bitácora, eliminar los datos de un cliente ni llevar las solicitudes ARCO.

### Auxiliar

Ves solo **los clientes que te asignaron** y el mismo menú que el contador. Subes archivos y consultas; no decides.

- Subir facturas en la «Bandeja de entrada» y en la ficha de un cliente (pestaña «Recibir facturas»).
- Ver los archivos, sus datos leídos, las facturas, las alertas, los faltantes, los periodos y los resúmenes; exportar el resumen de un periodo.
- Consultar categorías, claves y reglas.

Donde no puedes hacer algo verás el aviso **«Solo consulta»**, que dice quién sí puede. No apruebas ni rechazas facturas, no corriges lecturas, no cierras periodos, no das de alta clientes, no ves el enlace de envío ni el correo del cliente y no generas el aviso al cliente.

> Si eres contador o auxiliar y entras pero no ves ningún cliente ni ninguna factura, todavía no te han asignado clientes: pídeselo al administrador.

### Cliente con enlace (sin cuenta)

Tu contador te manda un enlace y, por otro medio, una contraseña temporal. Con eso entras a una página donde **solo subes los archivos XML** de tus facturas. No ves nada del despacho ni de otros clientes. Capítulo 5.3.

### Cliente con cuenta de portal

Tu contador te da un correo y una contraseña. Entras a **«Mis facturas»**, la única pantalla de tu menú: subes tus facturas (XML, PDF o foto) y ves si ya se recibieron. No ves importes, categorías, notas del despacho ni a otros clientes. Capítulo 5.5.

---

## 3. Entrar y verificación en dos pasos

### 3.1 Iniciar sesión

1. Abre la dirección de la aplicación que te dio tu despacho. Verás **«Iniciar sesión»**.
2. Escribe tu **«Correo»** y tu **«Contraseña»**. El botón «Mostrar» deja ver lo que escribiste.
3. Pulsa **«Entrar»**.

> **Captura pendiente (C-01):** pantalla «Iniciar sesión» con los campos «Correo» y «Contraseña» y el botón «Entrar».

Si ves **«Correo o contraseña incorrectos.»**, revisa que estén bien escritos. La aplicación no tiene «olvidé mi contraseña»: pide al administrador de tu despacho que revise tu cuenta o te dé una contraseña nueva.

El personal del despacho llega al **«Tablero»**; una cuenta de cliente llega a **«Mis facturas»**. Para salir, usa **«Cerrar sesión»**, abajo del menú: cierra la sesión de ese navegador.

### 3.2 Activar la verificación en dos pasos

Con la verificación en dos pasos, además de la contraseña escribes un código de 6 dígitos que cambia cada 30 segundos en una app de tu teléfono (Google Authenticator, Microsoft Authenticator o Authy).

- Si el administrador **la exige** para tu cuenta, la aplicación te lleva sola a configurarla la primera vez que entras y no deja pasar sin ella.
- Si no la exige, puedes activarla cuando quieras desde **«Verificación en dos pasos»**, abajo del menú.

1. En «Protege tu cuenta con un segundo paso», pulsa **«Activar la verificación»** (si te la exigen, este paso no aparece).
2. **Paso 1 de 3: instala una app de códigos en tu teléfono.** Cuando la tengas, pulsa **«Ya tengo la app»**.
3. **Paso 2 de 3: escanea este código con la app.** En la app elige «Agregar cuenta» y apunta la cámara al código. Si no puedes escanearlo, copia la clave que aparece bajo «¿No puedes escanearlo?». Pulsa **«Ya lo escaneé»**.
4. **Paso 3 de 3: escribe el código que te muestra la app** en «Código de 6 dígitos» y pulsa **«Activar la verificación»**.

> **Captura pendiente (C-02):** «Verificación en dos pasos», «Paso 2 de 3: escanea este código con la app», con el código QR de una cuenta de prueba.

### 3.3 Entrar con el código

Después de escribir correo y contraseña aparece **«Paso 2 de 2: escribe el código de tu app»**. Escribe el código que la app muestra en ese momento y pulsa **«Entrar»**.

> **Captura pendiente (C-03):** «Verificación en dos pasos», «Paso 2 de 2: escribe el código de tu app».

| Mensaje | Qué hacer |
|---|---|
| «El código no es correcto o ya venció. Escribe el que muestra tu app en este momento.» | Espera al siguiente código y escríbelo |
| «Demasiados intentos. Espera un momento y vuelve a intentar.» | Espera unos minutos |
| Perdiste o cambiaste tu teléfono | Pide al administrador que la restablezca desde «Usuarios» (capítulo 15.3) |

Si no te la exigen y ya no la quieres, en esa misma pantalla está **«Quitar la verificación en dos pasos»**. Si te la exigen, no se puede quitar.

---

## 4. Dar de alta un cliente

Lo hacen el administrador y el contador. El auxiliar ve «Solo consulta».

1. En el menú, abre **«Clientes y archivos»**.
2. Pulsa **«Agregar cliente»** (si aún no hay clientes, el formulario ya está abierto).
3. **Datos:** escribe la **«Razón social»** (como aparece en sus facturas) y el **«RFC»** (12 o 13 caracteres, sin espacios ni guiones). Pulsa «Siguiente».
4. **Aviso de privacidad:** marca la casilla que dice que el cliente conoce y aceptó el aviso. Puedes abrirlo con «Ver el aviso de privacidad». Sin esa casilla no se puede continuar. Queda registrada la versión aceptada, tu nombre y la fecha.
5. Pulsa **«Agregar cliente»**.

Al terminar verás **«Se agregó a …»** y dos botones: **«Subir sus facturas»** (te lleva a su ficha, pestaña «Recibir facturas») y **«Agregar otro cliente»**.

> **Captura pendiente (C-05):** «Clientes y archivos» con las tarjetas de clientes, sus insignias («Al día», «por revisar», «con error») y el botón «Agregar cliente».

> **Captura pendiente (C-06):** «Agregar un cliente», paso «Aviso de privacidad», con el cliente y su RFC arriba y la casilla marcada.

| Mensaje | Qué hacer |
|---|---|
| «El RFC debe tener 12 o 13 caracteres, sin espacios ni guiones.» | Corrige el RFC |
| «Ya tienes un cliente con ese RFC. Búscalo en la lista de abajo.» | Ese cliente ya existe |
| «Solo el administrador o el contador pueden dar de alta clientes.» | Pídeselo a uno de ellos |

Importante:

- **El RFC no se puede cambiar después.** Con él la aplicación reconoce de quién es cada factura. Revísalo antes de guardar.
- Si el administrador da de alta al cliente, después debe **asignarlo** a quien lo va a atender (capítulo 15.2); si no, los contadores y auxiliares no lo verán.
- Para cambiar la razón social o desactivar a un cliente: su ficha, pestaña **«Ajustes y datos»**, tarjeta «Datos del cliente». Un cliente sin la casilla **«Cliente activo»** deja de recibir facturas nuevas por la bandeja de entrada, por su enlace de envío y por correo; lo ya recibido se conserva. En las listas aparece con la insignia «Inactivo».

---

## 5. Recibir facturas

Hay cinco caminos. Todos terminan igual: el archivo queda en el repositorio del cliente y se lee.

| Camino | Quién | Qué acepta |
|---|---|---|
| Bandeja de entrada | Personal del despacho | XML, PDF, JPG, PNG (sin elegir cliente) |
| Ficha del cliente | Personal del despacho | XML, PDF, JPG, PNG y ZIP |
| Enlace de envío | El cliente, sin cuenta | Solo XML |
| Correo | El cliente o sus proveedores | XML, PDF, imágenes y ZIP adjuntos |
| Portal | El cliente, con cuenta | XML, PDF, JPG, PNG |

Límite en todos: **20 MB por archivo**.

### 5.1 Bandeja de entrada (sin elegir cliente)

Sirve cuando tienes archivos de varios clientes revueltos: cada factura se va sola al repositorio del cliente cuyo RFC es el emisor o el receptor.

1. En el menú, abre **«Bandeja de entrada»**.
2. **Paso 1 de 3: elige los archivos.** Arrástralos al recuadro o pulsa **«Elegir archivos»**.
3. **Paso 2 de 3: revisa la lista.** Quita con la «X» los que no correspondan. «Agregar más» suma archivos; «Quitar todos» empieza de nuevo. Pulsa **«Enviar N archivos»**.
4. **Paso 3 de 3: resultado.** Junto a cada archivo dice qué pasó. Los recibidos muestran a qué cliente fueron («archivo.xml → Cliente»).

> **Captura pendiente (C-07):** «Bandeja de entrada», «Paso 3 de 3: resultado» con un archivo recibido y otro con error, y debajo la tarjeta «Sin cliente».

Qué puede decir el resultado de un archivo que sí entró:

| Texto | Significa |
|---|---|
| «Leído y guardado: EMISOR → RECEPTOR · importe · SAT: Vigente» | XML leído; ya está en la bandeja de revisión |
| «Leída del PDF · SAT: … · confirma los datos cuando llegue el XML» | PDF leído como factura |
| «Leída por OCR · SAT: … · por confirmar: revisa los datos contra el documento» | Foto o escaneo leído; hay que confirmarlo (capítulo 7) |
| «Guardado para revisión» | PDF o imagen que no se pudo leer como factura; quedó guardado en el repositorio del cliente |

**Tarjeta «Sin cliente».** Si el RFC del emisor y el del receptor no son de ningún cliente activo, el archivo queda aquí con su motivo («Ningún cliente tiene el RFC … ni …»). Para resolverlo: da de alta al cliente (capítulo 4) y vuelve a subir el archivo. Hoy la pantalla no tiene un botón para asignar ni para quitar un archivo de esta lista: el renglón se queda como constancia.

Si una factura es entre dos clientes del despacho (uno la emite y otro la recibe), se guarda en el repositorio de los dos.

### 5.2 Desde la ficha del cliente

1. Abre **«Clientes y archivos»** y entra al cliente.
2. Pulsa **«Subir facturas»** (arriba a la derecha) o la pestaña **«Recibir facturas»**.
3. En la tarjeta «Subir facturas»: **Paso 1 de 3**, arrastra los archivos o pulsa **«Elegir archivos»**. Aquí sí puedes subir un **ZIP** con varios documentos (hasta 100 MB por ZIP).
4. **Paso 2 de 3:** revisa la lista. Un archivo que pasa del límite lleva la nota «no se va a subir». Pulsa **«Subir N archivos»**.
5. **Paso 3 de 3:** los resultados van apareciendo uno por uno. **No cierres la página** mientras diga «Subiendo y leyendo los archivos…». Cada archivo termina con la insignia «Recibido» o «No se recibió» y su motivo.
6. Pulsa **«Ver los archivos del cliente»** o **«Subir más archivos»**.

> **Captura pendiente (C-09):** ficha del cliente, pestaña «Recibir facturas», tarjeta «Subir facturas» en el paso 3 con el resultado de varios archivos.

Aquí la factura debe ser del cliente: si su RFC no es el emisor ni el receptor, el archivo queda «Con error» con ese motivo.

### 5.3 Enlace de envío (el cliente sube sin cuenta)

**En el despacho (administrador o contador):**

1. Ficha del cliente, pestaña **«Recibir facturas»**, tarjeta **«Enlace de envío»**.
2. Pulsa **«Generar enlace»**.
3. **1. Manda este enlace al cliente:** pulsa **«Copiar enlace»** y mándaselo.
4. **2. Comparte la contraseña temporal por un medio distinto al enlace:** pulsa **«Copiar contraseña»** (o «Mostrar» para verla) y mándala por otro medio. Por ejemplo: el enlace por correo y la contraseña por teléfono.

> **Captura pendiente (C-10):** tarjeta «Enlace de envío» con el enlace, la insignia «Vigente hasta el …» y la contraseña temporal recién generada, oculta con puntos.

A tener en cuenta:

- **La contraseña se muestra una sola vez.** Si sales de la página sin copiarla, o el cliente la pierde, hay que generar un enlace nuevo.
- El enlace vale **30 días**. La tarjeta muestra hasta qué día.
- **«Generar nuevo enlace»** pide confirmación: el enlace y la contraseña anteriores dejan de funcionar.
- Por el enlace solo entran archivos **XML**. Si el cliente necesita mandar PDF o fotos, usa el correo o el portal.

**Lo que hace el cliente:**

1. Abre el enlace. Verá **«Envía tus facturas»** y el nombre de su empresa.
2. **Paso 1 de 4: escribe la contraseña** y pulsa **«Continuar»**. No importan mayúsculas o minúsculas.
3. **Paso 2 de 4: elige los archivos.** Son los XML de sus facturas (su nombre termina en «.xml»; «¿Cuál es el XML?» lo explica). Hasta 20 archivos por envío.
4. **Paso 3 de 4: revisa la lista** y pulsa **«Enviar N archivos»**.
5. **Paso 4 de 4: resultado.** Si llegaron, verá **«Tu contador ya tiene lo que enviaste»**. Puede enviar más o cerrar la página.

> **Captura pendiente (C-12):** página «Envía tus facturas», «Paso 1 de 4: escribe la contraseña».

> **Captura pendiente (C-13):** página «Envía tus facturas» con el resultado del envío y el aviso «Tu contador ya tiene lo que enviaste».

| El cliente ve | Qué pasó y qué hacer |
|---|---|
| «La contraseña no es correcta. Te quedan N intentos.» | Escribirla de nuevo, tal como se la dieron |
| «Demasiados intentos. Espera 15 minutos y vuelve a intentar.» | Tras 5 intentos fallidos el enlace se bloquea 15 minutos |
| «Este enlace venció» | Pasaron los 30 días: generar uno nuevo |
| «Este enlace no es válido o ya fue reemplazado.» | Se generó un enlace nuevo después: mandarle el vigente |
| «No se pueden enviar facturas por aquí» | El cliente está desactivado en el despacho |
| «Escribe la contraseña para continuar.» | La sesión del enlace dura unas 2 horas: recargar la página y escribirla otra vez |

### 5.4 Por correo

Cada cliente puede tener una dirección de correo propia. Lo que llegue adjunto a esa dirección entra a su repositorio.

> **Depende de la instalación.** Para que funcione, quien instaló la aplicación debe contratar un servicio de correo entrante y configurarlo ([42-correo-entrante.md](42-correo-entrante.md)). Si no está listo, la tarjeta lo dice: «La recepción por correo aún no está activada» o «La dirección ya existe, pero todavía no recibe».

1. Ficha del cliente, pestaña **«Recibir facturas»**, tarjeta **«Correo para facturas»** (la ven el administrador y el contador).
2. Pulsa **«Generar dirección»**.
3. Pulsa **«Copiar dirección»** y dásela al cliente o a sus proveedores.
4. En **«Últimos correos»** verás cada correo que llegue: cuándo, quién lo mandó, su estado («Recibido», «Recibido en parte», «Rechazado», «Procesando») y qué pasó con cada adjunto.

> **Captura pendiente (C-11):** tarjeta «Correo para facturas» con la dirección y la tabla «Últimos correos» con al menos un correo recibido.

Reglas del correo:

- Solo entran como factura los XML y PDF donde el RFC del cliente es el emisor o el receptor. Otro PDF o una imagen quedan guardados para revisión.
- Un correo con más de 20 adjuntos, más de 30 MB en total o un archivo de más de 20 MB se rechaza completo.
- Las imágenes de la firma del mensaje se ignoran.
- **«Generar nueva dirección»** pide confirmación: lo que se envíe a la dirección anterior se descarta sin avisar.
- El remitente se anota como viene en el mensaje; sirve para saber de dónde llegó, no como prueba de identidad.

### 5.5 Portal del cliente («Mis facturas»)

**En el despacho (administrador):** crea la cuenta en «Usuarios» con el rol **«Cliente (portal)»** y elige el **«Cliente al que pertenece»** (capítulo 15.1). Entrégale su correo y su contraseña temporal.

**Lo que hace el cliente:**

1. Entra con su correo y su contraseña (capítulo 3). Llega a **«Mis facturas»**.
2. Sube sus archivos en los tres pasos de siempre: elegir, revisar la lista, **«Enviar N archivos»**. Acepta XML, PDF, JPG o PNG, hasta 20 por envío.
3. Abajo, en **«Archivos enviados»**, ve cada archivo con su estado:

| Estado | Significa |
|---|---|
| «Recibido» | «Lo recibimos; en un momento lo leemos.» |
| «Leyendo» | «Estamos leyendo el archivo.» |
| «Listo» | «Recibido y leído. Tu contador ya lo tiene.» |
| «Con error» | No se pudo procesar; junto al archivo dice por qué y qué hacer |

> **Captura pendiente (C-14):** portal «Mis facturas» con las cifras «Listos», «En proceso» y «Con error» y la lista «Archivos enviados».

Los motivos de error se le muestran al cliente en palabras sencillas, por ejemplo: «La factura es de otra empresa: tu RFC no aparece como emisor ni como receptor.», «Esta factura ya la habíamos recibido.», «La factura aparece cancelada ante el SAT.» o «No pudimos leer el archivo. Vuelve a enviarlo; si es una foto, que se vea completa y nítida.».

Si el cliente está desactivado verá «Tu cuenta ya no recibe facturas nuevas»: puede consultar lo enviado, no subir más.

---

## 6. Cuando un archivo se rechaza o no se puede leer

### 6.1 Estados de un archivo

En la ficha del cliente, cada archivo lleva una insignia:

| Estado | Significa | Qué sigue |
|---|---|---|
| «Recibido» | Se guardó y aún no se lee | Normalmente pasa solo a «Leyendo» |
| «Leyendo» | Se está leyendo | Si lleva más de 5 minutos así, usa «Reintentar» |
| «Por revisar» | Ya se leyó; espera una decisión | Bandeja de revisión (o confirmar la lectura, capítulo 7) |
| «Clasificado» | Su factura ya se aprobó | Nada |
| «Con error» | No se pudo leer, o la factura quedó excluida | Lee el motivo junto al archivo |
| «Sin cliente» | Solo en la bandeja de entrada: no es de ningún cliente | Capítulo 5.1 |

### 6.2 Motivos más comunes

| Motivo que verás | Por qué | Qué hacer |
|---|---|---|
| «Esta factura ya está en el repositorio de este cliente (mismo UUID fiscal)» | Un folio fiscal solo puede estar una vez por cliente | Nada: ya la tienes |
| «Ya está en el repositorio» | Es exactamente el mismo archivo que ya se subió | Nada |
| «El RFC del cliente (…) no es el emisor (…) ni el receptor (…) de la factura» | La factura es de otro contribuyente | Súbela al cliente correcto o por la bandeja de entrada |
| «El RFC del cliente no aparece en el PDF» | Lo mismo, en un PDF | Igual |
| «Leída, pero excluida: Cancelada ante el SAT» | El SAT la reporta cancelada | Queda guardada, fuera de los resúmenes. Pide al cliente la factura que la sustituye, si existe |
| «No es una factura CFDI válida», o un mensaje que nombra un dato del comprobante | El XML no cumple el formato oficial del SAT o está incompleto | Pide al cliente que lo descargue de nuevo |
| «Tipo no permitido (solo XML, PDF, JPG, PNG o ZIP)» | Es otro tipo de archivo (Word, Excel…) | Pide la factura en un formato aceptado |
| «El contenido no corresponde a su extensión» | El archivo dice ser una cosa y es otra | Pide el archivo original |
| «El archivo está vacío» / «Pasa de 20 MB» | — | Pide el archivo correcto o más ligero |
| «Rechazado por seguridad: …» | La revisión de seguridad lo detuvo. **No se guardó** | Pide el archivo original de la factura. El administrador ve la constancia en «Archivos rechazados» |
| «No se pudo revisar el archivo con el antivirus. Intenta de nuevo en unos minutos.» | Falla pasajera de la revisión | Vuelve a subirlo más tarde |
| «Reemplazado por el XML de la misma factura» | Era un PDF y después llegó su XML | Nada: los datos que valen son los del XML |
| «Ya está en el repositorio como XML de esta factura» | Subiste el PDF de una factura cuyo XML ya está | Nada |
| «Guardado para revisión: …» | PDF o foto que no se pudo leer como factura (por ejemplo, imagen borrosa) | Pide el XML o una imagen más nítida |
| «El ZIP está dañado o no se puede abrir», «El ZIP pasa de 100 MB», «El ZIP no contiene archivos» | Problema con el ZIP | Sube los archivos sueltos o un ZIP más chico |

> **Captura pendiente (C-15):** ficha del cliente, lista de archivos, con un archivo «Con error», su motivo y el botón «Reintentar».

### 6.3 Volver a leer un archivo

- **XML:** en la lista de archivos del cliente, el botón **«Reintentar»** aparece en los XML que quedaron con error, sin leer o atorados leyendo, siempre que aún no tengan factura. El resultado aparece bajo el botón.
- **PDF o imagen que se quedó sin leer:** abre el archivo; si sigue «Recibido», la tarjeta «Datos leídos» dice «No hay datos leídos de este archivo» y trae el botón **«Leer el documento»**.
- Para ver solo los archivos con problema: en la lista, **«Filtros»**, «Estado» = «Con error», **«Aplicar filtros»**. Desde el tablero, la cifra «Con error» lleva ahí.

### 6.4 Archivos rechazados por seguridad (administrador)

Menú **«Archivos rechazados»** (también desde «Usuarios», botón «Archivos rechazados»). La tabla **«Constancia de rechazos»** muestra el archivo, el motivo, por dónde llegó («Ficha del cliente», «Bandeja de entrada», «Enlace del cliente», «Portal del cliente», «Correo»), el cliente, quién lo subió y la fecha. Esos archivos no se guardaron: solo queda su nombre, tamaño y motivo. No hay nada que hacer en esta pantalla; es constancia.

> **Captura pendiente (C-16):** «Archivos rechazados por seguridad» con la tabla «Constancia de rechazos» y al menos un renglón.

---

## 7. Corregir una lectura de PDF o foto y confirmarla

Una factura leída de un PDF o de una foto puede traer datos mal leídos. Cuando la lectura es dudosa, la factura queda **«Por confirmar»**: no entra a ningún resumen y **no aparece en la bandeja de revisión** hasta que alguien revisa sus datos contra el documento. Corrigen y confirman el administrador y el contador; el auxiliar solo consulta.

> **Pantalla recién rediseñada.** El detalle del archivo se rediseñó mientras se escribía este manual. Los pasos de abajo siguen el código más reciente; es el primer capítulo que hay que comparar con la pantalla.

1. Abre **«Clientes y archivos»**, entra al cliente y, en la lista de archivos, pulsa **«Abrir»** en el PDF. Se abre el detalle del archivo. Arriba verás sus insignias: el estado del archivo, «Factura: Por confirmar» y «Leída de un PDF».
2. A la izquierda está **«El documento»**, con dos pestañas: **«Archivo original»** (el archivo tal como llegó) y **«Factura leída»** (los datos extraídos, armados como factura). A la derecha, **«Lectura del documento»**.
3. «Lectura del documento» dice cuántos campos hay por revisar y los agrupa en «Identificación de la factura», «Quién factura y a quién» e «Importes y pago». Cada campo lleva una insignia: «Confianza 92 %», **«Confianza baja: 40 %»** o **«Sin leer»**. Los marcados dicen por qué («Por qué está marcado: …»).
4. Compara cada campo marcado con el original. Si está mal, pulsa **«Corregir»**, escribe el **«Valor correcto»** tal como aparece en el documento (debajo dice el formato, por ejemplo «Importe sin comas, con punto decimal: 1234.50») y pulsa **«Guardar la corrección»**. El campo queda como «Corregido a mano».
5. Cuando todo coincida, en el aviso **«Por confirmar: todavía no entra a ningún resumen»** pulsa **«Confirmar la lectura»**. Si tienes una corrección abierta, primero guárdala o cancélala.
6. Verás **«Lectura confirmada»** y el botón **«Revisar la factura»**. La factura pasó a «Por revisar»: ya está en la bandeja de revisión.

> **Captura pendiente (C-17):** detalle de un archivo PDF con «El documento» a la izquierda y «Lectura del documento» a la derecha, con un campo de «Confianza baja» y su formulario de corrección abierto.

> **Captura pendiente (C-18):** el aviso «Por confirmar: todavía no entra a ningún resumen» con el botón «Confirmar la lectura».

Los campos que se pueden corregir: UUID (folio fiscal), tipo de comprobante, fecha de emisión, fecha de timbrado, RFC y nombre del emisor y del receptor, uso del CFDI, subtotal, total, moneda, forma de pago y método de pago.

A tener en cuenta:

- Cada corrección queda con tu nombre, la fecha y el valor anterior, en el **«Historial»** de la misma pantalla y en la bitácora. La confirmación también.
- Si la factura ya está aprobada o rechazada en un **periodo cerrado**, el formulario de corrección pide además el **«Motivo del cambio»** (al menos 5 letras).
- Si la calidad de la imagen no alcanza, la tarjeta lo dice («Calidad de imagen insuficiente») y arriba aparece «No se pudo leer como factura»: vuelve a escanear o fotografiar el documento con mejor luz, enfoque y resolución, o sube el XML.
- **Fotos (JPG o PNG):** el detalle sirve igual para imágenes, pero hoy, en la lista de archivos del cliente, «Abrir» en una imagen abre la imagen original y no esta pantalla. Para llegar a la lectura de una foto, entra por la pestaña **«Faltantes»** del cliente y pulsa **«Ver factura»** en su renglón («PDF sin XML»). Está anotado como incoherencia por corregir.
- Lo mejor sigue siendo conseguir el XML: al subirlo reemplaza a la lectura del PDF y ya no hay nada que confirmar. El detalle del PDF dirá «Los datos que valen son los del XML», con el botón «Abrir el XML».

El detalle de cualquier archivo (también de un XML) muestra además: el aviso «Este archivo quedó con error» con su motivo, si lo hubo; las alertas de la factura (capítulo 9); **«Datos de la factura»**, con todo lo leído y la fecha **«Conservar hasta»**; los **«Conceptos»**; **«Estado ante el SAT»**, con el botón **«Consultar de nuevo al SAT»** (administrador y contador); **«CFDI relacionados»**, **«Facturas que relacionan a esta»** y **«Documentos vinculados»**, cuando los hay; y el **«Historial»** del archivo. El botón de arriba, «Revisar la factura» o «Ver la revisión de la factura», lleva a su pantalla de revisión.

---

## 8. Revisar: aprobar, corregir o rechazar

Deciden el administrador y el contador. El auxiliar ve la bandeja y cada factura en «Solo consulta».

### 8.1 La bandeja de revisión

Menú **«Bandeja de revisión»**. El número junto al nombre son las facturas por revisar.

- **Cifras:** «Por revisar», «Con categoría por regla» y «Con sugerencia automática».
- **«Buscar por folio fiscal (UUID)»:** escribe el folio completo o una parte y pulsa «Buscar». Busca entre todas las facturas, en cualquier estado. «Limpiar» vuelve a la bandeja.
- **«Filtros»:** cliente, periodo, RFC o nombre del emisor, RFC del receptor, estado ante el SAT, monto y orden. Pulsa **«Aplicar filtros»**. Los botones redondos filtran por tipo: «Ingreso», «Egreso», «Traslado», «Pago», «Nómina».
- **«Empieza por esta»:** la primera de la lista. Con el orden por prioridad, es la más urgente.
- **Tabla:** con quién es la factura, si es «Recibida (gasto)» o «Emitida (ingreso)», fecha, total, estado ante el SAT, categoría propuesta y de dónde salió («Clave asignada a mano», «Regla por emisor», «Regla base (palabra clave)», «Sugerida por la clave del SAT»). Bajo el nombre aparecen sus alertas (capítulo 9). La lista va de 10 en 10.
- Una factura con **«Prioridad alta»** dice por qué (por ejemplo, es la primera de ese proveedor o tiene conceptos sin categoría).

> **Captura pendiente (C-19):** «Bandeja de revisión» con las cifras, el panel de filtros, «Empieza por esta» y la tabla con varias facturas.

**«Vista rápida»** abre la factura en un recuadro sin salir de la lista. **«Revisar»** abre su pantalla de revisión.

> **Captura pendiente (C-20):** el diálogo «Vista rápida de la factura» abierto sobre la bandeja.

### 8.2 Aprobar una factura

1. En la bandeja, pulsa **«Revisar»** (o **«Revisar esta factura»**).
2. A la izquierda, **«El documento»**: la pestaña «Factura leída» muestra los datos extraídos y «Archivo original» el archivo tal como llegó. Debajo, «Más datos de la factura».
3. Arriba están los avisos que piden atención (capítulo 9). Léelos.
4. A la derecha, **«1. Categoría de cada concepto»**: revisa que cada concepto esté en la categoría correcta.
5. Si es una factura recibida, en **«Deducibilidad»** elige «Según la categoría de cada concepto», «Deducible» o «No deducible». Se guarda al elegir y solo se puede cambiar antes de aprobar. Abajo ves el «Gasto deducible» y el «IVA acreditable» que resultan.
6. En **«Tu decisión»**, pulsa **«Aprobar la clasificación»**.
7. Confirma con **«Sí, aprobar la factura»**.

> **Captura pendiente (C-21):** revisión de una factura con las dos columnas: «El documento» a la izquierda y «Categoría de cada concepto», «Deducibilidad» y «Tu decisión» a la derecha.

Verás **«Clasificación aprobada»** y el botón **«Revisar la siguiente factura»**. La factura ya cuenta en el resumen de su mes.

> **Una factura aprobada ya no se puede corregir.** Revisa antes de confirmar.

El botón de aprobar está apagado si hay conceptos sin categoría («Hay conceptos sin categoría: usa «Corregir categorías» para poder aprobar.»).

### 8.3 Corregir la categoría y aprobar

1. En la revisión, pulsa **«Corregir categorías»**.
2. En la tabla de conceptos, elige la categoría correcta de cada uno. Bajo el selector verás «Antes: …».
3. Pulsa **«Guardar la corrección y aprobar»**.
4. El diálogo lista los cambios («concepto: «antes» → «después»»). Confirma con **«Sí, corregir y aprobar»**.

«Cancelar corrección» deja todo como estaba. Cada cambio queda en **«Historial de categorías»**, con quién y cuándo.

> **Captura pendiente (C-22):** revisión en modo de corrección, con el diálogo «¿Guardar la corrección y aprobar esta factura?» y la lista de categorías que cambian.

Si un proveedor siempre cae en la misma categoría, crea una regla para no corregirlo cada vez (capítulo 10.3).

### 8.4 Rechazar una factura

1. En la revisión, pulsa **«Rechazar la factura»**.
2. Escribe el **«Motivo del rechazo»** (hasta 200 caracteres). Por ejemplo: «no es un gasto del cliente».
3. Pulsa **«Rechazar la factura»** y confirma con **«Sí, rechazar la factura»**.

La factura queda **«Excluida del resumen»**: no entra al resumen, se conserva con su motivo y queda en la bitácora. «No rechazar» cancela.

> **Captura pendiente (C-23):** revisión con el campo «Motivo del rechazo» lleno y los botones «Rechazar la factura» y «No rechazar».

### 8.5 Aprobar varias a la vez

1. En la bandeja, marca las casillas de las facturas (la casilla del encabezado marca todas las de la página).
2. Pulsa **«Aprobar seleccionadas»**.
3. Confirma con **«Sí, aprobar las N facturas»**.

Cada una se aprueba **con la categoría que se ve en la tabla**. Hasta 100 a la vez. Al terminar dice cuántas se aprobaron y cuáles no, con su motivo y el enlace para abrirlas:

| No se aprobó porque | Qué hacer |
|---|---|
| «Tiene N conceptos sin categoría.» | Ábrela y usa «Corregir categorías» |
| «Su periodo está cerrado: apruébala desde su revisión, con el motivo del cambio.» | Capítulo 13.3 |
| «Ya no está por revisar.» | Alguien más ya la decidió |

> **Captura pendiente (C-24):** bandeja con varias casillas marcadas, la barra «N facturas seleccionadas» y el resultado («Se aprobaron N facturas.»).

En lote no se corrigen categorías, no se rechaza y no se cambia la deducibilidad: eso es una por una.

---

## 9. Alertas y qué significa cada una

Las alertas son **avisos para mirar con más cuidado**. No bloquean, no aprueban y no excluyen nada: la decisión sigue siendo tuya. Aparecen en la fila de la bandeja y arriba en la revisión de la factura.

> **Captura pendiente (C-25):** una fila de la bandeja con dos alertas, por ejemplo «PPD sin complemento de pago» y «Falta el tipo de cambio».

### 9.1 PPD sin complemento de pago

**Qué es:** la factura es PPD (se paga después o en parcialidades) y en el repositorio del cliente no hay ningún complemento de pago que la relacione.

**Qué hacer:** pídele al cliente el complemento de pago (es otro XML) y súbelo; el aviso se quita solo. **No impide aprobar** ni cambia las cifras. También aparece en el resumen del periodo y en los faltantes del cliente.

Cuando ya llegó, el aviso cambia a «PPD con N complementos de pago», con lo pagado, el saldo por pagar y el botón «Ver complemento».

### 9.2 Falta el tipo de cambio

**Qué es:** la factura está en otra moneda (por ejemplo, dólares) y no trae tipo de cambio. **Mientras no lo tenga, queda excluida del resumen.**

**Qué hacer (administrador o contador):**

1. En la revisión, ve a la tarjeta **«Moneda y tipo de cambio»** (el aviso trae el botón «Ir al tipo de cambio»).
2. Pulsa **«Capturar el tipo de cambio»**.
3. En «Pesos por 1 USD» escribe el de la fecha de la factura, con punto decimal (por ejemplo, 18.5032).
4. Pulsa **«Guardar el tipo de cambio»**.

La tarjeta mostrará el total en la moneda original y «Equivale en pesos a». Si el dato vino en la factura dice «Del CFDI, a la fecha de la factura»; si lo escribiste tú, «Capturado a mano». Con «Cambiar el tipo de cambio» se corrige. El cambio queda en la bitácora.

> **Captura pendiente (C-27):** revisión de una factura en dólares, tarjeta «Moneda y tipo de cambio» con el formulario abierto.

### 9.3 Emisor en la lista 69-B

**Qué es:** el RFC de quien emitió la factura aparece en la lista que publica el SAT de contribuyentes que presume que facturan operaciones que no existieron. El aviso dice su situación y la fecha de la lista.

**Qué hacer:** revisa con el cliente el soporte de la operación (contrato, entrega y pago) antes de aprobar. **No es una conclusión sobre esa factura.** Si dice «(situación aclarada)» o «(aclarado)», el emisor ya aclaró su situación ante el SAT y se muestra solo como referencia.

El aviso solo aparece si el administrador importó la lista (capítulo 16.2), y vale a la fecha de esa lista.

> **Captura pendiente (C-26):** revisión de una factura con el aviso «Para revisar: emisor en la lista 69-B».

### 9.4 Anomalías

| Alerta | Cuándo aparece | Qué revisar |
|---|---|---|
| **«Monto atípico»** | El total es muy distinto de lo habitual con ese proveedor (se compara con sus otras facturas; hace falta un historial de al menos 5) | Que el importe sea correcto. El aviso dice lo habitual y el rango |
| **«Posible factura repetida»** | Hay otra factura del mismo emisor al mismo receptor, por el mismo total, con otro folio fiscal y con 3 días o menos de diferencia | Si es la misma operación facturada dos veces. «Ver la otra factura» la abre |
| **«Pago en efectivo sobre el límite»** | Factura recibida, en pesos, pagada en efectivo, por más del límite del despacho (por defecto $2,000.00) | Si el gasto es deducible |

### 9.5 Otros avisos de la revisión

- **«Los datos se leyeron de un PDF»:** compáralos con el archivo original antes de aprobar.
- **«Emisor nuevo»:** es la primera factura de ese proveedor para el cliente.
- **«Periodo cerrado: …»:** la factura es de un mes ya cerrado (capítulo 13.3).

---

## 10. Categorías, claves del SAT y reglas

La categoría de cada concepto se propone en este orden: **clave asignada a mano**, luego **regla por emisor**, luego **regla base** y, por último, **sugerencia por la clave del SAT**. En facturas emitidas solo se proponen categorías de ingreso; en recibidas, de gasto.

Editan el administrador y el contador; el auxiliar consulta.

### 10.1 Categorías

Menú **«Categorías»**: los grupos contables con los que se arma el resumen.

- **Agregar:** en «Agregar categoría» escribe el «Nombre», deja o quita **«Deducible por defecto»** y pulsa **«Agregar categoría»**.
- **Editar:** en la tabla, pulsa **«Editar»** junto a la categoría, cambia el nombre o la casilla y pulsa **«Guardar cambios»**.

No se pueden repetir nombres («Ya existe una categoría con ese nombre.»). La pantalla no tiene botón para borrar una categoría.

> **Captura pendiente (C-28):** «Categorías» con el formulario «Agregar categoría» y una categoría abierta con «Editar».

**Categorías propias de un cliente:** si un cliente necesita un grupo que los demás no usan, agrégalo en su ficha, pestaña **«Ajustes y datos»**, tarjeta **«Categorías propias»**: «Nueva categoría», casilla «Deducible», **«Agregar categoría»**.

### 10.2 Claves del SAT

Menú **«Claves del SAT»**: todas las claves de producto o servicio que han aparecido en las facturas del despacho. Si le dices a qué categoría pertenece una clave, las facturas con esa clave se clasifican solas.

- **Una clave:** elige su categoría en el selector de la columna «Categoría».
- **Varias:** marca sus casillas, elige la categoría en la barra de arriba y pulsa **«Asignar a las seleccionadas»**.

Las cifras de arriba dicen cuántas están «Sin categoría» y cuántas son «Sugeridas sin confirmar».

Qué pasa al cambiar una categoría: las facturas **nuevas** con esa clave se clasifican solas; las **pendientes de aprobar** se actualizan al momento; las **aprobadas** conservan la categoría con la que se aprobaron.

> **Captura pendiente (C-29):** «Claves del SAT» con varias claves marcadas y la barra «Asignar a las seleccionadas».

### 10.3 Reglas por emisor

Menú **«Reglas por emisor»**: para el proveedor (o cliente) cuyas facturas siempre van a la misma categoría, como la luz o el teléfono.

1. En «Nueva regla», escribe el **«RFC del emisor»** y elige la **«Categoría»**.
2. Pulsa **«Agregar regla»**.

Para quitarla: **«Borrar»** y confirma con **«Sí, borrar la regla»**; sus facturas vuelven a clasificarse por la clave de cada concepto. Si una clave tiene categoría asignada a mano en «Claves del SAT», esa gana sobre la regla. En facturas recibidas el RFC es el del proveedor; en emitidas, el de quien recibe la factura.

> **Captura pendiente (C-30):** «Reglas por emisor» con el formulario «Nueva regla» y la tabla con al menos una regla.

---

## 11. Faltantes y aviso al cliente

### 11.1 Qué es un faltante

Un documento que debería estar en el repositorio del cliente y aún no llega:

| En la lista dice | Qué falta | Cuándo desaparece |
|---|---|---|
| PDF sin XML | El XML de una factura que solo se recibió en PDF | Al subir el XML |
| «Original no recibido» | El comprobante original al que se refiere una nota de crédito u otro CFDI relacionado | Al subir el original |
| «PPD sin complemento de pago» | El complemento de pago de una factura PPD | Al subir el complemento |

Las facturas excluidas no generan faltantes. Un PDF o una foto que no se pudo leer no es un faltante (no se sabe qué factura es): va aparte, como archivo ilegible.

### 11.2 Ver los faltantes de un cliente

- Desde el **«Tablero»**: la cifra «Faltantes» o el número de la columna «Faltantes» del cliente.
- Desde la ficha del cliente: pestaña **«Faltantes»**.

La tabla **«Documentos que faltan»** dice qué falta, el motivo, el folio fiscal y la fecha; **«Ver factura»** abre la factura relacionada. Si hay archivos del cliente que no se pudieron leer, aparecen en **«Archivos que no se pudieron leer»**.

> **Captura pendiente (C-31):** «Faltantes de …» con la tabla «Documentos que faltan» y los tres tipos de faltante.

### 11.3 Avisar al cliente

Lo hacen el administrador y el contador. **La aplicación no envía el mensaje: lo redacta y tú lo mandas** desde tu correo o tu WhatsApp. No guarda el correo ni el teléfono del cliente: el destinatario lo pones tú.

1. En la pantalla de faltantes, baja a **«Avisar al cliente»**.
2. **Qué se le pide:** revisa cuántos documentos incluye. Si algo de la lista ya llegó, súbelo antes de avisar. «Siguiente».
3. **El mensaje:** lee el «Asunto» y el «Mensaje». No se puede editar ahí; si quieres cambiar algo, cópialo y ajústalo en tu correo. «Siguiente».
4. **Mandarlo:** elige **«Copiar el texto»**, **«Abrir en el correo»** o **«Abrir en WhatsApp»**.
5. Cuando lo hayas mandado, pulsa **«Ya lo mandé»**.

> **Captura pendiente (C-32):** «Avisar al cliente», paso «Mandarlo», con los botones «Copiar el texto», «Abrir en el correo» y «Abrir en WhatsApp».

A tener en cuenta:

- El mensaje no lleva notas internas, categorías ni motivos técnicos.
- Si el aviso es largo, en el correo y en WhatsApp se abre recortado: para mandarlo completo usa «Copiar el texto».
- Cada vez que copias o abres queda en la bitácora como «Generó un aviso al cliente». Dice «generó», no «envió»: la aplicación no sabe si lo mandaste.
- Cuando el cliente mande los documentos y los subas, los faltantes se quitan solos.

---

## 12. Resumen del periodo y exportaciones

Un **periodo** es un mes de calendario de un cliente. Se crea solo al llegar la primera factura de ese mes; cada factura pertenece al mes de su fecha de emisión.

### 12.1 Ver el resumen

1. Menú **«Resumen del periodo»**.
2. Elige el **«Cliente»** (se abre su periodo más reciente) y, si quieres otro mes, el **«Periodo»**. También puedes pulsar la tarjeta del cliente en la lista.

En el resumen **solo cuentan las facturas aprobadas que no están canceladas**. Verás:

- **Avisos**, si los hay: «Quedan N facturas por revisar en …» (todavía no cuentan), «N facturas PPD sin complemento de pago», «N facturas en otra moneda, convertidas a pesos», o que en alguna factura el total no coincide con sus conceptos e impuestos.
- **Siete cifras:** «Ingresos», «Gastos», «Gastos deducibles», «IVA trasladado», «IVA acreditable», «Retenciones a favor» y «Retenciones por enterar». Todo en pesos.
- **«Por categoría»:** una fila por categoría con facturas, importe, deducible, IVA y retenciones. **Pulsa el nombre de una categoría** para ver abajo las facturas que la componen; «Ver factura» abre cada una y «Cerrar el detalle» lo oculta.
- **«Excluidas del resumen (N de M)»:** las facturas del mes que no cuentan, agrupadas por motivo (canceladas, rechazadas, sin tipo de cambio, por confirmar…). Cada una se puede abrir.

> **Captura pendiente (C-33):** «Resumen de …» con las siete cifras y la tabla «Por categoría».

### 12.2 Exportar el resumen

En la tarjeta **«Exportar el resumen»** (puede hacerlo cualquier persona del despacho que vea al cliente):

| Botón | Qué descargas |
|---|---|
| **«Exportar a Excel»** | Libro con el resumen y el detalle de cada factura, con formato |
| **«Exportar a PDF»** | El resumen listo para imprimir o enviar al cliente |
| **«Exportar a CSV»** | Una fila por factura, para importar a otro programa |

Cada exportación queda en la bitácora. Un periodo cerrado se puede seguir exportando.

> **Captura pendiente (C-34):** tarjeta «Exportar el resumen» con los tres botones.

### 12.3 Los periodos de un cliente

En la ficha del cliente, pestaña **«Periodos»**: una tabla con cada mes, su estado («Abierto» o «Cerrado»), y cuántas facturas tiene en total, por revisar, aprobadas y excluidas. **«Ver periodo»** abre el mes, con sus cifras, la lista de sus facturas, el botón **«Ver resumen del periodo»** y, para administrador y contador, la **«Consulta al SAT»** del mes.

> **Captura pendiente (C-37):** «Periodos de …» con la tabla «Periodos mensuales», con un mes abierto y uno cerrado.

---

## 13. Cerrar un periodo y cambiar algo después

Cierran el administrador y el contador.

### 13.1 Antes de cerrar

Un periodo solo se puede cerrar cuando **todas** sus facturas están aprobadas o rechazadas, y ninguna está «Por confirmar». **Un periodo cerrado no se puede reabrir.**

### 13.2 Cerrar

1. Abre el resumen del cliente y del mes (capítulo 12.1).
2. Pulsa **«Cerrar el periodo»** (arriba) o baja al asistente **«Cerrar el periodo de …»**. Tiene cuatro pasos; se avanza con «Siguiente».
3. **Consultar al SAT.** Pulsa **«Consultar al SAT las facturas de …»**. Sirve para detectar facturas que se cancelaron después de subirlas: las canceladas salen del resumen y pasan a «Excluidas del resumen». Con muchas facturas puede tardar unos minutos; no cierres la página. Si ya las consultaste hace poco, marca «Continuar sin consultar ahora».
4. **Resolver pendientes.** Si falta algo dice «Pendiente» y trae el botón: «Ver en la bandeja» (facturas por revisar) o «Ver los archivos del cliente» (facturas por confirmar). No se puede avanzar hasta que todo diga «Listo».
5. **Exportar.** Descarga una copia del resumen. Es opcional: también se puede después.
6. **Cerrar.** Revisa lo que va a quedar fijo (cliente, periodo, facturas en el resumen, cifras) y pulsa **«Cerrar el periodo»**. Confirma con **«Sí, cerrar el periodo»**.

Verás **«… quedó cerrado»**. El cierre queda en la bitácora con tu nombre.

> **Captura pendiente (C-35):** asistente «Cerrar el periodo de …», paso «Cerrar», con el resumen de lo que queda fijo y la lista de comprobación.

### 13.3 Cambiar algo en un periodo cerrado

El resumen de un periodo cerrado queda fijo, pero si hace falta se puede aprobar, corregir o rechazar una de sus facturas **escribiendo el motivo**:

1. Abre la factura (desde la bandeja, desde el periodo o buscándola por folio fiscal).
2. Verás el aviso **«Periodo cerrado: …»**. Escribe el **«Motivo del cambio»** (al menos 5 letras). Por ejemplo: «la factura del proveedor llegó después del cierre».
3. Aprueba, corrige o rechaza como siempre.

El motivo queda en la bitácora con tu nombre y la factura. Lo mismo aplica al cambiar el tipo de cambio o corregir la lectura de una factura ya decidida de un periodo cerrado.

> **Captura pendiente (C-36):** revisión de una factura de un periodo cerrado, con el aviso «Periodo cerrado: …» y el campo «Motivo del cambio».

Las facturas de un periodo cerrado no se aprueban en lote, y un periodo cerrado ya no se consulta al SAT.

---

## 14. El tablero

Es la primera pantalla del personal del despacho: cuánto trabajo hay pendiente y por dónde empezar.

- **Cinco cifras:** «Archivos sin leer», «Por revisar», «Con error», «Sin cliente» y «Faltantes». Pulsar una te lleva a donde se resuelve.
- **«Qué hacer hoy»:** la lista de pendientes en el orden en que conviene atenderlos, cada uno con su botón.
- **«Pendientes por cliente»:** una fila por cliente con sus conteos y su situación («Al día» o «N pendientes»). **«Buscar cliente»** filtra por nombre o RFC. **«Abrir»** lleva a su ficha; el número de «Con error» lleva a sus archivos con error y el de «Faltantes» a su lista de faltantes.

> **Captura pendiente (C-04):** «Tablero» con las cinco cifras, «Qué hacer hoy» y «Pendientes por cliente» con al menos tres clientes.

### La ficha del cliente

Desde «Clientes y archivos» o desde el tablero. Tiene pestañas:

| Pestaña | Qué hay |
|---|---|
| **«Archivos»** | Tres cifras del cliente, la lista de sus archivos (con búsqueda por folio fiscal, «Filtros», «Vista previa», «Abrir» y «Reintentar») y la tabla «Por categoría» de sus facturas aprobadas |
| **«Recibir facturas»** | «Subir facturas», «Enlace de envío» y «Correo para facturas» (capítulo 5) |
| **«Periodos»** | Sus meses (capítulo 12.3) |
| **«Faltantes»** | Lo que falta por llegar (capítulo 11) |
| **«Ajustes y datos»** | Solo administrador y contador: «Datos del cliente», «Categorías propias», «Consulta al SAT», completar datos de facturas antiguas y «Exportar o eliminar sus datos» |

> **Captura pendiente (C-08):** ficha de un cliente, pestaña «Archivos», con las pestañas, las tres cifras y la lista con archivos en distintos estados.

En la lista de archivos, **«Vista previa»** muestra el archivo original en un recuadro (con «Abrir en otra pestaña» y «Descargar»), y **«Abrir»** lleva al detalle del archivo con los datos leídos (en XML y PDF).

---

## 15. Usuarios y asignación de clientes (administrador)

Menú **«Usuarios»**.

### 15.1 Agregar un usuario

1. En **«Agregar un usuario»**, escribe el **«Nombre»** y el **«Correo»** (con él iniciará sesión).
2. Elige el **«Rol»**. Al elegirlo, debajo dice qué puede hacer:
   - **Contador:** clasifica, aprueba facturas y cierra periodos de los clientes que le asignes.
   - **Auxiliar:** sube archivos y consulta los clientes que le asignes. No aprueba facturas, no cierra periodos ni ve la bitácora.
   - **Administrador:** ve a todos los clientes y además crea usuarios, asigna clientes, cambia la configuración y ve la bitácora.
   - **Cliente (portal):** entra solo al portal del cliente. Elige además el **«Cliente al que pertenece»**.
3. Escribe una **«Contraseña temporal»** (mínimo 8 caracteres) y **anótala: no se vuelve a mostrar**.
4. Deja o quita **«Exigir verificación en dos pasos»** (viene marcada para administradores y contadores).
5. Pulsa **«Crear usuario»**.
6. Entrégale a la persona su correo y su contraseña temporal.

> **Captura pendiente (C-38):** «Usuarios del despacho» con el formulario «Agregar un usuario» y la tabla «Personas con acceso».

La pantalla no tiene una opción para cambiar la contraseña de un usuario ni su rol.

### 15.2 Asignar clientes a un contador o auxiliar

Sin clientes asignados, la persona entra pero no ve ninguna factura. La pantalla avisa: «… todavía no tiene clientes asignados».

1. En la tabla «Personas con acceso», columna «Clientes», pulsa **«Asignar clientes»** (o **«Cambiar»**).
2. Marca los clientes que atiende. «Buscar cliente» filtra; «Marcar todos» y «Quitar todos» ayudan con listas largas.
3. Pulsa **«Guardar asignación»**. Abajo dice «Hay cambios sin guardar.» mientras no lo hagas.

> **Captura pendiente (C-39):** «Clientes de …» con la lista de casillas, el buscador y la barra «Guardar asignación».

La persona solo verá esos clientes con sus facturas, archivos, periodos y resúmenes. Lo que es de todo el despacho (categorías, claves, reglas y la tarjeta «Sin cliente» de la bandeja de entrada) lo sigue viendo. Al administrador no se le asignan clientes: ve a todos.

### 15.3 Dos pasos, restablecer y desactivar

En la tabla «Personas con acceso»:

- **Columna «Dos pasos»:** la casilla **«Exigida» / «No exigida»** obliga (o no) a esa persona a usar la verificación en dos pasos.
- **«Restablecer»:** quita la app de códigos de esa persona, para cuando perdió o cambió su teléfono. Al entrar dará de alta una nueva. Su contraseña no cambia.
- **«Desactivar»:** la persona ya no puede iniciar sesión; lo que hizo se conserva. **«Reactivar»** le devuelve el acceso. No puedes desactivar tu propia cuenta.

---

## 16. Configuración (administrador)

Menú **«Configuración»**. Ajusta las alertas que ve el contador. Cada cambio queda en la bitácora.

> **Captura pendiente (C-40):** «Configuración del despacho» con las tarjetas «Alerta de pagos en efectivo» y «Lista 69-B del SAT».

### 16.1 Alerta de pagos en efectivo

Muestra el **«Límite actual»**. Para cambiarlo: escribe el **«Nuevo límite, en pesos»** (por ejemplo 2000.00) y pulsa **«Guardar límite»**. Las facturas recibidas pagadas en efectivo por más de esa cantidad llevarán la alerta (capítulo 9.4).

### 16.2 Lista 69-B del SAT

La tarjeta dice si hay una lista cargada, con qué fecha de corte y cuántos contribuyentes. Mientras no haya ninguna, las facturas no muestran ese aviso.

- **Opción 1: traerla del SAT.** Pulsa **«Descargar del SAT e importar»**. Puede tardar hasta un minuto.
- **Opción 2: subir el archivo.** Si el SAT no responde, descarga a mano el archivo «Listado_Completo_69-B.csv» del portal del SAT, elígelo en «Archivo CSV de la lista» y pulsa **«Importar archivo»**. Llena «Fecha de la lista» solo si la aplicación te lo pide.

Al importar, la lista anterior se reemplaza. **No se actualiza sola:** conviene importarla de nuevo cada mes.

---

## 17. Bitácora (administrador)

Menú **«Bitácora»**: quién hizo cada acción y cuándo, lo más reciente primero, de 10 en 10. **Los registros no se pueden modificar ni borrar.**

Columnas: «Cuándo», «Quién», «Acción», «Factura» y «Detalle». Acciones que verás: «Subió un archivo», «Aprobó la clasificación», «Corrigió la clasificación», «Rechazó una factura», «Corrigió una lectura», «Confirmó una lectura», «Cambió la deducibilidad», «Exportó», «Cerró un periodo», «Generó un aviso al cliente», «Cambió la configuración» y «Eliminó los datos de un cliente». Lo que sube un cliente por su enlace o por correo aparece sin nombre en «Quién» (no tiene cuenta).

**«Exportar a CSV»** descarga toda la bitácora.

> **Captura pendiente (C-41):** «Bitácora» con registros de varios tipos (subió, aprobó, exportó, cerró) y el botón «Exportar a CSV».

La bitácora no tiene buscador ni filtros: para encontrar algo de hace tiempo, expórtala y búscalo en la hoja de cálculo.

---

## 18. Exportar y eliminar los datos de un cliente

Se entra desde la ficha del cliente: pestaña **«Ajustes y datos»**, tarjeta «Exportar o eliminar sus datos», botón **«Ir a los datos del cliente»**.

> **Captura pendiente (C-42):** «Datos de …» con las tarjetas «Aviso de privacidad», «Retención de cinco años» y «Exportar todos los datos».

### 18.1 Qué muestra

- **«Aviso de privacidad»:** qué versión aceptó el cliente, cuándo y quién lo registró. Si dice «Aceptó una versión anterior» o «Sin aceptación registrada», hay que pedirle la aceptación de nuevo.
- **«Retención de cinco años»:** por año de emisión, cuántas facturas hay y hasta cuándo hay que conservarlas. Cada factura se conserva cinco años contados desde el 30 de abril del año siguiente al de su emisión (una factura de 2026 se conserva hasta el 30 de abril de 2032).

### 18.2 Exportar todo (administrador y contador)

Pulsa **«Descargar exportación completa (ZIP)»**. El ZIP trae las facturas y sus conceptos (CSV y Excel), el resumen de cada periodo, los archivos originales y un archivo LEEME.txt; si exporta el administrador, también la bitácora del cliente. Puede tardar varios minutos. Queda en la bitácora.

Sirve también para atender una solicitud de acceso a datos (capítulo 19).

### 18.3 Eliminar los datos (solo administrador)

**No se puede deshacer.** Se borra el cliente con sus archivos, facturas, periodos (también los cerrados), categorías propias y reglas. Solo se hace cuando el cliente lo pide al terminar la relación con el despacho.

1. **Qué se borra.** Lee la lista y pulsa **«Entiendo, continuar»**.
2. **Exportar antes.** Pulsa **«Descargar exportación completa (ZIP)»**, espera a que termine la descarga y pulsa **«Ya la descargué: comprobar de nuevo»**. Hace falta una exportación completa de los últimos 7 días, sin archivos ni cambios posteriores.
3. **Confirmar.** Escribe el **RFC del cliente**. Si tiene facturas en retención de cinco años, es obligatorio marcar **«Declaro que el cliente pidió el borrado de sus datos al terminar la relación con el despacho.»** y escribir el **«Motivo»** (mínimo 10 caracteres).
4. Pulsa **«Eliminar los datos del cliente»** y confirma con **«Sí, eliminar los datos»**.

> **Captura pendiente (C-43):** «Eliminar los datos del cliente», paso «Confirmar», con el RFC, la casilla y el motivo (usa un cliente de prueba).

Al terminar llegas a **«Clientes eliminados»**. En la bitácora queda quién lo hizo, cuándo, el motivo y cuánto se borró. Las cuentas del portal de ese cliente pierden el acceso.

La aplicación no borra nada sola cuando vence la retención: el borrado siempre lo inicia el administrador.

### 18.4 Clientes eliminados (administrador)

Menú **«Clientes eliminados»**: el registro de cada eliminación, con el cliente, cuándo y quién, el motivo, qué se borró y el estado de sus archivos originales («Borrados» o «Faltan N por borrar»). Si una eliminación quedó a medias, pulsa **«Borrar los archivos pendientes»** en su fila.

> **Captura pendiente (C-44):** «Clientes eliminados» con la tabla «Registro de eliminaciones».

---

## 19. Solicitudes ARCO (administrador)

Toda persona puede pedir **A**cceso a sus datos personales, su **R**ectificación, su **C**ancelación (que se borren) u **O**ponerse a que se usen. El despacho tiene **20 días hábiles** para responder. El procedimiento completo está en [40-procedimiento-arco.md](40-procedimiento-arco.md).

> **Borrador.** El aviso de privacidad y este procedimiento están pendientes de revisión legal por el despacho; mientras tanto la página del aviso lo dice: «Borrador pendiente de revisión legal».

### 19.1 Registrar una solicitud

1. Menú **«Solicitudes ARCO»**, tarjeta **«Registrar una solicitud»**. Anótala el mismo día en que llega.
2. Llena: **«Titular»**, **«Medio para responderle»**, **«Derecho que ejerce»**, **«Recibida el»**, **«Cliente relacionado»** (si aplica) y **«Qué pide»**.
3. Pulsa **«Registrar solicitud»**.

La fecha límite se calcula sola. Los documentos de identidad **no** se suben a la aplicación: van en el expediente del despacho. La fecha de recepción, la fecha límite y el derecho no se pueden cambiar después.

> **Captura pendiente (C-45):** «Solicitudes ARCO» con las cifras, «Registrar una solicitud» y una solicitud en «Solicitudes por responder».

### 19.2 Dar seguimiento y responder

Cada solicitud abierta aparece en **«Solicitudes por responder»** con su estado y su plazo («Faltan N día(s) hábil(es)», «Vence hoy», «Vencida hace …»). La pantalla avisa cuando faltan 5 días hábiles o menos.

1. En «Avance y respuesta», mientras la atiendes pon el **«Estado»** en «En proceso», anota lo que vas a responder en «Notas de la respuesta» y pulsa **«Guardar avance»**.
2. Cuando ya le respondiste al titular (por el medio que indicó, fuera de la aplicación): elige **«Resuelta: procedente»** o **«Resuelta: improcedente»**, pon la fecha en **«Respondida el»** y escribe **«Qué se respondió al titular»**.
3. Pulsa **«Resolver la solicitud»** y confirma con **«Sí, resolver la solicitud»**.

**Una solicitud resuelta ya no se puede cambiar ni borrar:** queda como constancia en «Solicitudes resueltas».

Cómo se atiende cada derecho con la aplicación:

| Derecho | Qué hacer |
|---|---|
| Acceso | Entregar la exportación completa del cliente (capítulo 18.2) |
| Rectificación | Corregir la razón social en la ficha («Ajustes y datos»). Los datos de una factura no se alteran: son los del comprobante fiscal |
| Cancelación | Eliminar los datos (capítulo 18.3), respetando la retención de cinco años |
| Oposición | Lo decide el despacho; se anota en la resolución |

### 19.3 Aviso de privacidad

**«Aviso de privacidad»**, abajo del menú y en las páginas públicas, abre el aviso con los datos del despacho y su versión. No pide cuenta: también lo ve el cliente desde su enlace de envío.

> **Captura pendiente (C-46):** página «Aviso de privacidad», el inicio, con el nombre del despacho y la versión.

---

## 20. Glosario

| Término | Qué es |
|---|---|
| **CFDI** | Comprobante Fiscal Digital por Internet: la factura electrónica. Su original es un archivo XML; el PDF es solo su representación impresa |
| **Folio fiscal (UUID)** | Número único de 36 caracteres que el SAT asigna a cada factura. Sirve para buscarla y para saber si está repetida |
| **RFC** | La clave que identifica a quien emite o recibe la factura: 12 caracteres para empresas y 13 para personas |
| **Estado ante el SAT** | Lo que responde el SAT sobre la factura: vigente (vale), cancelada (ya no vale y no entra a ningún resumen), no encontrada (el SAT no la tiene registrada) o sin consultar |
| **PUE** | Pago en una sola exhibición: se paga completa de una vez |
| **PPD** | Pago en parcialidades o diferido: se paga después o en varios pagos. Cada pago debe traer su complemento de pago |
| **Complemento de pago** | Comprobante que se emite cada vez que se recibe un pago de una factura PPD |
| **IVA trasladado** | El IVA que el cliente cobra en las facturas que emite |
| **IVA acreditable** | El IVA que el cliente pagó en sus gastos deducibles y puede restar del que cobró |
| **Retención** | Parte del impuesto que quien paga la factura no entrega al proveedor: la retiene y la paga al SAT |
| **Deducible** | Un gasto que se puede restar de los ingresos para calcular el impuesto |
| **Clave del SAT** | Código de 8 dígitos que dice qué se vendió en cada concepto de la factura |
| **Uso del CFDI** | Para qué dijo el receptor que usará la factura (por ejemplo, G03 Gastos en general) |
| **Nota de crédito (Egreso)** | CFDI que descuenta o devuelve parte de una factura anterior. Resta del ingreso o del gasto |
| **Categoría** | El grupo en el que se suma cada concepto en el resumen (por ejemplo, Papelería o Renta). Las define el despacho |
| **Periodo** | Un mes de calendario de un cliente |
| **Periodo cerrado** | Un mes cuyo resumen ya quedó fijo. Cambiar una de sus facturas pide escribir el motivo. No se puede reabrir |
| **Por confirmar** | Factura leída de un PDF o de una foto cuyos datos hay que revisar contra el documento. No entra a los resúmenes hasta que una persona la confirma |
| **Por revisar** | Factura ya leída que espera que alguien la apruebe, corrija o rechace |
| **Aprobada** | Factura cuya clasificación ya se aprobó; cuenta en el resumen |
| **Excluida del resumen** | Factura que no entra al resumen: está cancelada, repetida o fue rechazada. Se conserva con su motivo |
| **Tipo de cambio** | Cuántos pesos vale una unidad de la moneda de la factura, a la fecha en que se emitió |
| **Lista 69-B** | Listado del SAT de contribuyentes que presume que emiten facturas de operaciones que no existieron. Aparecer ahí es un aviso para revisar, no una conclusión |
| **Faltante** | Un documento que debería estar en el repositorio del cliente y aún no llega |
| **Repositorio** | El lugar donde se guardan los archivos de un cliente, separado del de los demás |
| **Bitácora** | El registro, que no se puede modificar, de quién hizo cada acción y cuándo |
| **Verificación en dos pasos** | Entrar con la contraseña y, además, con un código de una app del teléfono |
| **ARCO** | Derechos de Acceso, Rectificación, Cancelación y Oposición sobre los datos personales |

---

## 21. Preguntas frecuentes: «¿qué hago si…?»

**No puedo entrar.** Revisa correo y contraseña. Si sigue igual, pide al administrador que revise que tu cuenta esté activa o te dé una contraseña nueva.

**Perdí el teléfono con la app de códigos.** Pide al administrador que pulse «Restablecer» en tu fila de «Usuarios». Al entrar configurarás la app de nuevo.

**Entro, pero no veo clientes ni facturas.** Eres contador o auxiliar y no tienes clientes asignados. Pídeselo al administrador (capítulo 15.2).

**No veo un menú que mi compañero sí ve.** El menú depende del rol. El grupo «Administración» es solo del administrador.

**Subí un XML y dice que la factura ya está en el repositorio.** Ya se había recibido: un folio fiscal solo existe una vez por cliente. No hay que hacer nada.

**Subí una factura y no llegó a ningún cliente.** Está en la tarjeta «Sin cliente» de la bandeja de entrada, con su motivo. Lo más común: el cliente no está dado de alta, o su RFC se escribió mal al darlo de alta. Como el RFC no se puede cambiar, en el segundo caso hay que dar de alta al cliente con el RFC correcto.

**Un archivo lleva mucho tiempo en «Leyendo».** Si pasaron más de 5 minutos, pulsa «Reintentar» en su fila (solo XML).

**Subí un PDF y la factura no aparece en la bandeja de revisión.** Probablemente quedó «Por confirmar»: abre el archivo, revisa los campos y confirma la lectura (capítulo 7). O quedó «Guardado para revisión» porque no se pudo leer como factura: pide el XML.

**Llegó el XML de una factura que ya había subido en PDF.** Súbelo. El XML reemplaza a la lectura del PDF; el PDF queda como documento vinculado.

**Aprobé una factura con la categoría equivocada.** Una factura aprobada ya no se puede corregir desde la pantalla. Avisa al administrador; por eso el diálogo de confirmación lo advierte antes.

**No me deja aprobar.** El botón está apagado si hay conceptos sin categoría (usa «Corregir categorías») o si la factura es de un periodo cerrado y falta el «Motivo del cambio».

**La factura está en dólares y no aparece en el resumen.** Le falta el tipo de cambio: captúralo en su revisión (capítulo 9.2).

**El SAT dice «No encontrada».** El SAT no tiene registrada esa factura. Puede ser muy reciente (vuelve a consultar más tarde con «Consultar de nuevo al SAT», en el detalle del archivo) o no ser auténtica: revísala con el cliente. Con datos de prueba inventados siempre saldrá así.

**El SAT no respondió.** La factura queda «Sin consultar» y no bloquea el trabajo. Vuelve a consultar más tarde.

**No puedo cerrar el periodo.** Faltan facturas por revisar o por confirmar. El paso «Resolver pendientes» dice cuáles y trae el botón para ir.

**Cerré un periodo por error.** No se puede reabrir. Sí se puede cambiar una factura de ese mes escribiendo el motivo (capítulo 13.3).

**El cliente perdió la contraseña del enlace.** No se puede recuperar. Genera un enlace nuevo y mándale el enlace y la contraseña nuevos.

**El cliente dice que el enlace no acepta su PDF.** Por el enlace solo entran XML. Para PDF o fotos, dale la dirección de correo o una cuenta del portal.

**El cliente no sabe cuál es el XML.** Es el archivo cuyo nombre termina en «.xml»; quien le factura se lo manda junto con el PDF, casi siempre por correo. La página del enlace lo explica en «¿Cuál es el XML?».

**Mandé el aviso de faltantes y el cliente dice que no le llegó.** La aplicación no envía el mensaje: solo lo redacta. Revisa en tu correo o tu WhatsApp si de verdad salió.

**Aparece «Solo consulta».** Tu rol no puede hacer esa acción. El aviso dice quién sí.

**Aparece un mensaje que menciona un «script» o un archivo «.sql».** Falta un paso de la instalación. Avisa a quien administra la aplicación y pásale el mensaje tal cual.

**Vi un error que no está en este manual.** Anota qué estabas haciendo, el mensaje exacto y la hora, y avisa al administrador: con la hora puede buscarlo en la bitácora.

---

## Qué revisar al tomar las capturas

Este manual se escribió leyendo el código, sin abrir la aplicación. Al recorrerla para las capturas, compara sobre todo:

1. **Detalle del archivo y corrección de lectura (capítulo 7).** Fue la última pantalla en rediseñarse y todavía recibía cambios al cerrar este manual: sus títulos y botones son los que más pueden haber cambiado.
2. **Tablero, lista de clientes, ficha del cliente, periodos, faltantes y datos del cliente (capítulos 4, 5.2 a 5.4, 11, 12.3, 14 y 18).** Se rediseñaron mientras se escribía el manual.
3. **Recepción por correo (capítulo 5.4).** Depende de que la instalación tenga el servicio de correo configurado.
4. **Cómo llegar a la lectura de una foto (capítulo 7)** y **qué pasa con un archivo «Sin cliente» (capítulo 5.1):** hoy no tienen un camino directo en pantalla.
5. Los nombres de botones y mensajes de cada capítulo: si alguno no coincide, se corrige el manual.
