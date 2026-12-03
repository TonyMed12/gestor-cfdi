-- 53. O-06: la bitácora registra las dos acciones sobre la verificación en dos pasos de otra persona.
--
--   quito_app_codigos    el administrador quitó la app de códigos de una persona.
--   cambio_dos_pasos     el administrador exigió o dejó opcional la verificación en dos pasos.
--
-- Ejecutar después de 52-estado-sat-de-canceladas.sql. Se puede repetir. Va sin begin/commit a propósito: un valor
-- nuevo de un tipo enumerado no se puede usar en la misma transacción en la que se agrega.
-- IMPORTANTE: sin este script, la aplicación no permite hacer esas dos acciones (primero se anotan).

alter type public.accion_bitacora add value if not exists 'quito_app_codigos';
alter type public.accion_bitacora add value if not exists 'cambio_dos_pasos';
