-- Acciones nuevas de la bitácora para la administración de usuarios (T3, RF-45 y RF-46).
--
--   restablecio_contrasena  el administrador generó una contraseña temporal para una persona. El detalle guarda a quién;
--                           nunca la contraseña.
--   cambio_rol              el administrador cambió el rol de una persona. El detalle guarda a quién, el rol anterior
--                           y el nuevo.
--
-- Ejecutar después de 43-indices-listados.sql. Se puede volver a ejecutar sin problema.
-- Va sin begin/commit a propósito: un valor nuevo de un tipo enumerado no se puede usar en la misma transacción
-- en la que se agrega.

alter type public.accion_bitacora add value if not exists 'restablecio_contrasena';
alter type public.accion_bitacora add value if not exists 'cambio_rol';

-- Comprobación (opcional, solo lectura):
--   select ocurrido_en, usuario_id, accion, detalle from public.bitacora
--   where accion in ('restablecio_contrasena', 'cambio_rol') order by ocurrido_en desc;
