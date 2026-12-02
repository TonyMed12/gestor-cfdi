-- Asignar clientes a cada contador (H1, RF-45): el administrador decide qué clientes atiende cada contador o auxiliar,
-- y cada quien solo ve los suyos.
--
-- Antes de este script: todas las personas del despacho veían a todos los clientes del despacho.
--
-- Este script:
-- 1) Crea la tabla usuario_cliente (qué persona atiende a qué cliente). Solo el administrador la cambia, desde
--    Usuarios > Clientes asignados; cada persona puede leer sus propias asignaciones.
-- 2) Para no dejar a nadie sin acceso al ejecutarlo: la PRIMERA vez asigna todos los clientes existentes a todos los
--    contadores y auxiliares existentes de su mismo despacho (todo queda como estaba). Volver a ejecutarlo no repite
--    ese paso: no deshace lo que el administrador haya quitado después.
-- 3) Cambia la visibilidad en un solo lugar: public.cliente_es_mio(cliente) ahora responde "sí" solo si el cliente es
--    del despacho Y la persona es administrador o lo tiene asignado (public.cliente_asignado). Todo lo que cuelga de
--    un cliente ya usaba esa función (archivos, periodos, facturas, conceptos, impuestos, sugerencias, reglas por
--    cliente, historial, relaciones, almacenamiento, y factura_es_mia / concepto_es_mio), así que lo hereda.
--    Además: la tabla clientes y las categorías propias de un cliente (script 26) aplican la misma regla.
-- 4) Clientes nuevos: si lo crea un contador, queda asignado a él en ese momento (si no, dejaría de verlo al crearlo).
--    Si lo crea el administrador, no queda asignado a nadie: él lo asigna desde Usuarios.
--    Contadores y auxiliares nuevos empiezan sin clientes.
--
-- Lo que NO cambia:
--   - El administrador ve y administra todos los clientes de su despacho.
--   - Lo que es del despacho y no de un cliente sigue visible para todo el personal: categorías del despacho, claves,
--     reglas por emisor y la bandeja «sin cliente».
--   - La bandeja de entrada reparte por RFC entre todos los clientes activos del despacho (lo hace el servidor), aunque
--     quien sube no tenga asignado a ese cliente: la factura llega a su repositorio, pero esa persona no la ve.
--
-- Para tablas nuevas (otros scripts): la política debe usar public.cliente_es_mio(cliente_id),
-- public.factura_es_mia(factura_id) o public.concepto_es_mio(concepto_id); así heredan la asignación. Usar
-- "despacho_id = public.mi_despacho()" solo para datos del despacho que todo el personal puede ver.
--
-- Ejecutar después de 26-categorias-de-cliente.sql (y de los scripts 27 a 32, si existen). Se puede volver a ejecutar.
-- Errores que devuelve: AS001 la persona y el cliente no son del mismo despacho · AS002 solo se asignan clientes a
-- contadores y auxiliares.

begin;

-- 1) y 2) La tabla y, solo la primera vez, la asignación inicial de todo a todos.
do $$
begin
  if to_regclass('public.usuario_cliente') is null then
    create table public.usuario_cliente (
      usuario_id   uuid not null references public.usuario (id) on delete cascade,
      cliente_id   uuid not null references public.clientes (id) on delete cascade,
      asignado_por uuid default auth.uid() references public.usuario (id) on delete set null,
      asignado_en  timestamptz not null default now(),
      primary key (usuario_id, cliente_id)
    );
    insert into public.usuario_cliente (usuario_id, cliente_id, asignado_por)
    select u.id, c.id, null
    from public.usuario u join public.clientes c on c.despacho_id = u.despacho_id
    where u.rol in ('contador', 'auxiliar');
  end if;
end $$;

create index if not exists usuario_cliente_cliente on public.usuario_cliente (cliente_id);

-- La persona y el cliente deben ser del mismo despacho, y solo contadores y auxiliares reciben clientes
-- (el administrador ya los ve todos; el rol cliente tiene su portal).
create or replace function public.usuario_cliente_valido() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_despacho uuid;
  v_rol public.rol_usuario;
begin
  select u.despacho_id, u.rol into v_despacho, v_rol from public.usuario u where u.id = new.usuario_id;
  if v_rol is null or v_rol not in ('contador', 'auxiliar') then
    raise exception 'Solo se asignan clientes a contadores y auxiliares.' using errcode = 'AS002';
  end if;
  if not exists (select 1 from public.clientes c where c.id = new.cliente_id and c.despacho_id = v_despacho) then
    raise exception 'La persona y el cliente no son del mismo despacho.' using errcode = 'AS001';
  end if;
  return new;
