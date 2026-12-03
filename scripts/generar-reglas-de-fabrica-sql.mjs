// CL-11: genera supabase/69-reglas-de-fabrica.sql con las reglas base por clave y los prefijos, a partir de las tablas
// del código. Uso: node --experimental-strip-types scripts/generar-reglas-de-fabrica-sql.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PREFIJOS } from "../src/lib/clasificacion/prefijos.ts";
import { REGLAS_BASE } from "../src/lib/reglas-base-claves.ts";

const texto = (v) => (v === null ? "null" : `'${v.replaceAll("'", "''")}'`);
const filas = [
  ...Object.entries(REGLAS_BASE).map(([patron, categoria]) => ["clave", patron, categoria]),
  ...Object.entries(PREFIJOS).map(([patron, categoria]) => ["prefijo", patron, categoria]),
].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

const sql = `-- B-18 (CL-11): las reglas de fábrica (por clave exacta y por prefijo de clave) pasan a la base. Son iguales para todos
-- los despachos y nadie las cambia desde la aplicación; cada despacho puede apagar las que no le sirvan.
-- Generado con scripts/generar-reglas-de-fabrica-sql.mjs: no editar a mano.
--
-- Ejecutar después de 68-subcategorias.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.regla_base (
  id        integer generated always as identity primary key,
  tipo      text not null check (tipo in ('clave', 'prefijo')),
  patron    varchar(8) not null check (patron ~ '^([0-9]{2}){1,4}$'),
  categoria text, -- nombre; nulo en un prefijo significa «sin sugerencia»
  unique (tipo, patron)
);

alter table public.regla_base enable row level security;
revoke all on public.regla_base from anon, authenticated;
grant select on public.regla_base to authenticated;
drop policy if exists "ver" on public.regla_base;
create policy "ver" on public.regla_base for select to authenticated using (public.es_personal()); -- no el portal

create table if not exists public.regla_base_apagada (
  despacho_id uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  regla_id    integer not null references public.regla_base (id) on delete cascade,
  primary key (despacho_id, regla_id)
);

alter table public.regla_base_apagada enable row level security;
grant select, insert, delete on public.regla_base_apagada to authenticated;
drop policy if exists "ver" on public.regla_base_apagada;
create policy "ver" on public.regla_base_apagada for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());
drop policy if exists "crear" on public.regla_base_apagada;
create policy "crear" on public.regla_base_apagada for insert to authenticated
  with check (despacho_id = public.mi_despacho() and public.es_decisor());
drop policy if exists "borrar" on public.regla_base_apagada;
create policy "borrar" on public.regla_base_apagada for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor());

create temporary table de_fabrica (tipo text, patron varchar(8), categoria text) on commit drop;
insert into de_fabrica (tipo, patron, categoria) values
${filas.map((f) => `  (${f.map(texto).join(", ")})`).join(",\n")};

insert into public.regla_base (tipo, patron, categoria)
select tipo, patron, categoria from de_fabrica
on conflict (tipo, patron) do update set categoria = excluded.categoria;

delete from public.regla_base r
 where not exists (select 1 from de_fabrica f where f.tipo = r.tipo and f.patron = r.patron);

commit;
`;
writeFileSync(fileURLToPath(new URL("../supabase/69-reglas-de-fabrica.sql", import.meta.url)), sql);
console.log(`${filas.length} reglas`);
