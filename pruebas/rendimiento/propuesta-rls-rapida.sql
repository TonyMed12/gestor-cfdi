-- M4. PROPUESTA, NO APLICADA: políticas de lectura que no llaman una función por cada fila.
--
-- No está en supabase/ a propósito: cambia políticas de seguridad (G1) y debe revisarla quien lleva el aislamiento
-- antes de volverse un script numerado. listados.mjs la aplica con --rls solo para medir su efecto.
--
-- El problema (docs/48-carga-listados.md): las políticas "ver" llaman cliente_es_mio(cliente_id) y es_personal()
-- en CADA fila. Con 100 mil facturas, un listado que no filtra por cliente ejecuta esas funciones 100 mil veces.
--
-- La propuesta no cambia quién ve qué; cambia cómo se calcula:
--   - mis_clientes(): los clientes del usuario, calculados UNA vez por consulta con el mismo cliente_es_mio().
--   - cliente_es_mio(cliente_id)        ->  cliente_id in (select public.mis_clientes())
--   - es_personal() / mi_despacho()     ->  (select public.es_personal()) / (select public.mi_despacho())
--   - factura_es_mia(factura_id)        ->  existe la factura y su cliente está en mis_clientes()
--   - concepto_es_mio(concepto_id)      ->  existe el concepto, su factura y su cliente está en mis_clientes()
-- Reescribe el texto de las políticas de LECTURA (select) que existan en ese momento en factura, archivo, periodo,
-- concepto e impuesto; las de crear, editar y borrar no se tocan.

create or replace function public.mis_clientes() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.clientes c where public.cliente_es_mio(c.id)
$$;
revoke execute on function public.mis_clientes() from public, anon;
grant execute on function public.mis_clientes() to authenticated;

do $$
declare
  p record;
  v_nueva text;
begin
  for p in
    select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and cmd = 'SELECT' and qual is not null
      and tablename in ('factura', 'archivo', 'periodo', 'concepto', 'impuesto')
  loop
    v_nueva := p.qual;
    v_nueva := replace(v_nueva, 'cliente_es_mio(cliente_id)', '(cliente_id in (select public.mis_clientes()))');
    v_nueva := replace(v_nueva, 'factura_es_mia(factura_id)',
      format('(exists (select 1 from public.factura f_rls where f_rls.id = %I.factura_id and f_rls.cliente_id in (select public.mis_clientes())))', p.tablename));
    v_nueva := replace(v_nueva, 'concepto_es_mio(concepto_id)',
      format('(exists (select 1 from public.concepto c_rls join public.factura f_rls on f_rls.id = c_rls.factura_id where c_rls.id = %I.concepto_id and f_rls.cliente_id in (select public.mis_clientes())))', p.tablename));
    v_nueva := replace(v_nueva, 'es_personal()', '(select public.es_personal())');
    v_nueva := replace(v_nueva, 'mi_despacho()', '(select public.mi_despacho())');
    if v_nueva <> p.qual then
      execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, v_nueva);
    end if;
  end loop;
end $$;
