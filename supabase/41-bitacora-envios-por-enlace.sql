-- Bitácora de extremo a extremo (M6, RF-47): también quedan registrados los archivos que el cliente sube por su enlace.
--
-- Antes de este script (lo encontró la revisión de M6, pruebas/bitacora-extremo.test.mjs):
--   - Subir por el enlace del cliente (/enviar/<token>) no dejaba nada en la bitácora: ahí no hay una persona en
--     sesión y la bitácora exigía un usuario.
--
-- Este script:
--   1) Permite un registro sin usuario solo para ese caso: lo escribe el servidor (clave de servicio), con
--      detalle.origen = 'enlace' y el despacho del cliente. Cualquier otro registro sin usuario se rechaza (BT002).
--      Con sesión todo sigue igual: el autor lo pone la base (script 24) y nadie escribe a nombre de otro.
--   2) Cada registro nuevo guarda su despacho (el del usuario, o el del cliente del enlace), y el administrador
--      consulta los de su despacho. Los registros anteriores se siguen viendo por el despacho de su usuario.
-- Lo que no cambia: la bitácora no se modifica ni se borra; solo el administrador la consulta.
--
-- Ejecutar después de 40-privacidad-y-arco.sql. Se puede volver a ejecutar sin problema.

begin;

alter table public.bitacora alter column usuario_id drop not null;
alter table public.bitacora add column if not exists despacho_id uuid references public.despacho (id);

-- Corre después de bitacora_sellar (los triggers van por orden alfabético), que ya puso al usuario en sesión.
create or replace function public.bitacora_sin_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.usuario_id is not null then
    new.despacho_id := (select u.despacho_id from public.usuario u where u.id = new.usuario_id);
    return new;
  end if;
  if coalesce(new.detalle ->> 'origen', '') <> 'enlace' or new.accion <> 'subio' or new.despacho_id is null then
    raise exception 'Un registro de la bitácora sin usuario solo puede ser un envío por el enlace del cliente.'
      using errcode = 'BT002';
  end if;
  return new;
end $$;
revoke execute on function public.bitacora_sin_usuario() from public, anon, authenticated;

drop trigger if exists bitacora_sin_usuario on public.bitacora;
create trigger bitacora_sin_usuario
  before insert on public.bitacora
  for each row execute function public.bitacora_sin_usuario();

-- El administrador consulta la bitácora de su despacho: por el despacho del registro o, en los anteriores, el del usuario.
drop policy if exists "administrador consulta la bitacora" on public.bitacora;
create policy "administrador consulta la bitacora" on public.bitacora
  for select to authenticated
  using (
    public.mi_rol() = 'administrador'
    and (
      despacho_id = public.mi_despacho()
      or exists (select 1 from public.usuario u where u.id = usuario_id and u.despacho_id = public.mi_despacho())
    )
  );

create index if not exists bitacora_despacho_idx on public.bitacora (despacho_id, ocurrido_en desc);

commit;

-- Comprobación (opcional, solo lectura): envíos por enlace registrados.
--   select ocurrido_en, detalle ->> 'archivo' as archivo, detalle ->> 'resultado' as resultado
--   from public.bitacora where usuario_id is null order by ocurrido_en desc limit 20;
