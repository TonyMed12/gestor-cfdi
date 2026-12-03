-- B-25: tres correcciones.
--   1) El descuento de cada concepto del CFDI se guarda, para que el resumen lo reste de los importes. Las facturas
--      guardadas antes de este script quedan con descuento 0.
--   2) Tope diario del arrendamiento de automóviles, junto al de la inversión (script 72). Sin valores de fábrica.
--   3) Las políticas de lectura quedan como en los scripts 04 y 33, con es_personal().
--
-- Ejecutar después de 72-tope-de-automoviles.sql. Se puede volver a ejecutar sin problema. Si se vuelve a ejecutar
-- 31, hay que ejecutar otra vez este.

begin;

alter table public.concepto add column if not exists descuento numeric(14,2) not null default 0 check (descuento >= 0);
create or replace function public.guardar_factura(p_archivo uuid, p_factura jsonb, p_conceptos jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_factura  uuid;
  v_concepto uuid;
  v_motivo   text := p_factura->>'motivo_exclusion';
  c jsonb;
  i jsonb;
begin
  perform 1 from public.archivo
  where id = p_archivo and tipo in ('xml', 'pdf', 'imagen') and estado = 'leyendo'
  for update;
  if not found then
    raise exception 'El archivo no existe o no está en lectura';
  end if;

  insert into public.factura (
    archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion,
    rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor,
    uso_cfdi, forma_pago, metodo_pago, subtotal, total, moneda,
    estado_revision, motivo_exclusion, emitido_en, timbrado_en, fuente)
  select a.id, a.cliente_id, p_factura->>'uuid_fiscal', p_factura->>'tipo_comprobante',
         (p_factura->>'relacion')::public.relacion_factura,
         p_factura->>'rfc_emisor', p_factura->>'nombre_emisor',
         p_factura->>'rfc_receptor', p_factura->>'nombre_receptor',
         p_factura->>'uso_cfdi', p_factura->>'forma_pago', p_factura->>'metodo_pago',
         (p_factura->>'subtotal')::numeric, (p_factura->>'total')::numeric, p_factura->>'moneda',
         case when v_motivo is not null then 'excluido'
              when a.tipo <> 'xml' and p_factura->>'estado_revision' = 'por_confirmar' then 'por_confirmar'
              else 'por_revisar' end::public.estado_revision,
         v_motivo,
         (p_factura->>'emitido_en')::timestamptz, (p_factura->>'timbrado_en')::timestamptz,
         case when a.tipo = 'xml' then 'xml' else 'pdf' end
  from public.archivo a
  where a.id = p_archivo
  returning id into v_factura;

  for c in select * from jsonb_array_elements(p_conceptos) loop
    insert into public.concepto (factura_id, clave_prod_serv, descripcion, cantidad, unidad, importe, descuento, objeto_impuesto)
    values (v_factura, c->>'clave_prod_serv', c->>'descripcion', (c->>'cantidad')::numeric,
            c->>'unidad', (c->>'importe')::numeric, coalesce((c->>'descuento')::numeric, 0), c->>'objeto_impuesto')
    returning id into v_concepto;

    for i in select * from jsonb_array_elements(coalesce(c->'impuestos', '[]'::jsonb)) loop
      insert into public.impuesto (concepto_id, tipo, impuesto, tasa, importe)
      values (v_concepto, (i->>'tipo')::public.tipo_impuesto, i->>'impuesto',
              (i->>'tasa')::numeric, (i->>'importe')::numeric);
    end loop;
  end loop;

  update public.archivo
  set estado = case when v_motivo is null then 'por_revisar' else 'error' end::public.estado_archivo,
      motivo_error = v_motivo
  where id = p_archivo;

  return v_factura;
end $$;

revoke execute on function public.guardar_factura(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_factura(uuid, jsonb, jsonb) to service_role;

alter table public.tope_automovil add column if not exists renta_diaria numeric(14,2) check (renta_diaria > 0);
alter table public.tope_automovil drop constraint if exists tope_automovil_check;
alter table public.tope_automovil drop constraint if exists tope_automovil_vigencia;
alter table public.tope_automovil add constraint tope_automovil_vigencia
  check ((monto is null and renta_diaria is null) = (desde is null));

drop policy if exists "ver" on public.categoria;
create policy "ver" on public.categoria for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());
drop policy if exists "ver" on public.factura;
create policy "ver" on public.factura for select to authenticated
  using (public.cliente_es_mio(cliente_id) and public.es_personal());
drop policy if exists "ver" on public.periodo;
create policy "ver" on public.periodo for select to authenticated
  using (public.cliente_es_mio(cliente_id) and public.es_personal());
drop policy if exists "ver" on public.regla;
create policy "ver" on public.regla for select to authenticated
  using (public.cliente_es_mio(cliente_id) and public.es_personal());
drop policy if exists "ver" on public.concepto;
create policy "ver" on public.concepto for select to authenticated
  using (public.factura_es_mia(factura_id) and public.es_personal());
drop policy if exists "ver" on public.impuesto;
create policy "ver" on public.impuesto for select to authenticated
  using (public.concepto_es_mio(concepto_id) and public.es_personal());
drop policy if exists "ver" on public.sugerencia;
create policy "ver" on public.sugerencia for select to authenticated
  using (public.factura_es_mia(factura_id) and public.es_personal());

commit;
