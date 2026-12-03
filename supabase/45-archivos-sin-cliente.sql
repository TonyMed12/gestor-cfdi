-- Archivos «sin cliente» de la bandeja de entrada: asignar o descartar (T4; RF-02, RF-07 y RN-03).
--
-- Qué hace:
--   1) archivo.descartado_en, descartado_por y motivo_descarte: un archivo descartado no se borra, deja de salir en la
--      lista «Sin cliente» y se puede consultar.
--   2) Dos acciones nuevas de la bitácora: asigno_archivo y descarto_archivo.
-- Las escribe el servidor después de comprobar que la persona es administrador o contador del mismo despacho; desde el
-- navegador estas columnas no se pueden cambiar (script 08: solo estado y motivo_error).
--
-- Ejecutar después de 44-bitacora-usuarios.sql. Se puede volver a ejecutar sin problema.
-- Va sin begin/commit a propósito: un valor nuevo de un tipo enumerado no se puede usar en la misma transacción.

alter table public.archivo
  add column if not exists descartado_en   timestamptz,
  add column if not exists descartado_por  uuid references public.usuario (id) on delete set null,
  add column if not exists motivo_descarte text;

alter type public.accion_bitacora add value if not exists 'asigno_archivo';
alter type public.accion_bitacora add value if not exists 'descarto_archivo';

-- Comprobación (opcional, solo lectura):
--   select ruta_original, descartado_en, motivo_descarte from public.archivo where descartado_en is not null;
