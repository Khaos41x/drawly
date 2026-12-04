import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const sha = (s) => createHash('sha256').update(s).digest('hex');
const manifest = JSON.parse(await readFile('outputs/consistencia-documentacao.json','utf8'));
const raw = await readFile(manifest.catalog);
const catalog = JSON.parse(raw);
assert.equal(sha(raw),manifest.catalogSha256,'Regenerar documentação: catálogo mudou');
const expected = ['arquivos_quadro','convites_quadro','participantes_quadro','pastas','perfis','quadros'];
assert.deepEqual(catalog.tables.map(t=>t.name).sort(),expected);
for (const migration of manifest.migrations) {
  assert.equal(sha(await readFile(`supabase/migrations/${migration.name}`)),migration.sha256,`Migration divergente: ${migration.name}`);
}
const ddl=(await Promise.all((await readdir('supabase/migrations')).filter(n=>n.endsWith('.sql')).sort().map(n=>readFile(`supabase/migrations/${n}`,'utf8')))).join('\n\n');
const normalize=(s)=>s.replace(/\r\n/g,'\n');
assert(normalize(await readFile('outputs/modelo-fisico.sql','utf8'))===normalize(ddl),'Modelo físico diverge das migrations');
const dictionary=await readFile('docs/dicionario-dados.md','utf8');
for (const t of catalog.tables) {
  assert(t.rls,`${t.name} precisa de RLS`);
  assert(dictionary.includes(`## ${t.name}`));
  for (const c of t.columns) {assert(c.description,`Descrição ausente ${t.name}.${c.name}`); assert(dictionary.includes(`| ${c.name} | ${c.type} |`));}
}
const derProof=await readFile('outputs/der-logico-colaboracao-verificacao.txt','utf8');
assert(derProof.includes(`SHA-256 catálogo: ${sha(raw)}`),'Regenerar DER: catálogo mudou');
const result={executedAt:new Date().toISOString(),environment:catalog.source.environment,passed:true,tables:catalog.tables.length,columns:manifest.columns,checks:['catalog/document manifest hash','migration hashes','physical SQL equality','dictionary columns/types/descriptions','RLS enabled','native brModelo round-trip catalog hash']};
await writeFile('outputs/verificacao-consistencia.json',JSON.stringify(result,null,2)+'\n');
console.log('Consistência aprovada: catálogo aplicado, migrations, SQL, dicionário e origem do DER.');
