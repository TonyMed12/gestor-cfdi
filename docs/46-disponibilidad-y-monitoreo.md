# Disponibilidad de 99.5 % y monitoreo (L3)

Tarea L3 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (RNF-15).

**Criterio de aceptación:** existe monitoreo y alerta de caídas; se mide durante un mes.

**Estado:** el monitoreo, la alerta y el cálculo mensual están escritos. No se han ejecutado (no hay aplicación desplegada todavía) y **la medición de un mes empieza el día del despliegue**; el primer dato va en la sección 6.

## 1. Qué significa 99.5 %

| Mes de | Minutos del mes | Caída máxima permitida |
|---|---|---|
| 28 días | 40,320 | 201 min (3 h 21 min) |
| 30 días | 43,200 | 216 min (3 h 36 min) |
| 31 días | 44,640 | 223 min (3 h 43 min) |

«Disponible» quiere decir que `GET /api/salud` responde `200`: la aplicación contesta **y** la base contesta. Una caída de Supabase cuenta igual que una de Vercel.

**Fórmula:** disponibilidad = minutos disponibles ÷ minutos del mes × 100. Con mediciones cada cinco minutos: mediciones correctas ÷ mediciones totales × 100.

## 2. Monitoreo y alerta

### 2.1 El que viene en el repositorio

`.github/workflows/monitoreo-salud.yml`, cada cinco minutos:

- Consulta `URL_APP/api/salud` con tres intentos separados 20 segundos (una falla aislada de red no es una caída).
- Comprueba que por HTTP sin cifrar el sitio solo redirija a HTTPS (L1).
- Si falla: abre un issue con la etiqueta `caida` (o comenta el que ya esté abierto) y la corrida queda en rojo. Si es del 10 al 17, el issue lo dice en negritas.
- Cuando vuelve a responder: cierra el issue.

Preparación: en GitHub, **Settings > Secrets and variables > Actions > Variables**, crea `URL_APP` (por ejemplo `https://cfdi.midespacho.mx`, sin diagonal al final). Para recibir el aviso, cada responsable entra al repositorio y elige **Watch > All Activity** (o *Custom > Issues*): GitHub manda un correo por cada issue.

**Límites de este monitor, a propósito de no engañarse:**

- GitHub no garantiza la puntualidad de los flujos programados: en horas de mucha carga los atrasa o se los salta. Por eso el informe mensual incluye la «cobertura» (cuántas de las 288 mediciones diarias sí corrieron).
- El aviso llega por correo, no por teléfono.
- GitHub desactiva los flujos programados tras 60 días sin actividad en el repositorio.
- En un repositorio privado, una corrida cada cinco minutos consume minutos de Actions (unas 8,640 corridas al mes, cada una se cobra como un minuto). Si eso excede el plan, baja la frecuencia a `*/10` o usa solo el monitor externo.

### 2.2 Monitor externo (el oficial)

Por los límites anteriores, la medición oficial del mes debe salir de un servicio de monitoreo externo; el flujo de GitHub es el respaldo y el que deja el historial en el repositorio. Cualquiera sirve (UptimeRobot, Better Stack, Pingdom…). Configuración:

| Campo | Valor |
|---|---|
| Tipo | HTTP(S) |
| URL | `https://cfdi.midespacho.mx/api/salud` |
| Intervalo | 5 minutos o menos |
| Se considera caído | Código distinto de 200, o que el texto no contenga `"estado":"ok"`, o más de 20 s sin respuesta |
| Alertas | Correo **y** SMS, llamada o WhatsApp a dos personas |
| Vencimiento del certificado | Avisar 14 días antes (casi todos lo traen) |

El servicio da el porcentaje mensual directamente; anótalo en la sección 6.

## 3. Cálculo mensual

`.github/workflows/disponibilidad-mensual.yml` corre el día 1 a las 08:00 y calcula el mes anterior con las corridas del monitoreo. Deja el resultado en el resumen de la corrida y en un issue con la etiqueta `disponibilidad`: porcentaje, veredicto contra 99.5 %, minutos caídos estimados, el dato de la ventana del 10 al 17 por separado, la cobertura y la lista de mediciones fallidas. También se puede pedir cualquier mes a mano (**Run workflow**, campo *mes*: `2027-01`).

Si la cobertura es menor de 80 %, el informe avisa que el número es solo indicativo.

A mano, con el registro de caídas de la sección 6: suma los minutos de todas las caídas del mes y aplica la fórmula. Ejemplo: enero (44,640 min) con una caída de 35 min y otra de 50 min: (44,640 − 85) ÷ 44,640 × 100 = 99.81 %, cumple.

Los mantenimientos avisados también cuentan como caída, salvo que el despacho acuerde por escrito lo contrario.

