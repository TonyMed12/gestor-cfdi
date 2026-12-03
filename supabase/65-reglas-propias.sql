-- B-18 (CL-11): reglas de clasificación que agrega el despacho (por palabras, por clave y palabras o por prefijo de
-- clave). Las de fábrica siguen en la aplicación; estas se suman. La bandeja las recibe en p_reglas, sin cambios.
--
-- Ejecutar después de 64-uso-del-cfdi.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.regla_clasificacion (
  id           uuid primary key default gen_random_uuid(),
  despacho_id  uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  tipo         text not null check (tipo in ('palabra', 'concepto', 'prefijo')),
  patron       varchar(8) check (patron ~ '^([0-9]{2}){1,4}$'),
  palabras     text[] not null default '{}',
  excluye      text[] not null default '{}',
  categoria_id uuid not null references public.categoria (id) on delete cascade,
  activa       boolean not null default true,
  origen       text not null default 'contador' check (origen in ('contador', 'aprendida')),
  creada_por   uuid default auth.uid(),
  creada_en    timestamptz not null default now(),
  check ((tipo = 'palabra') = (patron is null)),
  check (tipo = 'prefijo' or cardinality(palabras) > 0),
  -- Las palabras van normalizadas (minúsculas y sin acentos): se usan dentro de una expresión regular.
  check (array_to_string(palabras || excluye, '') ~ '^[a-z ]*$')
);

create index if not exists regla_clasificacion_despacho on public.regla_clasificacion (despacho_id);

alter table public.regla_clasificacion enable row level security;
grant select, insert, update, delete on public.regla_clasificacion to authenticated;

drop policy if exists "ver" on public.regla_clasificacion;
create policy "ver" on public.regla_clasificacion for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());

drop policy if exists "crear" on public.regla_clasificacion;
create policy "crear" on public.regla_clasificacion for insert to authenticated
  with check (
    despacho_id = public.mi_despacho() and public.es_decisor()
    and exists (select 1 from public.categoria c
                where c.id = categoria_id and c.despacho_id = public.mi_despacho() and c.cliente_id is null)
  );

drop policy if exists "editar" on public.regla_clasificacion;
create policy "editar" on public.regla_clasificacion for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor())
  with check (
    despacho_id = public.mi_despacho()
    and exists (select 1 from public.categoria c
                where c.id = categoria_id and c.despacho_id = public.mi_despacho() and c.cliente_id is null)
  );

drop policy if exists "borrar" on public.regla_clasificacion;
create policy "borrar" on public.regla_clasificacion for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor());

commit;
