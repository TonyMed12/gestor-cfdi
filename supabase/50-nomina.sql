-- T24 (RF-10): datos del complemento de nómina 1.2. Ejecutar después de 49-editar-y-eliminar-categorias.sql.
-- Se puede repetir. Los permisos son los de pago_documento (script 30).

begin;

create table if not exists public.nomina (
  factura_id         uuid primary key references public.factura (id) on delete cascade,
  tipo_nomina        text,
  fecha_pago         date not null,
  fecha_inicial      date not null,
  fecha_final        date not null,
  dias_pagados       numeric(10,3) not null,
  total_percepciones numeric(18,6),
  total_deducciones  numeric(18,6),
  total_otros_pagos  numeric(18,6),
  rfc_receptor       text,
  nombre_receptor    text,
  curp               text,
  num_empleado       text,
  puesto             text
);

alter table public.nomina enable row level security;
drop policy if exists "ver" on public.nomina;
create policy "ver" on public.nomina for select to authenticated
  using (public.factura_es_mia(factura_id) and public.es_personal());
drop policy if exists "crear" on public.nomina;
create policy "crear" on public.nomina for insert to authenticated
  with check (public.factura_es_mia(factura_id) and public.es_decisor());
drop policy if exists "borrar" on public.nomina;
create policy "borrar" on public.nomina for delete to authenticated
  using (public.factura_es_mia(factura_id) and public.es_decisor());
revoke all on public.nomina from anon;

commit;
