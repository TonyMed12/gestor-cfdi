-- 52. O-08: completa el estado ante el SAT de las facturas que quedaron excluidas como «Cancelada ante el SAT»
-- sin ese dato. Repetible sin error: solo toca las que no lo tienen. Ejecutar en el editor SQL de Supabase.
update public.factura
set estado_sat = 'cancelada'
where estado_sat is null and motivo_exclusion = 'Cancelada ante el SAT';

-- Comprobación (opcional, solo lectura): debe devolver 0.
--   select count(*) from public.factura where estado_sat is null and motivo_exclusion = 'Cancelada ante el SAT';
