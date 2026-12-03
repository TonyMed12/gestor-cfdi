-- B-19 (CL-12): reglas por emisor sugeridas por el historial. Una regla aceptada desde una sugerencia queda como
-- «aprendida» hasta que se confirma; si se corrige en dos facturas, se desactiva y queda anotada para avisar.
--
-- Ejecutar después de 65-reglas-propias.sql. Se puede volver a ejecutar sin problema.

begin;

alter table public.regla_emisor
  add column if not exists origen text not null default 'contador' check (origen in ('contador', 'aprendida')),
  add column if not exists correcciones integer not null default 0,
  add column if not exists ultima_corregida uuid;

-- Sugerencias que se ignoraron y reglas aprendidas que se desactivaron: no se vuelven a sugerir.
create table if not exists public.regla_emisor_descartada (
  despacho_id  uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  rfc          varchar(13) not null,
  categoria_id uuid not null references public.categoria (id) on delete cascade,
  motivo       text not null check (motivo in ('ignorada', 'desactivada')),
  fecha        timestamptz not null default now(),
  primary key (despacho_id, rfc, categoria_id)
);

alter table public.regla_emisor_descartada enable row level security;
grant select, insert, update, delete on public.regla_emisor_descartada to authenticated;

drop policy if exists "ver" on public.regla_emisor_descartada;
create policy "ver" on public.regla_emisor_descartada for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());

drop policy if exists "crear" on public.regla_emisor_descartada;
create policy "crear" on public.regla_emisor_descartada for insert to authenticated
  with check (
    despacho_id = public.mi_despacho() and public.es_decisor()
    and exists (select 1 from public.categoria c where c.id = categoria_id and c.despacho_id = public.mi_despacho())
  );

drop policy if exists "editar" on public.regla_emisor_descartada;
create policy "editar" on public.regla_emisor_descartada for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor())
  with check (
    despacho_id = public.mi_despacho()
    and exists (select 1 from public.categoria c where c.id = categoria_id and c.despacho_id = public.mi_despacho())
  );

drop policy if exists "borrar" on public.regla_emisor_descartada;
create policy "borrar" on public.regla_emisor_descartada for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor());

-- Cada corrección del contador queda en clasificacion_historial: ahí se cuenta contra la regla aprendida del emisor.
-- Varios conceptos de la misma factura cuentan como una sola corrección.
create or replace function public.contar_correccion_de_regla() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_factura uuid;
  v_regla   record;
begin
  select fa.id as factura_id, re.despacho_id, re.rfc, re.categoria_id, re.correcciones, re.ultima_corregida
    into v_regla
    from public.concepto c
    join public.factura fa on fa.id = c.factura_id and fa.relacion::text = 'recibida'
    join public.clientes cl on cl.id = fa.cliente_id
    join public.regla_emisor re on re.despacho_id = cl.despacho_id and re.rfc = fa.rfc_emisor and re.origen = 'aprendida'
    join public.categoria ca on ca.id = re.categoria_id and ca.nombre <> new.categoria_nueva
   where c.id = new.concepto_id;
  if not found or v_regla.ultima_corregida is not distinct from v_regla.factura_id then
    return new;
  end if;
  v_factura := v_regla.factura_id;
  if v_regla.correcciones + 1 >= 2 then
    insert into public.regla_emisor_descartada (despacho_id, rfc, categoria_id, motivo)
    values (v_regla.despacho_id, v_regla.rfc, v_regla.categoria_id, 'desactivada')
    on conflict (despacho_id, rfc, categoria_id) do update set motivo = 'desactivada', fecha = now();
    delete from public.regla_emisor where despacho_id = v_regla.despacho_id and rfc = v_regla.rfc;
  else
    update public.regla_emisor set correcciones = correcciones + 1, ultima_corregida = v_factura
     where despacho_id = v_regla.despacho_id and rfc = v_regla.rfc;
  end if;
  return new;
end;
$$;

revoke all on function public.contar_correccion_de_regla() from public, anon, authenticated;

drop trigger if exists contar_correccion_de_regla on public.clasificacion_historial;
create trigger contar_correccion_de_regla after insert on public.clasificacion_historial
  for each row execute function public.contar_correccion_de_regla();

commit;
