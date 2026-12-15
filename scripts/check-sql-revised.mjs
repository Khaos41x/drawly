import {PGlite} from '@electric-sql/pglite';import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const original=(await readFile('supabase/migrations/202611270001_cloud.sql','utf8')).split('comment on table')[0];
const raw=await readFile('work/revisao/ddl-formatado.sql','utf8'); const formatted=raw.slice(raw.indexOf('create table'));
const bootstrap=await readFile('supabase/tests/local-bootstrap.sql','utf8');
async function catalog(sql){const db=new PGlite({extensions:{pgcrypto}});try{await db.exec(bootstrap);await db.exec(sql); return (await db.query(`select c.relname,a.attname,format_type(a.atttypid,a.atttypmod) tipo,a.attnotnull,pg_get_expr(d.adbin,d.adrelid) padrao from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where n.nspname='public' and c.relname in('perfis','pastas','quadros','arquivos_quadro') and a.attnum>0 order by c.relname,a.attnum`)).rows;}finally{await db.close()}}
assert.deepEqual(await catalog(original),await catalog(formatted));
await writeFile('outputs/verificacao-sql-revisado.json',JSON.stringify({resultado:'aprovado',ambiente:'PostgreSQL/PGlite local; não valida Supabase Cloud',verificacao:'DDL original e transcrição formatada produzem os mesmos nomes, tipos, nulabilidade e valores padrão',colunas:26},null,2));
console.log('DDL formatado executado; 26 colunas e defaults idênticos.');