## 4. Cuidado especial del 10 al 17 de cada mes

Son los días en que el despacho prepara y presenta las declaraciones mensuales (vencen el 17). Una hora caída el día 16 cuesta mucho más que una el día 25.

**Regla: del 10 al 17 no se publica nada en producción.**

- `.github/workflows/ventana-critica.yml` pone en rojo cualquier pull request hacia `main` en esos días (hora del centro de México). Vercel publica `main` en producción, así que no mezclar equivale a no publicar. Para que lo impida de verdad: **Settings > Branches > Add rule** para `main` > *Require status checks to pass* > elige «Ventana crítica (10 al 17) / ventana». Sin esa regla, el chequeo solo avisa.
- Tampoco se ejecutan scripts de `supabase/` (cambios de esquema, índices), ni se cambian variables de entorno, DNS, plan o región.
- Excepción: una corrección que no puede esperar (el sistema está caído o da cifras equivocadas). Se pone la etiqueta `urgente` al pull request y se sigue esta lista:
  1. Dos personas revisan el cambio.
  2. `npm test` y `npm run build` en verde.
  3. Se prueba primero en la vista previa de Vercel (*Preview*) del pull request.
  4. Se publica fuera del horario de trabajo si es posible, con alguien mirando `/api/salud` y la aplicación 30 minutos.
  5. Se sabe cómo volver atrás **antes** de publicar (ver 5.2).

**El día 9, antes de la ventana:**

- [ ] El respaldo de hoy está en verde y el último simulacro de restauración tiene menos de un mes ([45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md)).
- [ ] No hay issues `caida` ni `respaldo` abiertos.
- [ ] El certificado vence en más de 30 días (sección 5 de [44-despliegue-https.md](44-despliegue-https.md)).
- [ ] El uso de Supabase (base, almacenamiento, ancho de banda) y de Vercel está por debajo del 80 % del plan: un proyecto que rebasa su cuota se pausa o se limita.
- [ ] En el plan gratuito de Supabase, el proyecto no está por pausarse por inactividad.
- [ ] Los dos responsables de guardia de la semana están definidos y reciben las alertas (prueba: detén el monitor externo en modo de prueba o usa su botón *Test alert*).

**Durante la ventana:** revisar a diario el monitor y los issues; tiempo de atención de una alerta: 15 minutos en horario de trabajo.

## 5. Qué hacer ante una caída

### 5.1 Diagnóstico (cinco minutos)

1. Abre `https://…/api/salud`.
   - No carga o da error de Vercel: es la aplicación. Revisa <https://www.vercel-status.com> y **Vercel > Deployments** (¿hubo un despliegue hace poco?).
   - Responde `503` con `"base":"falla"`: es Supabase. Revisa <https://status.supabase.com> y el panel del proyecto (¿pausado?, ¿cuota rebasada?).
   - Responde `200` pero la gente no puede trabajar: no es disponibilidad, es un error de la aplicación; revisa **Vercel > Logs**.
2. Anota la hora de inicio (la del issue `caida`).

### 5.2 Recuperación

- **Despliegue defectuoso:** Vercel > Deployments > el último despliegue bueno > **Promote to Production** (o *Instant Rollback*). Tarda segundos y no toca la base.
- **Proyecto de Supabase pausado:** panel > **Restore project**.
- **Cuota rebasada:** subir de plan o liberar espacio.
- **Incidente del proveedor:** no hay nada que arreglar; avisar al despacho y esperar. Los clientes pueden seguir mandando archivos después: nada se pierde.
- **Datos dañados o borrados:** restauración ([45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md), sección 6).

### 5.3 Después

Anota la caída en la sección 6 (inicio, fin, minutos, causa, qué se hizo para que no se repita) en el mismo día.

## 6. Registros

### Disponibilidad por mes

| Mes | Monitor externo | Flujo de GitHub (cobertura) | Minutos caídos | Del 10 al 17 | Cumple 99.5 % |
|---|---|---|---|---|---|
| *(pendiente: primer mes completo tras el despliegue)* | | | | | |

### Caídas

| Inicio | Fin | Minutos | Causa | Qué se hizo |
|---|---|---|---|---|
| | | | | |

## 7. Qué no se pudo verificar

- Los tres flujos (`monitoreo-salud`, `disponibilidad-mensual`, `ventana-critica`) no se han ejecutado: no hay aplicación desplegada ni acceso a GitHub Actions desde la máquina donde se escribieron. La primera corrida manual de cada uno es la prueba.
- La meta misma: 99.5 % solo se demuestra con un mes de mediciones.
- Las páginas de estado y los nombres de menús de Vercel, Supabase y GitHub pueden cambiar; revísalos al seguir la guía.
