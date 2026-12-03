-- B-17 (CL-10): subcategorías. Una categoría puede colgar de otra (un solo nivel) y, si no trae lo suyo, hereda al
-- crearse el grupo, el porcentaje deducible y la marca de inversión de la categoría de la que cuelga.
--
-- Ejecutar después de 67-emisores-conocidos-y-regimen.sql. Se puede volver a ejecutar sin problema.

begin;

alter table public.categoria add column if not exists padre_id uuid references public.categoria (id) on delete set null;
create index if not exists categoria_padre on public.categoria (padre_id) where padre_id is not null;

create or replace function public.revisar_subcategoria() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_padre public.categoria;
begin
  if new.padre_id is null then
    return new;
  end if;
  select * into v_padre from public.categoria c where c.id = new.padre_id;
  -- La de arriba es del mismo despacho, no es a su vez subcategoría y, si es propia de un cliente, solo sirve para él.
  if v_padre.id is null or v_padre.id = new.id or v_padre.despacho_id <> new.despacho_id
     or v_padre.padre_id is not null
     or (v_padre.cliente_id is not null and v_padre.cliente_id is distinct from new.cliente_id)
     or exists (select 1 from public.categoria h where h.padre_id = new.id) then
    raise exception 'Esa categoría no puede tener a esta como subcategoría' using errcode = 'CT002';
  end if;
  if tg_op = 'INSERT' or new.padre_id is distinct from old.padre_id then
    new.grupo := coalesce(new.grupo, v_padre.grupo, v_padre.nombre);
    new.porcentaje_deducible := coalesce(new.porcentaje_deducible, v_padre.porcentaje_deducible);
    new.es_inversion := new.es_inversion or v_padre.es_inversion;
  end if;
  return new;
end;
$$;

revoke all on function public.revisar_subcategoria() from public, anon, authenticated;

drop trigger if exists revisar_subcategoria on public.categoria;
create trigger revisar_subcategoria before insert or update of padre_id on public.categoria
  for each row execute function public.revisar_subcategoria();

commit;
