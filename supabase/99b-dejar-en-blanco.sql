-- NO VOLVER A USAR: vació categorías y usuarios por el CASCADE. Para limpiar usar 99c-limpiar-datos-sin-borrar-base.sql.
-- DEJAR EN BLANCO: borra clientes y todo lo que cuelga de ellos (facturas, archivos, periodos, reglas aprendidas,
-- historiales y la bitácora). Conserva despacho, catálogos y reglas base (NO usuarios ni categorías, ver abajo).
-- OJO: el CASCADE también vacía las tablas que apuntan a clientes aunque sean del despacho: usuario (por usuario.cliente_id),
-- categoria y regla. Después hay que volver a crear el usuario administrador y correr 10, 58 y 63 (categorías).
-- IRREVERSIBLE. Solo para una base de pruebas. Ejecutar en el SQL Editor de Supabase (corre como propietario).
-- La bitácora es inmutable por diseño (script 24); aquí se apagan sus triggers SOLO durante esta limpieza y se reactivan.
-- El bucket de Storage "facturas" no se limpia por SQL: vaciarlo a mano en Storage > facturas.

begin;

alter table public.bitacora disable trigger user;

-- TRUNCATE ... CASCADE vacía también toda tabla con llave foránea hacia estas (facturas, conceptos, impuestos,
-- sugerencias, archivos, periodos, reglas por cliente, historiales, bitácora, usuario_cliente…).
truncate table public.clientes, public.bitacora restart identity cascade;

alter table public.bitacora enable trigger user;

commit;

-- Comprobación: todo debe dar 0.
select (select count(*) from public.clientes) as clientes,
       (select count(*) from public.factura) as facturas,
       (select count(*) from public.archivo) as archivos,
       (select count(*) from public.bitacora) as bitacora,
       (select count(*) from public.usuario) as usuarios,
       (select count(*) from public.categoria) as categorias;
