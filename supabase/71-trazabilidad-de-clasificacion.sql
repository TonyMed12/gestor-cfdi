-- B-22 (docs/clasificacion-por-reglas.md, sección 9.1): traza de cada decisión de clasificación. Al aprobar queda qué
-- propuso el motor (capa, confianza, motivo, alternativas) y qué categoría quedó. La escribe el servidor con la clave
-- de servicio; en la aprobación automática (script 56) la escribe un disparador.
--
-- Ejecutar después de 70-reglas-por-monto-y-uso.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.clasificacion_concepto (
  id                  uuid primary key default gen_random_uuid(),
  concepto_id         uuid not null references public.concepto (id) on delete cascade,
  capa                smallint check (capa between 0 and 7), -- nula: sin propuesta del motor
  confianza           smallint not null check (confianza between 0 and 100),
  motivo              text not null,
  dudoso              boolean not null default false,
  alternativas        jsonb not null default '[]'::jsonb,
  categoria_propuesta text,
  categoria_elegida   text not null,
  version_reglas      text not null,
  evaluada_en         timestamptz not null default now()
);

create index if not exists clasificacion_concepto_concepto on public.clasificacion_concepto (concepto_id, evaluada_en desc);

alter table public.clasificacion_concepto enable row level security;
revoke insert, update, delete on public.clasificacion_concepto from anon, authenticated;
grant select on public.clasificacion_concepto to authenticated;

drop policy if exists "ver" on public.clasificacion_concepto;
create policy "ver" on public.clasificacion_concepto for select to authenticated
  using (public.concepto_es_mio(concepto_id) and public.es_personal());

-- La aprobación automática solo usa la clave asignada a mano (capa 1) o la regla por emisor (capa 2).
create or replace function public.trazar_aprobacion_automatica() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.clasificacion_concepto
    (concepto_id, capa, confianza, motivo, categoria_propuesta, categoria_elegida, version_reglas)
  select k.id, x.capa,
         case x.capa when 1 then 100 else 95 end,
         case x.capa when 1 then 'Clave ' || k.clave_prod_serv || ': asignada a mano' else 'Regla por emisor' end,
         c.nombre, c.nombre, 'aprobacion-automatica'
    from public.concepto k
    join public.categoria c on c.id = k.categoria_id
    cross join lateral (
      select (case when exists (
        select 1 from public.clave_categoria cc
        join public.clientes cl on cl.id = new.cliente_id
        where cc.despacho_id = cl.despacho_id and cc.clave = k.clave_prod_serv and cc.categoria_id = k.categoria_id
      ) then 1 else 2 end)::smallint as capa
    ) x
   where k.factura_id = new.id;
  return new;
end $$;
revoke execute on function public.trazar_aprobacion_automatica() from public, anon, authenticated;

drop trigger if exists trazar_aprobacion_automatica on public.factura;
create trigger trazar_aprobacion_automatica
  after update of aprobada_automaticamente on public.factura
  for each row when (new.aprobada_automaticamente and not old.aprobada_automaticamente)
  execute function public.trazar_aprobacion_automatica();

commit;
