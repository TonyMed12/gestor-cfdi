-- Aviso de privacidad, consentimiento y derechos ARCO (L4, RNF-12, S4-05).
--
-- Qué hace:
--   1) Consentimiento: cada cliente guarda qué versión del aviso de privacidad aceptó, cuándo y quién lo registró
--      (la persona del despacho que lo dio de alta y marcó la casilla). La aplicación manda solo la versión
--      (src/app/clientes/NuevoClienteForm.tsx); la fecha y la persona las pone la base, para que no se inventen.
--      Los clientes que ya existían quedan sin aceptación (aviso_version nulo): la ficha lo muestra como pendiente.
--      La base no obliga a aceptar al crear: la casilla obligatoria está en la pantalla. Así no se rompen las cargas
--      por SQL ni los clientes anteriores.
--   2) Registro de solicitudes ARCO (acceso, rectificación, cancelación y oposición): alta, estado, fecha límite de
--      respuesta (20 días hábiles desde que se recibe; la calcula la aplicación, src/lib/dias-habiles.ts) y resolución.
--      Solo el administrador del despacho lo ve y lo escribe. Las solicitudes no se borran: son la constancia.
--      El procedimiento está en docs/40-procedimiento-arco.md.
--
-- Ejecutar después de 39-eliminar-datos-y-retencion.sql. Se puede volver a ejecutar sin problema.
-- Errores que devuelve: AR001 una solicitud ARCO resuelta ya no cambia.

begin;

-- 1) Consentimiento del aviso de privacidad ------------------------------------------------------------------------
alter table public.clientes
  add column if not exists aviso_version      text,
  add column if not exists aviso_aceptado_en  timestamptz,
  add column if not exists aviso_aceptado_por uuid references public.usuario (id);

create or replace function public.sellar_aviso_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.aviso_version is null then
    new.aviso_aceptado_en := null;
    new.aviso_aceptado_por := null;
  elsif tg_op = 'INSERT' or new.aviso_version is distinct from old.aviso_version then
    -- Aceptación nueva (o de una versión nueva del aviso): ahora, y por quien está en sesión.
    new.aviso_aceptado_en := now();
    new.aviso_aceptado_por := coalesce(auth.uid(), new.aviso_aceptado_por);
  else
    -- Sin cambio de versión, la fecha y la persona no se tocan.
    new.aviso_aceptado_en := old.aviso_aceptado_en;
    new.aviso_aceptado_por := old.aviso_aceptado_por;
  end if;
  return new;
end $$;
revoke execute on function public.sellar_aviso_cliente() from public, anon, authenticated;

drop trigger if exists clientes_sellar_aviso on public.clientes;
create trigger clientes_sellar_aviso
  before insert or update on public.clientes
  for each row execute function public.sellar_aviso_cliente();

-- 2) Solicitudes ARCO ----------------------------------------------------------------------------------------------
create table if not exists public.solicitud_arco (
  id              uuid primary key default gen_random_uuid(),
  despacho_id     uuid not null default public.mi_despacho() references public.despacho (id),
  cliente_id      uuid references public.clientes (id) on delete set null,  -- el titular puede no ser un cliente
  titular         text not null check (length(trim(titular)) between 1 and 200),
  contacto        text check (contacto is null or length(contacto) <= 200),
  tipo            text not null check (tipo in ('acceso', 'rectificacion', 'cancelacion', 'oposicion')),
  descripcion     text not null check (length(trim(descripcion)) between 1 and 2000),
  recibida_el     date not null,
  fecha_limite    date not null check (fecha_limite >= recibida_el),
  estado          text not null default 'recibida' check (estado in ('recibida', 'en_proceso', 'procedente', 'improcedente')),
  resolucion      text check (resolucion is null or length(resolucion) <= 2000),
  respondida_el   date,
  registrada_por  uuid not null default auth.uid() references public.usuario (id),
  creada_en       timestamptz not null default now(),
  actualizada_en  timestamptz not null default now(),
  -- Resolver exige decir qué se resolvió y cuándo se respondió al titular.
  constraint solicitud_arco_resuelta_check check (
    estado not in ('procedente', 'improcedente')
    or (respondida_el is not null and length(trim(coalesce(resolucion, ''))) >= 5)
  )
);
create index if not exists solicitud_arco_despacho_idx on public.solicitud_arco (despacho_id, fecha_limite);

alter table public.solicitud_arco enable row level security;

drop policy if exists "administrador ve las solicitudes" on public.solicitud_arco;
create policy "administrador ve las solicitudes" on public.solicitud_arco
  for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin());

drop policy if exists "administrador registra solicitudes" on public.solicitud_arco;
create policy "administrador registra solicitudes" on public.solicitud_arco
  for insert to authenticated
  with check (
    despacho_id = public.mi_despacho() and public.es_admin() and registrada_por = auth.uid()
    and (cliente_id is null or public.cliente_es_mio(cliente_id))
  );

drop policy if exists "administrador actualiza solicitudes" on public.solicitud_arco;
create policy "administrador actualiza solicitudes" on public.solicitud_arco
  for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin())
  with check (
    despacho_id = public.mi_despacho() and public.es_admin()
    and (cliente_id is null or public.cliente_es_mio(cliente_id))
  );
-- Sin política de borrado: las solicitudes se conservan.
revoke delete, truncate on public.solicitud_arco from anon, authenticated;

-- Lo que identifica a la solicitud no cambia, y una solicitud resuelta ya no se edita.
create or replace function public.solicitud_arco_reglas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- La base suelta el vínculo al cliente cuando se eliminan sus datos (D5): eso sí se permite.
  if old.cliente_id is not null and new.cliente_id is null
     and (to_jsonb(new) - 'cliente_id') = (to_jsonb(old) - 'cliente_id') then
    return new;
  end if;
  if old.estado in ('procedente', 'improcedente') then
    raise exception 'La solicitud ya está resuelta: no se puede cambiar.' using errcode = 'AR001';
  end if;
  new.despacho_id := old.despacho_id;
  new.registrada_por := old.registrada_por;
  new.creada_en := old.creada_en;
  new.recibida_el := old.recibida_el;
  new.fecha_limite := old.fecha_limite;
  new.tipo := old.tipo;
  new.actualizada_en := now();
  return new;
end $$;
revoke execute on function public.solicitud_arco_reglas() from public, anon, authenticated;

drop trigger if exists solicitud_arco_reglas on public.solicitud_arco;
create trigger solicitud_arco_reglas
  before update on public.solicitud_arco
  for each row execute function public.solicitud_arco_reglas();

commit;

-- Comprobación (opcional, solo lectura):
-- Clientes sin aceptación registrada del aviso:
--   select razon_social, rfc from public.clientes where aviso_version is null;
-- Solicitudes ARCO abiertas, por fecha límite:
--   select titular, tipo, estado, recibida_el, fecha_limite from public.solicitud_arco
--   where estado in ('recibida', 'en_proceso') order by fecha_limite;
