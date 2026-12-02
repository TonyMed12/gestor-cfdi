-- Complementos de pago y alerta de PPD sin complemento (C9, RF-10, RF-41).
--
-- Una factura con método de pago PPD (en parcialidades o diferido) se paga después, y cada pago llega en otro CFDI:
-- el complemento de pago (tipo P), que dice qué facturas paga (pago20:DoctoRelacionado). Hasta ahora ese dato no se
-- guardaba, así que no se podía avisar que a una PPD le falta su complemento.
--
-- Qué hace:
-- 1) Tabla pago_documento: un renglón por cada documento relacionado de un complemento de pago: el folio fiscal de la
--    factura que paga, la parcialidad, lo pagado y el saldo insoluto. factura_id es el complemento (el CFDI tipo P).
--    La llena la aplicación al leer el XML del complemento (src/lib/pagos.ts, src/lib/datos-pagos.ts).
-- 2) Vista ppd_sin_complemento: las facturas de ingreso con método PPD, no canceladas ni excluidas, que no tienen
--    ningún complemento de pago en el repositorio del mismo cliente. La relación es por folio fiscal, no por orden
--    de llegada: el aviso desaparece cuando llega el complemento, y tampoco aparece si el complemento llegó antes
--    que la factura. Un complemento cancelado ante el SAT no cuenta.
--
-- Permisos (como el resto, scripts 04 y 17): ve quien es del despacho de la factura; crean y borran solo
-- administrador y contador (para completar complementos ya guardados desde su XML); nadie edita. La lectura normal
-- la guarda el servidor con la clave de servicio. La vista usa security_invoker: aplica la RLS de quien consulta.
--
-- Complementos guardados antes de este script: no tienen renglones aquí, así que sus facturas PPD saldrían «sin
-- complemento». Se completan desde su XML guardado con el botón «Completar datos desde los XML» de la ficha del cliente.
--
-- Ejecutar después de 29-tipo-de-cambio.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.pago_documento (
  id                 uuid primary key default gen_random_uuid(),
  factura_id         uuid not null references public.factura (id) on delete cascade, -- el complemento de pago
  orden              integer not null,          -- posición del documento dentro del complemento
  uuid_documento     varchar(36) not null,      -- folio fiscal de la factura pagada, en mayúsculas
  fecha_pago         timestamptz,
  forma_pago         varchar(2),
  moneda_pago        varchar(3),
  num_parcialidad    integer,
  moneda_dr          varchar(3),
  imp_saldo_ant      numeric(18,6),
  imp_pagado         numeric(18,6),
  imp_saldo_insoluto numeric(18,6),
  unique (factura_id, orden)
);
create index if not exists pago_documento_uuid on public.pago_documento (uuid_documento);

alter table public.pago_documento enable row level security;
drop policy if exists "ver" on public.pago_documento;
create policy "ver" on public.pago_documento for select to authenticated
  using (public.factura_es_mia(factura_id) and public.es_personal());
drop policy if exists "crear" on public.pago_documento;
create policy "crear" on public.pago_documento for insert to authenticated
  with check (public.factura_es_mia(factura_id) and public.es_decisor());
drop policy if exists "borrar" on public.pago_documento;
create policy "borrar" on public.pago_documento for delete to authenticated
  using (public.factura_es_mia(factura_id) and public.es_decisor());
revoke all on public.pago_documento from anon;

-- Facturas PPD sin complemento de pago. Misma regla que esperaComplemento (src/lib/pagos.ts).
create or replace view public.ppd_sin_complemento with (security_invoker = true) as
select f.id as factura_id, f.cliente_id, f.periodo_id, f.uuid_fiscal, f.relacion,
       f.rfc_emisor, f.nombre_emisor, f.rfc_receptor, f.nombre_receptor,
       f.emitido_en, f.total, f.moneda, f.estado_revision
from public.factura f
where f.metodo_pago = 'PPD'
  and f.tipo_comprobante = 'I'
  and f.estado_revision <> 'excluido'
  and f.estado_sat is distinct from 'cancelada'
  and not exists (
    select 1
    from public.pago_documento d
    join public.factura p on p.id = d.factura_id
    where d.uuid_documento = upper(f.uuid_fiscal)
      and p.cliente_id = f.cliente_id
      and p.estado_sat is distinct from 'cancelada'
  );

revoke all on public.ppd_sin_complemento from anon;
grant select on public.ppd_sin_complemento to authenticated;

commit;

-- Comprobación (opcional, solo lectura):
-- Facturas PPD sin complemento, por cliente:
--   select c.razon_social, count(*) from public.ppd_sin_complemento s join public.clientes c on c.id = s.cliente_id
--   group by c.razon_social order by 2 desc;
-- Complementos de pago guardados sin sus documentos (falta completarlos desde el XML):
--   select f.uuid_fiscal from public.factura f
--   where f.tipo_comprobante = 'P' and f.fuente = 'xml'
--     and not exists (select 1 from public.pago_documento d where d.factura_id = f.id);
