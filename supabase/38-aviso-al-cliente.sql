-- Acciones nuevas de la bitácora (I2, I3, F3): avisos al cliente y cambios de configuración.
--
-- Qué hace: agrega dos acciones al catálogo de la bitácora (RF-47).
--   aviso_cliente  alguien generó el aviso de faltantes e ilegibles para un cliente (I2, RF-49). El detalle guarda el
--                  cliente, el medio (copiar, correo, WhatsApp) y cuántos faltantes e ilegibles llevaba. No guarda el
--                  texto. "Generó" no es "envió": sin servicio de correo, la aplicación no sabe si se mandó.
--   configuro      el administrador cambió el límite de efectivo (I3) o importó la lista 69-B (F3).
-- No crea tablas: los avisos se arman al momento con lo que hay en el repositorio (src/lib/avisos.ts).
--
-- Ejecutar después de 37-configuracion-despacho.sql. Se puede volver a ejecutar sin problema.
-- Va sin begin/commit a propósito: un valor nuevo de un tipo enumerado no se puede usar en la misma transacción
-- en la que se agrega.

alter type public.accion_bitacora add value if not exists 'aviso_cliente';
alter type public.accion_bitacora add value if not exists 'configuro';

-- Comprobación (opcional, solo lectura): avisos generados, del más reciente al más antiguo.
--   select ocurrido_en, usuario_id, detalle from public.bitacora where accion = 'aviso_cliente' order by ocurrido_en desc;
