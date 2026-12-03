-- B-21 (CL-11): reglas por monto (gasto o inversión según un umbral del despacho, sección 4.7) y reglas por uso del
-- CFDI que cambian o apagan las que trae el sistema (sección 9.3). La bandeja ya recibe los usos en p_reglas.
-- No trae ningún umbral: cada despacho captura el suyo.
--
-- Ejecutar después de 69-reglas-de-fabrica.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.regla_monto (
  id                  uuid primary key default gen_random_uuid(),
  despacho_id         uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  categoria_origen_id uuid not null references public.categoria (id) on delete cascade,
  condicion           text not null check (condicion in ('menor', 'desde')),
  monto               numeric(14,2) not null check (monto > 0),
  categoria_id        uuid not null references public.categoria (id) on delete cascade,
  activa              boolean not null default true,
  creada_por          uuid default auth.uid(),
  creada_en           timestamptz not null default now(),
  check (categoria_id <> categoria_origen_id),
  unique (despacho_id, categoria_origen_id, condicion)
);

-- categoria_id nulo: ese uso no sugiere ninguna categoría. Sin fila vale la regla del sistema.
create table if not exists public.regla_uso (
  despacho_id  uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  uso          text not null check (uso ~ '^(G0[1-3]|I0[1-8])$'),
  categoria_id uuid references public.categoria (id) on delete cascade,
  creada_por   uuid default auth.uid(),
  creada_en    timestamptz not null default now(),
  primary key (despacho_id, uso)
);

alter table public.regla_monto enable row level security;
alter table public.regla_uso enable row level security;
grant select, insert, update, delete on public.regla_monto, public.regla_uso to authenticated;

drop policy if exists "ver" on public.regla_monto;
create policy "ver" on public.regla_monto for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());

drop policy if exists "crear" on public.regla_monto;
create policy "crear" on public.regla_monto for insert to authenticated
  with check (
    despacho_id = public.mi_despacho() and public.es_decisor()
    and (select count(*) from public.categoria c
         where c.id in (categoria_origen_id, categoria_id)
           and c.despacho_id = public.mi_despacho() and c.cliente_id is null) = 2
  );

drop policy if exists "editar" on public.regla_monto;
create policy "editar" on public.regla_monto for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor())
  with check (
    despacho_id = public.mi_despacho()
    and (select count(*) from public.categoria c
         where c.id in (categoria_origen_id, categoria_id)
           and c.despacho_id = public.mi_despacho() and c.cliente_id is null) = 2
  );

drop policy if exists "borrar" on public.regla_monto;
create policy "borrar" on public.regla_monto for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor());

drop policy if exists "ver" on public.regla_uso;
create policy "ver" on public.regla_uso for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());

drop policy if exists "crear" on public.regla_uso;
create policy "crear" on public.regla_uso for insert to authenticated
  with check (
    despacho_id = public.mi_despacho() and public.es_decisor()
    and (categoria_id is null or exists (
      select 1 from public.categoria c
      where c.id = categoria_id and c.despacho_id = public.mi_despacho() and c.cliente_id is null))
  );

drop policy if exists "editar" on public.regla_uso;
create policy "editar" on public.regla_uso for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor())
  with check (
    despacho_id = public.mi_despacho()
    and (categoria_id is null or exists (
      select 1 from public.categoria c
      where c.id = categoria_id and c.despacho_id = public.mi_despacho() and c.cliente_id is null))
  );

drop policy if exists "borrar" on public.regla_uso;
create policy "borrar" on public.regla_uso for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor());

commit;
