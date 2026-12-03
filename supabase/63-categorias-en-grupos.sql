-- B-17 (CL-10): categorías en grupos, con porcentaje deducible y marca de inversión. Propuesta por validar con el contador.
--
-- Qué hace:
--   1) Agrega a categoria: grupo, porcentaje_deducible (nulo: 100 o 0 según deducible_default) y es_inversion.
--   2) Agrupa las categorías iniciales y agrega a cada despacho las nuevas que no tenga (ni como propia de un cliente).
--      «Combustible, viáticos y transporte» se conserva para lo ya clasificado; las reglas usan ahora las separadas.
--
-- Ejecutar después de 62-clasificacion-dudosa.sql y antes de desplegar la aplicación. Se puede volver a ejecutar.

begin;

alter table public.categoria add column if not exists grupo text;
alter table public.categoria add column if not exists porcentaje_deducible numeric(5, 2);
alter table public.categoria add column if not exists es_inversion boolean not null default false;
alter table public.categoria drop constraint if exists categoria_porcentaje_valido;
alter table public.categoria add constraint categoria_porcentaje_valido
  check (porcentaje_deducible is null or porcentaje_deducible between 0 and 100);

update public.categoria c set grupo = v.grupo
  from (values
    ('Ventas de bienes', 'Ingresos'),
    ('Servicios prestados', 'Ingresos'),
    ('Otros ingresos', 'Ingresos'),
    ('Compras de mercancía o insumos', 'Costo de ventas'),
    ('Gastos de oficina y papelería', 'Gastos de operación'),
    ('Mantenimiento y reparaciones', 'Gastos de operación'),
    ('Servicios (luz, agua, internet, teléfono)', 'Servicios'),
    ('Renta de local o equipo', 'Servicios'),
    ('Honorarios y servicios profesionales', 'Profesionales'),
    ('Combustible, viáticos y transporte', 'Viáticos y transporte'),
    ('Comisiones bancarias', 'Finanzas'),
    ('Seguros', 'Finanzas'),
    ('Publicidad y marketing', 'Mercadotecnia'),
    ('Equipo de cómputo y software', 'Inversiones'),
    ('Sueldos y salarios', 'Personal'),
    ('Gastos no deducibles', 'Otros')
  ) as v(nombre, grupo)
 where c.nombre = v.nombre and c.cliente_id is null and c.grupo is null;

insert into public.categoria (despacho_id, nombre, deducible_default, grupo, porcentaje_deducible, es_inversion)
select d.id, v.nombre, v.deducible, v.grupo, v.porcentaje, v.inversion
from public.despacho d
cross join (values
  ('Combustible', true, 'Viáticos y transporte', 100, false),
  ('Viáticos y transporte', true, 'Viáticos y transporte', 100, false),
  ('Hospedaje', true, 'Viáticos y transporte', 100, false),
  ('Fletes y paquetería', true, 'Viáticos y transporte', 100, false),
  ('Alimentos y restaurantes', true, 'Alimentos', 8.5, false),
  ('Limpieza y mantenimiento de oficinas', true, 'Gastos de operación', 100, false),
  ('Herramientas y equipo menor', true, 'Gastos de operación', 100, false),
  ('Capacitación', true, 'Profesionales', 100, false),
  ('Seguridad y vigilancia', true, 'Seguridad', 100, false),
  ('Mobiliario y equipo', true, 'Inversiones', 100, true),
  ('Equipo de transporte', true, 'Inversiones', 100, true),
  ('Maquinaria y equipo', true, 'Inversiones', 100, true),
  ('Inversión en inmuebles', true, 'Inversiones', 100, true),
  ('Impuestos y derechos', true, 'Impuestos', 100, false),
  ('Donativos y cuotas', false, 'Otros', 0, false),
  ('Gastos médicos', false, 'Otros', 0, false)
) as v(nombre, deducible, grupo, porcentaje, inversion)
where not exists (
  select 1 from public.categoria c
  where c.despacho_id = d.id and lower(btrim(c.nombre)) = lower(v.nombre)
);

update public.categoria set es_inversion = true
 where cliente_id is null and nombre = 'Equipo de cómputo y software' and not es_inversion;

commit;
