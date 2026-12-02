# Recibir facturas por correo (J2)

Cada cliente tiene una dirección de correo propia. Lo que llegue adjunto a esa dirección (XML, PDF, imágenes o ZIP) entra a su repositorio por el mismo camino que una subida normal.

El sistema no recibe correo por sí mismo: un **servicio de correo entrante** recibe el mensaje, lo analiza y lo entrega por HTTPS a un webhook de la aplicación. El webhook es genérico: sirve con Postmark, SendGrid, Mailgun o cualquier servicio (o programa propio) que mande el formato de la sección 5.

**Para activarlo solo falta:** contratar el servicio de correo entrante, tener un dominio (o subdominio) para las direcciones, y poner tres variables de entorno.

## 1. Cómo funciona

1. El administrador o el contador abre la ficha del cliente, sección **Correo para facturas**, y genera la dirección: `facturas+<alias>@<dominio>`. El alias son 16 caracteres al azar; no se puede adivinar. El auxiliar no ve la dirección.
2. El cliente (o sus proveedores) envían las facturas adjuntas a esa dirección.
3. El servicio de correo entrega el mensaje a `POST /api/correo/entrante` con el secreto compartido.
4. La aplicación busca al cliente por el alias y pasa cada adjunto por la subida normal: revisor de seguridad (G3), repositorio, lectura del CFDI, consulta al SAT y clasificación. Un ZIP se abre y cada archivo sigue ese camino.
5. En la ficha del cliente, **Últimos correos** muestra cada correo con su remitente, su estado (recibido, recibido en parte, rechazado) y qué pasó con cada adjunto. Cada archivo queda en la bitácora con el remitente.

Reglas:

| Caso | Qué pasa |
|---|---|
| La factura (XML o PDF) no tiene el RFC del cliente como emisor ni receptor | No entra como factura; queda anotado el motivo (RN-03). |
| Cliente desactivado | El correo se rechaza con su motivo (H2). |
| Dirección que no existe (o que ya se regeneró) | Se descarta sin dejar rastro. El webhook responde igual que si lo hubiera recibido: no revela si la dirección existe. |
| El servicio reintenta el mismo mensaje | No se duplica: el identificador del mensaje ya está registrado para ese cliente. |
| Más de 20 adjuntos, más de 30 MB en total, o un archivo suelto de más de 20 MB | El correo completo se rechaza con su motivo. |
| Más de 100 archivos contando lo que traen los ZIP | Se procesan los primeros 100. |
| Imágenes del cuerpo del mensaje (logotipo de la firma) | Se ignoran. |
| Adjunto que no es XML, PDF, JPG, PNG o ZIP, o que el revisor de seguridad rechaza | No se guarda; queda anotado el motivo. |
| Un PDF que no es factura, o una imagen | Se guarda en el repositorio para revisión. |

El remitente se registra tal como viene en el mensaje. El correo permite falsificarlo: sirve para saber de dónde llegó, no como prueba de identidad. Lo que protege al repositorio es que la dirección no se puede adivinar, la regla del RFC y el revisor de seguridad.

## 2. Variables de entorno

| Variable | Obligatoria | Qué es |
|---|---|---|
| `CORREO_ENTRANTE_DOMINIO` | Sí | Dominio de las direcciones, por ejemplo `facturas.midespacho.mx`. |
| `CORREO_ENTRANTE_SECRETO` | Sí | Secreto compartido con el servicio de correo. Mínimo 24 caracteres al azar. Solo en el servidor. |
| `CORREO_ENTRANTE_BUZON` | No | Parte de la dirección antes del `+`. Por omisión, `facturas`. |

Sin dominio no se generan direcciones. Sin secreto (o con uno de menos de 24 caracteres) el webhook responde 503 y no recibe nada.

Para generar el secreto: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

## 3. Pasos para activarlo

1. **Base de datos:** ejecutar `supabase/42-correo-entrante.sql` (después del 41).
2. **Dominio:** elegir un subdominio solo para esto (por ejemplo `facturas.midespacho.mx`), para no afectar el correo normal del despacho. Crear en el DNS el registro **MX** que indique el servicio (sección 4).
3. **Variables:** poner `CORREO_ENTRANTE_DOMINIO` y `CORREO_ENTRANTE_SECRETO` en el hospedaje y volver a desplegar.
4. **Servicio de correo:** configurar el webhook con la URL de la sección 4.
5. **Probar:** generar la dirección de un cliente de prueba, enviarle un correo con un XML suyo y revisar **Últimos correos** en su ficha.

