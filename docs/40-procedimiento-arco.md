# Aviso de privacidad, consentimiento y procedimiento ARCO (L4)

Tarea L4 (RNF-12, S4-05). Este documento describe cómo el despacho atiende las solicitudes de **acceso, rectificación, cancelación y oposición** (ARCO) sobre datos personales, y qué hace el sistema para apoyarlo.

> **Borrador pendiente de revisión legal.** El texto del aviso de privacidad y este procedimiento los debe revisar y aprobar el despacho con su asesor legal antes de usarlos con clientes reales. El sistema marca el aviso como borrador hasta entonces.

## 1. Qué hay en el sistema

| Pieza | Dónde | Qué hace |
|---|---|---|
| Aviso de privacidad | `/privacidad` (pública, sin cuenta) | Muestra el aviso con los datos del despacho. Texto en `src/lib/aviso-privacidad.ts`. |
| Datos del despacho | `.env.local`: `AVISO_RESPONSABLE`, `AVISO_DOMICILIO`, `AVISO_CORREO`, `AVISO_TELEFONO` | Lo que falte aparece como «[PENDIENTE: …]» y la página avisa. |
| Consentimiento | Alta de cliente (`/clientes`) | Casilla obligatoria. Se guarda la versión aceptada, la fecha y quién la registró (`clientes.aviso_version`, `aviso_aceptado_en`, `aviso_aceptado_por`). La fecha y la persona las pone la base. |
| Aviso para el cliente | Enlace de envío (`/enviar/<token>`) | Enlace al aviso antes de enviar archivos. |
| Estado del consentimiento | `/clientes/<id>/datos` | Dice qué versión aceptó cada cliente y avisa si ya no es la vigente. |
| Registro de solicitudes | `/arco` (solo el administrador) | Alta, estado, fecha límite y resolución de cada solicitud. Tabla `solicitud_arco`. |
| Base de datos | `supabase/40-privacidad-y-arco.sql` | Columnas de consentimiento y tabla `solicitud_arco` con sus permisos. |

## 2. Procedimiento

### 2.1 Recepción

1. El titular (o su representante) presenta la solicitud por el correo indicado en el aviso (`AVISO_CORREO`) o en el domicilio del despacho.
2. La solicitud debe traer: nombre del titular y un medio para responderle; documento que acredite su identidad (o la representación); la descripción clara de los datos y del derecho que quiere ejercer; y cualquier dato que ayude a localizar la información.
3. El **administrador** la registra el mismo día en `/arco`: titular, medio de contacto, derecho, fecha de recepción, qué pide y, si aplica, el cliente relacionado. Los documentos de identidad **no** se suben al sistema: se guardan en el expediente del despacho.
4. El sistema calcula la **fecha límite de respuesta: 20 días hábiles** contados desde el día siguiente a la recepción.

### 2.2 Análisis

5. Si la solicitud está incompleta, el despacho pide al titular lo que falta (se anota en la resolución). La solicitud pasa a **En proceso**.
6. El administrador verifica la identidad y decide si procede:
   - **Acceso:** se entrega copia de sus datos. Para un cliente, la exportación completa de `/clientes/<id>/datos` contiene todo lo que el sistema guarda de él.
   - **Rectificación:** se corrige el dato inexacto (razón social en la ficha del cliente; los datos de una factura no se alteran: son los del comprobante fiscal).
   - **Cancelación:** se eliminan los datos cuando ya no hay obligación de conservarlos. Las facturas se conservan cinco años (ver `docs/39-retencion-y-eliminacion-de-datos.md`); antes de ese plazo solo se borran si el cliente lo pide al terminar la relación, y queda constancia.
   - **Oposición:** se deja de tratar el dato para la finalidad señalada, si no es necesaria para el servicio o una obligación legal.

### 2.3 Respuesta

7. El despacho responde al titular por el medio que indicó, **dentro de los 20 días hábiles**, diciendo si procede o no y por qué.
8. En `/arco` se marca **Resuelta: procedente** o **Resuelta: improcedente**, con la resolución y la fecha en que se respondió. Una solicitud resuelta ya no se puede cambiar ni borrar.
9. Si procede, se hace efectiva dentro de los **15 días hábiles** siguientes a la respuesta.

### 2.4 Seguimiento

10. La lista de `/arco` muestra primero las solicitudes abiertas por fecha límite, y avisa cuando faltan cinco días hábiles o menos, cuando vencen hoy y cuando ya vencieron.

## 3. Reglas del sistema

- Solo el administrador ve y escribe el registro, y solo el de su despacho (RLS).
- La fecha de recepción, la fecha límite y el derecho no se cambian después del alta.
- Resolver exige la resolución (qué se respondió) y la fecha de respuesta.
- Las solicitudes no se borran: son la constancia de que se atendieron.
- **Días hábiles** (`src/lib/dias-habiles.ts`): no cuentan sábados, domingos ni los descansos obligatorios del artículo 74 de la Ley Federal del Trabajo (1 de enero, primer lunes de febrero, tercer lunes de marzo, 1 de mayo, 16 de septiembre, tercer lunes de noviembre, 1 de octubre de cada seis años y 25 de diciembre). No se consideran jornadas electorales ni días que el despacho declare inhábiles: la fecha límite puede quedar un poco antes de lo que permite la ley, nunca después.

## 4. Versión del aviso

Cada cambio al texto del aviso debe cambiar `VERSION_AVISO` en `src/lib/aviso-privacidad.ts`. Cuando el despacho apruebe el texto: poner `AVISO_ES_BORRADOR = false` y una versión sin la palabra «borrador». Los clientes que aceptaron una versión anterior aparecen en su ficha de datos con el aviso de que hay que pedir la aceptación de nuevo.

## 5. Pendiente (lo decide el despacho)

- Revisión legal del texto del aviso y de este procedimiento.
- Llenar los datos del despacho en la configuración.
- Pedir la aceptación a los clientes dados de alta antes de esta tarea (aparecen sin aceptación registrada). El sistema hoy solo registra la aceptación al crear el cliente.
- La aceptación la registra una persona del despacho a nombre del cliente; si se quiere que el propio cliente acepte en pantalla (por ejemplo, en su enlace de envío), es un desarrollo aparte.

## 6. Pruebas

- `node --test pruebas/arco.test.mjs`: días hábiles, fecha límite, reglas del alta y de la resolución, y contenido del aviso.
- `node --test pruebas/privacidad-bd.test.mjs`: en la base, la aceptación queda con fecha y persona puestas por la base, y el registro ARCO solo lo usa el administrador de su despacho.
