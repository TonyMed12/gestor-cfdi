-- Lista 69-B del SAT (F3, RF-24): contribuyentes con operaciones presuntamente inexistentes (artículo 69-B del CFF).
--
-- Qué hace:
-- 1) Crea la tabla lista_69b: RFC, nombre, situación (Presunto, Desvirtuado, Definitivo, Sentencia Favorable) y la
--    fecha de la lista ("Información actualizada al…" del archivo del SAT). Cada despacho guarda su propia copia:
--    así lo que importa un despacho no cambia lo que ve otro (RNF-08).
-- 2) Permisos: todo el personal del despacho la consulta (para el aviso en la factura); solo el administrador la
--    importa o la borra.
-- 3) reemplazar_lista_69b(fecha, filas): cambia la lista completa del despacho en un solo paso (o entra toda o no
--    entra nada). La llama la pantalla /configuracion con la sesión del administrador; corre con sus permisos (RLS).
-- El aviso en la factura es una invitación a revisar, no una acusación: lo redacta src/lib/lista-69b.ts.
--
-- Ejecutar después de 26-categorias-de-cliente.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.lista_69b (
  despacho_id  uuid not null references public.despacho (id) on delete cascade,
  rfc          varchar(13) not null,
  nombre       text not null,
  situacion    text not null,
  fecha_lista  date not null,  -- fecha de corte que publica el SAT en el archivo
  importada_en timestamptz not null default now(),
  primary key (despacho_id, rfc)
);

alter table public.lista_69b enable row level security;

drop policy if exists "ver" on public.lista_69b;
create policy "ver" on public.lista_69b for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());
drop policy if exists "crear" on public.lista_69b;
create policy "crear" on public.lista_69b for insert to authenticated
  with check (despacho_id = public.mi_despacho() and public.es_admin());
drop policy if exists "editar" on public.lista_69b;
create policy "editar" on public.lista_69b for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin())
  with check (despacho_id = public.mi_despacho());
drop policy if exists "borrar" on public.lista_69b;
create policy "borrar" on public.lista_69b for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin());

-- Reemplaza la lista del despacho de quien la llama. p_filas: [{"rfc": "...", "nombre": "...", "situacion": "..."}].
-- Corre con los permisos de quien la llama (security invoker): RLS solo deja al administrador y solo en su despacho.
create or replace function public.reemplazar_lista_69b(p_fecha date, p_filas jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_despacho uuid := public.mi_despacho();
  v_filas integer;
begin
  if v_despacho is null or not public.es_admin() then
    raise exception 'Solo el administrador puede importar la lista 69-B.' using errcode = 'LB001';
  end if;
  if p_fecha is null or jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then
    raise exception 'La lista 69-B llegó vacía o sin fecha.' using errcode = 'LB002';
  end if;

  delete from public.lista_69b where despacho_id = v_despacho;
  insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista)
  -- Si un RFC viene repetido en el archivo, se queda una sola fila.
  select distinct on (upper(trim(f ->> 'rfc')))
         v_despacho, upper(trim(f ->> 'rfc')), coalesce(nullif(trim(f ->> 'nombre'), ''), 'Sin nombre'),
         coalesce(nullif(trim(f ->> 'situacion'), ''), 'Sin situación'), p_fecha
  from jsonb_array_elements(p_filas) f
  where length(trim(coalesce(f ->> 'rfc', ''))) between 12 and 13
  order by upper(trim(f ->> 'rfc'));
  get diagnostics v_filas = row_count;
  return v_filas;
end $$;
revoke execute on function public.reemplazar_lista_69b(date, jsonb) from public, anon;
grant execute on function public.reemplazar_lista_69b(date, jsonb) to authenticated;

commit;

-- Comprobación (opcional, solo lectura): cuántos contribuyentes hay por situación y de qué fecha es la lista.
--   select fecha_lista, situacion, count(*) from public.lista_69b group by 1, 2 order by 1, 2;
