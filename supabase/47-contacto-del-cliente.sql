-- Correo y teléfono del cliente para el aviso de faltantes (T8, RF-49).
--
--   clientes.correo y clientes.telefono, ambos opcionales. El correo tiene una revisión simple de formato.
--   Acción nueva de la bitácora, edito_cliente: alguien cambió los datos de un cliente.
-- Los permisos son los de la tabla clientes: solo administrador y contador la cambian.
--
-- Ejecutar después de 46-confirmacion-automatica.sql. Se puede volver a ejecutar sin problema.
-- Va sin begin/commit a propósito: un valor nuevo de un tipo enumerado no se puede usar en la misma transacción.

alter table public.clientes
  add column if not exists correo text,
  add column if not exists telefono text;

alter table public.clientes drop constraint if exists clientes_correo_formato;
alter table public.clientes add constraint clientes_correo_formato
  check (correo is null or correo ~ '^[^@[:space:],;?&]+@[^@[:space:],;?&]+\.[^@[:space:],;?&]+$');

alter type public.accion_bitacora add value if not exists 'edito_cliente';

-- Comprobación (opcional, solo lectura):
--   select razon_social, correo, telefono from public.clientes order by razon_social;
