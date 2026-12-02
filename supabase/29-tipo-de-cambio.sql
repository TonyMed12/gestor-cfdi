-- Tipo de cambio por factura (L7, RNF-19): una factura en otra moneda se suma al resumen convertida a pesos con el
-- tipo de cambio de su fecha. Antes quedaba fuera del resumen («En USD: falta el tipo de cambio»).
--
-- Qué hace:
-- 1) factura.tipo_cambio: pesos por una unidad de la moneda de la factura. Viene del atributo TipoCambio del XML
--    (la aplicación lo guarda al leer la factura) o lo captura el contador en la revisión. Vacío en facturas en pesos
--    y en las que no lo traen; una factura en otra moneda sin tipo de cambio sigue fuera del resumen, con su motivo.
-- 2) factura.tipo_cambio_origen: 'xml' (leído del CFDI) o 'manual' (capturado por el contador; queda en la bitácora).
-- 3) Periodo cerrado (D4, RN-07): el tipo de cambio cambia las cifras del resumen. En una factura aprobada de un
--    periodo cerrado solo se puede cambiar con un motivo reciente en la bitácora, igual que el resto de los cambios
--    del script 22. Es un disparador aparte para no reemplazar la función de ese script.
--
-- Facturas guardadas antes de este script: quedan con tipo_cambio vacío. Se rellenan desde su XML guardado con el
-- botón «Completar datos desde los XML» de la ficha del cliente, o a mano en la revisión de cada factura.
--
-- Ejecutar después de 22-cierre-de-periodo.sql (usa sus funciones). Se puede volver a ejecutar sin problema.
-- Error que devuelve (la aplicación lo traduce): PC001 cambio en periodo cerrado sin motivo.

begin;

alter table public.factura add column if not exists tipo_cambio numeric(18,6);
alter table public.factura add column if not exists tipo_cambio_origen varchar(6);

alter table public.factura drop constraint if exists factura_tipo_cambio_positivo;
alter table public.factura add constraint factura_tipo_cambio_positivo
  check (tipo_cambio is null or tipo_cambio > 0);
alter table public.factura drop constraint if exists factura_tipo_cambio_origen_valido;
alter table public.factura add constraint factura_tipo_cambio_origen_valido
  check (tipo_cambio_origen is null or tipo_cambio_origen in ('xml', 'manual'));

-- El tipo de cambio de una factura aprobada de un periodo cerrado no cambia sin motivo.
create or replace function public.proteger_tipo_cambio_periodo_cerrado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tipo_cambio is distinct from old.tipo_cambio
     and old.estado_revision = 'clasificado'
     and public.periodo_esta_cerrado(old.periodo_id)
     and not public.hay_motivo_periodo_cerrado(old.id) then
    raise exception 'La factura es de un periodo cerrado: el cambio necesita un motivo en la bitácora.'
      using errcode = 'PC001';
  end if;
  return new;
end $$;
revoke execute on function public.proteger_tipo_cambio_periodo_cerrado() from public, anon, authenticated;

drop trigger if exists factura_proteger_tipo_cambio on public.factura;
create trigger factura_proteger_tipo_cambio
  before update of tipo_cambio on public.factura
  for each row execute function public.proteger_tipo_cambio_periodo_cerrado();

commit;

-- Comprobación (opcional, solo lectura):
-- Facturas en otra moneda que siguen sin tipo de cambio (fuera del resumen hasta que se complete):
--   select c.razon_social, f.uuid_fiscal, f.moneda, f.total, f.emitido_en
--   from public.factura f join public.clientes c on c.id = f.cliente_id
--   where f.moneda not in ('MXN', 'XXX') and f.tipo_cambio is null order by f.emitido_en;
-- Tipos de cambio capturados a mano:
--   select uuid_fiscal, moneda, tipo_cambio from public.factura where tipo_cambio_origen = 'manual';