end $$;
revoke execute on function public.usuario_cliente_valido() from public, anon, authenticated;

drop trigger if exists usuario_cliente_valido on public.usuario_cliente;
create trigger usuario_cliente_valido
  before insert or update on public.usuario_cliente
  for each row execute function public.usuario_cliente_valido();

-- 3) ¿La persona en sesión atiende a este cliente? El administrador, a todos; los demás, a los asignados.
-- Solo responde sobre la persona en sesión. No revisa el despacho: eso lo hace cliente_es_mio.
create or replace function public.cliente_asignado(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_admin() or exists (
    select 1 from public.usuario_cliente uc where uc.usuario_id = auth.uid() and uc.cliente_id = cid
  )
$$;
revoke execute on function public.cliente_asignado(uuid) from public, anon;
grant execute on function public.cliente_asignado(uuid) to authenticated;

-- La función que usan las políticas de todo lo que cuelga de un cliente.
create or replace function public.cliente_es_mio(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clientes
    where id = cid and despacho_id is not null and despacho_id = public.mi_despacho()
  ) and public.cliente_asignado(cid)
$$;

-- La tabla clientes: ver y editar, solo los asignados. Crear y borrar quedan como en el script 04.
drop policy if exists "ver" on public.clientes;
create policy "ver" on public.clientes for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal() and public.cliente_asignado(id));

drop policy if exists "editar" on public.clientes;
create policy "editar" on public.clientes for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor() and public.cliente_asignado(id))
  with check (despacho_id = public.mi_despacho());

-- Categorías propias de un cliente (RF-29): solo las ve quien atiende a ese cliente. Las del despacho, todos.
drop policy if exists "categoria de cliente asignado" on public.categoria;
create policy "categoria de cliente asignado" on public.categoria
  as restrictive for select to authenticated
  using (cliente_id is null or public.cliente_es_mio(cliente_id));

-- La tabla de asignaciones: cada quien lee las suyas; el administrador lee y cambia las de su despacho.
alter table public.usuario_cliente enable row level security;

drop policy if exists "ver" on public.usuario_cliente;
create policy "ver" on public.usuario_cliente for select to authenticated
  using (
    (usuario_id = auth.uid() and public.es_personal())
    or (public.es_admin() and exists (
      select 1 from public.usuario u where u.id = usuario_id and u.despacho_id = public.mi_despacho()))
  );

drop policy if exists "asignar" on public.usuario_cliente;
create policy "asignar" on public.usuario_cliente for insert to authenticated
  with check (
    public.es_admin()
    and exists (select 1 from public.usuario u where u.id = usuario_id and u.despacho_id = public.mi_despacho())
    and exists (select 1 from public.clientes c where c.id = cliente_id and c.despacho_id = public.mi_despacho())
  );

drop policy if exists "quitar" on public.usuario_cliente;
create policy "quitar" on public.usuario_cliente for delete to authenticated
  using (
    public.es_admin()
    and exists (select 1 from public.usuario u where u.id = usuario_id and u.despacho_id = public.mi_despacho())
  );
-- Sin política de UPDATE: una asignación se quita y se vuelve a crear.
revoke all on public.usuario_cliente from anon;

-- 4) Cliente nuevo: si lo crea un contador, queda asignado a él.
create or replace function public.asignar_cliente_nuevo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and exists (
    select 1 from public.usuario u
    where u.id = auth.uid() and u.despacho_id = new.despacho_id and u.rol in ('contador', 'auxiliar')
  ) then
    insert into public.usuario_cliente (usuario_id, cliente_id, asignado_por)
    values (auth.uid(), new.id, auth.uid())
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.asignar_cliente_nuevo() from public, anon, authenticated;

drop trigger if exists asignar_cliente_nuevo on public.clientes;
create trigger asignar_cliente_nuevo
  after insert on public.clientes
  for each row execute function public.asignar_cliente_nuevo();

commit;

-- Comprobación (opcional, solo lectura): cuántos clientes atiende cada contador o auxiliar.
--   select u.nombre, u.rol, count(uc.cliente_id) as clientes
--   from public.usuario u left join public.usuario_cliente uc on uc.usuario_id = u.id
--   where u.rol in ('contador', 'auxiliar') group by u.id order by u.nombre;
-- Clientes que nadie (salvo el administrador) atiende:
--   select c.razon_social from public.clientes c
--   where not exists (select 1 from public.usuario_cliente uc where uc.cliente_id = c.id);
