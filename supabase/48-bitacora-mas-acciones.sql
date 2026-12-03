-- T15 (RF-47): acciones que faltaban en la bitácora. Ejecutar después de 47-contacto-del-cliente.sql.
-- Se puede repetir. No se envuelve en una transacción: Postgres no deja usar un valor nuevo de un enum dentro de la
-- misma transacción que lo agrega. La bitácora sigue sin poder modificarse ni borrarse.
alter type public.accion_bitacora add value if not exists 'reconsulto_sat';
alter type public.accion_bitacora add value if not exists 'reintento_lectura';
alter type public.accion_bitacora add value if not exists 'genero_enlace';
alter type public.accion_bitacora add value if not exists 'cambio_categoria';
alter type public.accion_bitacora add value if not exists 'cambio_clave';
alter type public.accion_bitacora add value if not exists 'cambio_regla';
alter type public.accion_bitacora add value if not exists 'creo_usuario';