La URL del webhook es `https://<tu-aplicación>/api/correo/entrante`. El secreto puede ir, según lo que permita el servicio:

- en la cabecera `X-Correo-Secreto: <secreto>` (preferible);
- en `Authorization: Bearer <secreto>`;
- como usuario y contraseña en la URL, `https://correo:<secreto>@<tu-aplicación>/api/correo/entrante` (autenticación básica; el usuario puede ser cualquiera);
- en la URL, `?secreto=<secreto>`. Es la opción menos buena: la URL completa puede quedar en registros de acceso. Si se usa, conviene cambiar el secreto cada cierto tiempo.

El formato se reconoce solo. Para fijarlo se puede agregar `?proveedor=postmark`, `sendgrid`, `mailgun` o `generico`.

## 4. Por proveedor

Los nombres de los servidores MX y de las pantallas son los que cada proveedor documentaba al escribir esto: confírmalos en su documentación al contratarlo.

### Postmark

- **MX:** `<dominio>  MX 10  inbound.postmarkapp.com`. En el servidor de Postmark, flujo *Inbound*, capturar ese dominio en *Inbound domain forwarding*.
- **Webhook:** en *Settings* del flujo *Inbound*: `https://correo:<secreto>@<tu-aplicación>/api/correo/entrante?proveedor=postmark`. Activar *Include raw email content* no hace falta.
- **Formato:** JSON. Se usan `MessageID`, `FromFull.Email` (o `From`), `OriginalRecipient`, `ToFull`/`CcFull`/`BccFull`, `Subject` y `Attachments[]` (`Name`, `ContentType`, `Content` en base64, `ContentID`).
- **Sin dominio propio:** Postmark da una dirección `<clave>@inbound.postmarkapp.com` que admite `+`. Poner `CORREO_ENTRANTE_DOMINIO=inbound.postmarkapp.com` y `CORREO_ENTRANTE_BUZON=<clave>`; las direcciones quedan `<clave>+<alias>@inbound.postmarkapp.com`.

### SendGrid (Inbound Parse)

- **MX:** `<dominio>  MX 10  mx.sendgrid.net`.
- **Webhook:** *Settings › Inbound Parse › Add Host & URL*: `https://<tu-aplicación>/api/correo/entrante?proveedor=sendgrid&secreto=<secreto>`. **No** marcar *POST the raw, full MIME message*.
- **Formato:** `multipart/form-data`. Se usan `envelope` (JSON con `to[]` y `from`), `to`, `cc`, `from`, `subject`, `headers` (de ahí sale el `Message-ID`), `attachment-info` (JSON con nombre, tipo y `content-id` de cada adjunto) y los archivos `attachment1`…`attachmentN`.

### Mailgun (Routes)

- **MX:** `<dominio>  MX 10  mxa.mailgun.org` y `<dominio>  MX 10  mxb.mailgun.org`.
- **Webhook:** *Receiving › Create Route*, con expresión `match_recipient("facturas\+.*@<dominio>")` y acción `forward("https://<tu-aplicación>/api/correo/entrante?proveedor=mailgun&secreto=<secreto>")`. Debe ser `forward` a una URL (manda los adjuntos); `store` con aviso no los manda.
- **Formato:** `multipart/form-data`. Se usan `recipient`, `To`, `Cc`, `sender` (o `from`), `subject`, `Message-Id`, `content-id-map` y los archivos `attachment-1`…`attachment-N`.
- Mailgun además firma cada entrega (`timestamp`, `token`, `signature`). Esa firma no se comprueba: la protección es el secreto compartido.

### Resend

No tiene adaptador. Su aviso de correo recibido trae solo los datos del mensaje; el contenido de los adjuntos hay que pedirlo aparte a su API con una clave propia. Para usarlo haría falta un paso intermedio que descargue los adjuntos y los mande en el formato genérico.

## 5. Formato genérico (normalizado)

