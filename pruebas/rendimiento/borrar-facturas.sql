-- M4. Borra los datos que creó pruebas/rendimiento/generar-facturas.sql (clientes con RFC CRG260101...).
-- SOLO PARA UNA BASE DE PRUEBAS. Los disparadores se apagan para que las protecciones de periodos cerrados,
-- retención y bitácora no detengan el borrado de datos que nunca fueron reales.

do $$
begin
  set local session_replication_role = replica;

  create temporary table carga_clientes on commit drop as
    select id from public.clientes where rfc like 'CRG260101%';
  create temporary table carga_facturas on commit drop as
    select id from public.factura where cliente_id in (select id from carga_clientes);

  delete from public.impuesto where concepto_id in (select id from public.concepto where factura_id in (select id from carga_facturas));
  delete from public.concepto where factura_id in (select id from carga_facturas);
  delete from public.factura where id in (select id from carga_facturas);
  delete from public.archivo where cliente_id in (select id from carga_clientes);
  delete from public.periodo where cliente_id in (select id from carga_clientes);
  delete from public.clientes where id in (select id from carga_clientes);
end $$;
