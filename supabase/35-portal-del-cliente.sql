-- Vista del rol cliente (G8, RF-46, RN-08, S4-06): una persona con rol «cliente», ligada a UN cliente del despacho,
-- entra a su portal (/portal), sube archivos y ve el estado de los suyos. No ve clasificaciones, sugerencias, notas
-- internas, bitácora ni a otros clientes.
--
-- Antes de este script: el rol «cliente» existía en la base (script 02) pero no podía ver ni hacer nada.
--
-- Cómo queda protegido (en la base, no solo en las pantallas):
-- 1) usuario.cliente_id: a qué cliente pertenece la persona con rol cliente. Es obligatorio para ese rol y no se
--    permite en los demás; el cliente debe ser del mismo despacho.
-- 2) El rol cliente sigue SIN acceso a ninguna tabla: public.mi_despacho() le devuelve nulo (script 02) y todas las
--    políticas dependen de eso. No se agregó ninguna política para él.
-- 3) Lo único que puede leer son dos funciones que responden solo sobre SU cliente y solo con las columnas del portal:
--      public.portal_cliente()   razón social, RFC y si está activo.
--      public.portal_archivos()  sus archivos: nombre, tipo, fecha, estado y, si hubo error, el motivo.
--    El estado se reduce a recibido / leyendo / listo / error: «por revisar» y «clasificado» (el avance interno de la
--    revisión del contador) se entregan como «listo». No salen categorías, sugerencias, decisiones ni importes.
-- 4) Subir archivos lo hace el servidor (src/app/clientes/[clienteId]/acciones.ts, subirPorPortal) después de
--    preguntar a portal_cliente() quién es; el archivo queda con origen «portal».
-- Si a la persona se le exige la verificación en dos pasos (script 34), estas funciones tampoco responden hasta que
-- la sesión pase el segundo paso.
--
-- Ejecutar después de 34-dos-pasos-y-archivos-rechazados.sql. Se puede volver a ejecutar sin problema.
-- Errores que devuelve: PC101 el cliente del usuario no es de su despacho.

begin;

-- 1) A qué cliente pertenece la persona con rol cliente.
alter table public.usuario add column if not exists cliente_id uuid references public.clientes (id) on delete cascade;
create index if not exists usuario_cliente_portal on public.usuario (cliente_id) where cliente_id is not null;

-- Rol cliente <=> tiene cliente. "not valid": se exige a lo nuevo sin fallar por filas antiguas con rol cliente.
alter table public.usuario drop constraint if exists usuario_cliente_de_portal;
alter table public.usuario add constraint usuario_cliente_de_portal
  check ((rol = 'cliente') = (cliente_id is not null)) not valid;

create or replace function public.usuario_cliente_del_despacho() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.cliente_id is not null and not exists (
    select 1 from public.clientes c where c.id = new.cliente_id and c.despacho_id = new.despacho_id
  ) then
    raise exception 'El cliente del usuario debe ser de su mismo despacho.' using errcode = 'PC101';
  end if;
  return new;
end $$;
revoke execute on function public.usuario_cliente_del_despacho() from public, anon, authenticated;

drop trigger if exists usuario_cliente_del_despacho on public.usuario;
create trigger usuario_cliente_del_despacho
  before insert or update on public.usuario
  for each row execute function public.usuario_cliente_del_despacho();

-- 3) Lo que el portal puede leer.
-- Cliente de la persona en sesión, si tiene rol cliente, está activa y cumple la verificación en dos pasos.
create or replace function public.mi_cliente_portal() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.cliente_id from public.usuario u
  where u.id = auth.uid() and u.activo and u.rol = 'cliente'
    and (not u.exigir_dos_pasos or public.sesion_con_dos_pasos())
$$;

create or replace function public.portal_cliente()
returns table (id uuid, razon_social text, rfc text, activo boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.razon_social, c.rfc::text, c.activo
  from public.clientes c where c.id = public.mi_cliente_portal()
$$;

create or replace function public.portal_archivos()
returns table (id uuid, nombre text, tipo text, estado text, motivo text, recibido_en timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id,
         regexp_replace(a.ruta_original, '^.*/', ''),
         a.tipo::text,
         case when a.estado in ('por_revisar', 'clasificado') then 'listo' else a.estado::text end,
         case when a.estado = 'error' then a.motivo_error end,
         a.recibido_en
  from public.archivo a
  where a.cliente_id = public.mi_cliente_portal()
  order by a.recibido_en desc
  limit 500
$$;

revoke execute on function public.mi_cliente_portal(), public.portal_cliente(), public.portal_archivos() from public, anon;
grant execute on function public.mi_cliente_portal(), public.portal_cliente(), public.portal_archivos() to authenticated;

-- 4) Origen «portal» para los archivos que sube el cliente con su cuenta. Se conservan los orígenes anteriores y se
-- admite «correo» (recepción por correo, J2) para no chocar con ese script, se ejecute antes o después.
alter table public.archivo drop constraint if exists archivo_origen_check;
alter table public.archivo add constraint archivo_origen_check
  check (origen in ('manual', 'enlace', 'entrada', 'portal', 'correo'));

commit;

-- Comprobación (opcional, solo lectura): cuentas del portal y su cliente.
--   select u.nombre, u.correo, u.activo, c.razon_social
--   from public.usuario u join public.clientes c on c.id = u.cliente_id where u.rol = 'cliente';