Para cualquier otro servicio, o para un programa propio. `POST` con `Content-Type: application/json`:

```json
{
  "mensajeId": "<identificador-único-del-mensaje@servidor>",
  "remitente": "cobranza@proveedor.mx",
  "destinatarios": ["facturas+abcdefgh23456789@facturas.midespacho.mx"],
  "asunto": "Factura de octubre",
  "adjuntos": [
    { "nombre": "factura.xml", "tipo": "application/xml", "contenidoBase64": "PD94bWwg…", "enLinea": false }
  ]
}
```

- `destinatarios`: todas las direcciones a las que se entregó el mensaje (para, copia y sobre). Solo cuentan las de este sistema.
- `mensajeId`: con él un reintento no duplica. Si falta, se calcula del remitente, el asunto y los adjuntos.
- `enLinea`: `true` para imágenes del cuerpo del mensaje; se ignoran.

Prueba desde la terminal:

```bash
curl -X POST "https://<tu-aplicación>/api/correo/entrante" \
  -H "X-Correo-Secreto: <secreto>" -H "Content-Type: application/json" \
  -d "{\"mensajeId\":\"prueba-1\",\"remitente\":\"yo@ejemplo.mx\",\"destinatarios\":[\"<dirección del cliente>\"],\"asunto\":\"Prueba\",\"adjuntos\":[{\"nombre\":\"factura.xml\",\"tipo\":\"application/xml\",\"contenidoBase64\":\"$(base64 -w0 factura.xml)\"}]}"
```

## 6. Respuestas del webhook

| Código | Cuándo | Qué hace el servicio de correo |
|---|---|---|
| 200 `{"ok":true}` | El correo se atendió: recibido, repetido, rechazado o dirección desconocida (el cuerpo es el mismo en todos los casos) | Nada más. |
| 400 | No se entiende el cuerpo o el proveedor indicado | No tiene caso reintentar. |
| 401 | Secreto incorrecto o ausente | Revisar la configuración. |
| 413 | La petición pasa de 45 MB | — |
| 500 | Falló la base al buscar la dirección o al registrar el correo | Debe reintentar; al reintentar no se duplica nada. |
| 503 | Falta el dominio o el secreto | Activar (sección 2). |

Si el servidor se cae a medio correo, el registro queda en «Procesando». Cuando el servicio reintenta pasados 5 minutos, el correo se retoma; los archivos que ya se habían guardado no se repiten (el repositorio reconoce el mismo contenido).

## 7. Límites del hospedaje

El webhook acepta hasta 45 MB por petición, pero el hospedaje puede tener un tope menor. En Vercel, el cuerpo de una petición a una función está limitado (4.5 MB al escribir esto): un correo con adjuntos más pesados no llegaría a la aplicación. Si se esperan correos grandes, hay que hospedar el webhook donde ese tope sea mayor. La función tiene 60 segundos para procesar un correo (`maxDuration`).

## 8. Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Reglas: dirección, secreto, adaptadores, límites y recorrido de un correo | `src/lib/correo.ts` |
| Base: búsqueda por alias, registro del correo, bitácora, datos de la ficha | `src/lib/correo-servidor.ts` |
| Webhook | `src/app/api/correo/entrante/route.ts` |
| Subida de cada adjunto (la misma del enlace y la bandeja) | `guardarAdjuntoDeCorreo` en `src/app/clientes/[clienteId]/acciones.ts` |
| Pantalla | `src/app/clientes/[clienteId]/CorreoEntrante.tsx`, `DireccionCorreo.tsx`, `acciones-correo.ts` |
| Tablas `correo_cliente` y `correo_recibido`, origen `correo`, bitácora sin usuario | `supabase/42-correo-entrante.sql` |
| Pruebas | `pruebas/correo.test.mjs`, `pruebas/correo-sql.test.mjs` |

Uso de la clave de servicio (salta RLS): el webhook la usa después de validar el secreto, y solo llega al cliente dueño del alias. La ficha la usa para leer o cambiar el alias después de comprobar, con la sesión, que quien pregunta es administrador o contador y que el cliente es de su despacho. `guardarAdjuntoDeCorreo` vive en un archivo de acciones del servidor, así que vuelve a exigir el secreto: llamarla desde el navegador no sirve de nada.
