import { PGlite } from '@electric-sql/pglite';import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// PostgreSQL real em WASM; Auth/Storage são apenas contratos SQL substitutos.
// Não prova autenticação HTTP, armazenamento de bytes ou permissões do serviço.
const db=new PGlite({extensions:{pgcrypto}});
const A='10000000-0000-4000-8000-000000000001';
const B='10000000-0000-4000-8000-000000000002';
const Q='20000000-0000-4000-8000-000000000001';
const QB='20000000-0000-4000-8000-000000000002';
const op=()=>crypto.randomUUID();
const results=[];
const sql=(s,p=[])=>db.query(s,p);
const row=async(s,p=[])=> (await sql(s,p)).rows[0];
async function asUser(id,role='authenticated') {
  await db.exec('reset role');
  await sql("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);
  await db.exec(`set role ${role}`);
}
async function expectError(s,p,code) {
  try { await sql(s,p); } catch(e) { assert.equal(e.code,code,e.message); return; }
  assert.fail(`Expected SQLSTATE ${code}`);
}
async function test(name,fn) {
  await fn(); results.push({name,status:'passed'}); console.log(`PASS ${name}`);
}

try {
  await db.exec(await readFile('supabase/tests/local-bootstrap.sql','utf8'));
  const migrationFiles=(await readdir('supabase/migrations')).filter(n=>n.endsWith('.sql')).sort();
  const migrations=[];
  for(const name of migrationFiles) {
    const source=await readFile(`supabase/migrations/${name}`,'utf8');
    await db.exec(source); migrations.push({name,sha256:createHash('sha256').update(source).digest('hex')});
  }
  await sql("insert into auth.users(id,raw_user_meta_data) values($1,'{\"full_name\":\"Ana Teste\"}'),($2,'{}')",[A,B]);
  let folderA,folderB;
  await test('Trigger Auth provisiona perfis e fallback válido',async()=>{
    const r=await sql('select * from public.perfis order by id');
    assert.equal(r.rows.length,2); assert.equal(r.rows[0].nome_exibicao,'Ana Teste');
    assert.ok(r.rows[1].nome_exibicao.startsWith('Usuário '));
  });
  await asUser(A);
  await test('RLS permite somente perfil próprio',async()=>{
    const r=await sql('select * from public.perfis'); assert.equal(r.rows.length,1); assert.equal(r.rows[0].id,A);
  });
  await test('Perfil atualiza somente nome via RPC',async()=>{
    const r=await row("select * from public.atualizar_perfil(' Ana Atualizada ')");
    assert.equal(r.nome_exibicao,'Ana Atualizada');
    await expectError("update public.perfis set nome_exibicao='Ataque'",[],'42501');
  });
  await test('Pasta trim/unique case insensitive',async()=>{
    folderA=(await row("select * from public.criar_pasta(' Estudos ')")).id;
    await expectError("select public.criar_pasta('estudos')",[],'23505');
    await expectError("select public.criar_pasta(' ')",[],'23514');
  });
  await asUser(B);
  folderB=(await row("select * from public.criar_pasta('Estudos')")).id;
  await sql('select public.criar_quadro($1,$2,$3,$4)',[QB,'Privado B',op(),folderB]);
  await asUser(A);
  await test('Criar quadro idempotente com UUID do cliente',async()=>{
    const operation=op();
    const first=await row('select * from public.criar_quadro($1,$2,$3,$4)',[Q,'Meu quadro',operation,folderA]);
    const next=await row('select * from public.criar_quadro($1,$2,$3,$4)',[Q,'Meu quadro',operation,folderA]);
    assert.equal(first.id,next.id); assert.equal(first.revisao,0);
  });
  await test('RLS oculta quadros/pastas de outro usuário',async()=>{
    assert.equal((await sql('select id from public.quadros')).rows.length,1);
    assert.equal((await sql('select id from public.pastas')).rows.length,1);
    await expectError('select public.criar_quadro($1,$2,$3,$4)',[op(),'Cruzado',op(),folderB],'42501');
    await expectError('select public.renomear_pasta($1,$2)',[folderB,'Ataque'],'42501');
    await expectError('select public.criar_quadro($1,$2,$3)',[QB,'Ataque',op()],'42501');
  });
  const scene={type:'excalidraw',version:2,source:'test',elements:[{id:'shape-1',type:'rectangle'}],appState:{viewBackgroundColor:'#ffffff'}};
  await test('Salvar CAS incrementa revisão e operação repetida não duplica',async()=>{
    const operation=op(); const first=await row('select * from public.salvar_quadro($1,0,$2,$3)',[Q,operation,scene]);
    assert.equal(first.revisao,1); assert.deepEqual(first.conteudo,scene);
    assert.equal((await row('select * from public.salvar_quadro($1,0,$2,$3)',[Q,operation,scene])).revisao,1);
    await expectError('select public.salvar_quadro($1,0,$2,$3)',[Q,op(),scene],'40001');
  });
  await test('DML direto não contorna revisão/RLS',async()=>{
    await expectError("update public.quadros set titulo='Ataque' where id=$1",[Q],'42501');
    await expectError('delete from public.quadros where id=$1',[Q],'42501');
    await expectError('insert into public.pastas(proprietario_id,nome) values($1,$2)',[A,'Bypass'],'42501');
    await expectError('select public.salvar_quadro($1,0,$2,$3)',[QB,op(),scene],'42501');
  });
  await test('Envelope JSON e imagens pendentes são rejeitados',async()=>{
    await expectError('select public.salvar_quadro($1,1,$2,$3)',[Q,op(),{}],'22023');
    await expectError('select public.salvar_quadro($1,1,$2,$3)',[Q,op(),{...scene,files:{}}],'23514');
    await expectError('select public.salvar_quadro($1,1,$2,$3)',[Q,op(),{...scene,type:null}],'23514');
    await expectError('select public.salvar_quadro($1,1,$2,$3)',[Q,op(),{...scene,elements:[{type:'image',fileId:'photo'}]}],'22023');
  });
  const hash='a'.repeat(64); const path=`${A}/${Q}/${hash}`;
  await test('Storage rejeita caminhos cruzados e inválidos',async()=>{
    await expectError("insert into storage.objects(bucket_id,name) values('quadros-imagens',$1)",[`${B}/${QB}/${hash}`],'42501');
    await expectError("insert into storage.objects(bucket_id,name) values('quadros-imagens',$1)",[`${A}/${Q}/invalid`],'42501');
  });
  await test('Registrar arquivo exige upload e metadados corretos',async()=>{
    await expectError('select public.registrar_arquivo($1,$2,$3,$4,123,1000)',[Q,'photo',hash,'image/png'],'22023');
    await sql("insert into storage.objects(bucket_id,name,metadata) values('quadros-imagens',$1,$2)",[path,{size:123,mimetype:'image/png'}]);
    await expectError('select public.registrar_arquivo($1,$2,$3,$4,124,1000)',[Q,'photo',hash,'image/png'],'22023');
    const file=await row('select * from public.registrar_arquivo($1,$2,$3,$4,123,1000)',[Q,'photo',hash,'image/png']);
    assert.equal(file.file_id,'photo'); assert.equal(file.sha256,hash);
    await sql('select public.registrar_arquivo($1,$2,$3,$4,123,1000)',[Q,'photo',hash,'image/png']);
    await sql('select public.registrar_arquivo($1,$2,$3,$4,123,1000)',[Q,'photo-copy',hash,'image/png']);
    assert.equal((await sql('select * from public.arquivos_quadro')).rows.length,2);
  });
  await test('Cena com imagem confirmada é salva',async()=>{
    const r=await row('select * from public.salvar_quadro($1,1,$2,$3)',[Q,op(),{...scene,elements:[{type:'image',fileId:'photo'}]}]);
    assert.equal(r.revisao,2);
  });
  await test('Arquivo ativo não aceita overwrite nem remoção',async()=>{
    assert.equal((await sql("delete from storage.objects where name=$1 returning id",[path])).rows.length,0);
    assert.equal((await sql("update storage.objects set metadata='{}' where name=$1 returning id",[path])).rows.length,0);
  });
  await asUser(B);
  await test('Usuário B não lê imagem nem registra arquivo de A',async()=>{
    assert.equal((await sql('select * from storage.objects')).rows.length,0);
    assert.equal((await sql('select * from public.arquivos_quadro')).rows.length,0);
    await expectError('select public.registrar_arquivo($1,$2,$3,$4,123,1000)',[Q,'photo',hash,'image/png'],'42501');
    await expectError('select public.atualizar_quadro($1,2,$2,$3,null)',[Q,op(),'Ataque'],'42501');
    await expectError('select public.iniciar_exclusao_quadro($1,2)',[Q],'42501');
    await expectError('select public.finalizar_exclusao_quadro($1)',[Q],'42501');
    await expectError('select public.excluir_pasta($1)',[folderA],'42501');
  });
  await asUser(A);
  await test('Excluir pasta preserva quadro e invalida revisão anterior',async()=>{
    await sql('select public.excluir_pasta($1)',[folderA]);
    const q=await row('select * from public.quadros where id=$1',[Q]); assert.equal(q.pasta_id,null); assert.equal(q.revisao,3);
    await expectError('select public.salvar_quadro($1,2,$2,$3)',[Q,op(),scene],'40001');
  });
  await test('Exclusão duas fases bloqueia save/upload e exige limpeza',async()=>{
    assert.equal((await row('select * from public.iniciar_exclusao_quadro($1,3)',[Q])).estado,'excluindo');
    await expectError('select public.salvar_quadro($1,4,$2,$3)',[Q,op(),scene],'22023');
    await expectError("insert into storage.objects(bucket_id,name) values('quadros-imagens',$1)",[`${A}/${Q}/${'b'.repeat(64)}`],'42501');
    await expectError('select public.finalizar_exclusao_quadro($1)',[Q],'22023');
    await sql('delete from storage.objects where name=$1',[path]);
    await sql('select public.finalizar_exclusao_quadro($1)',[Q]);
    assert.equal((await sql('select * from public.arquivos_quadro')).rows.length,0);
    assert.equal((await sql('select * from public.quadros')).rows.length,0);
  });
  await asUser(null,'anon');
  await test('Anônimo não executa RPC nem consulta tabelas',async()=>{
    await expectError('select public.criar_pasta($1)',['Teste'],'42501');
    await expectError('select * from public.quadros',[],'42501');
  });
  await db.exec('reset role');
  await test('Trigger impede pasta alheia no próprio banco',async()=>{
    await expectError('insert into public.quadros(proprietario_id,pasta_id,titulo,ultima_operacao_id) values($1,$2,$3,$4)',[A,folderB,'Inválido',op()],'42501');
  });

  const tables=[];
  for(const tableName of ['perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro']) {
    const table=await row(`select c.relname name,obj_description(c.oid) description,c.relrowsecurity rls
      from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=$1`,[tableName]);
    const columns=(await sql(`select a.attname name,format_type(a.atttypid,a.atttypmod) type,not a.attnotnull nullable,
      pg_get_expr(d.adbin,d.adrelid) "default",col_description(a.attrelid,a.attnum) description
      from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
      left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where n.nspname='public' and c.relname=$1 and a.attnum>0 and not a.attisdropped order by a.attnum`,[tableName])).rows;
    const constraints=(await sql(`select co.conname name,co.contype type,pg_get_constraintdef(co.oid) definition,
      array(select a.attname from unnest(co.conkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=co.conrelid and a.attnum=k.attnum order by k.ord) columns,
      fn.nspname "referencedSchema",fc.relname "referencedTable",
      array(select a.attname from unnest(co.confkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=co.confrelid and a.attnum=k.attnum order by k.ord) "referencedColumns"
      from pg_constraint co join pg_class c on c.oid=co.conrelid join pg_namespace n on n.oid=c.relnamespace
      left join pg_class fc on fc.oid=co.confrelid left join pg_namespace fn on fn.oid=fc.relnamespace
      where n.nspname='public' and c.relname=$1 order by co.conname`,[tableName])).rows;
    tables.push({schema:'public',...table,columns,constraints});
  }
  const policies=(await sql("select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' or policyname like 'cloud_%' or policyname like 'drawly_%' order by schemaname,tablename,policyname")).rows;
  const indexes=(await sql("select schemaname,tablename,indexname,indexdef from pg_indexes where schemaname='public' order by tablename,indexname")).rows;
  const catalog={source:{engine:'PostgreSQL/PGlite',environment:'local: schemas auth/storage substitutos; não é validação Supabase remoto',appliedAt:new Date().toISOString(),migrations},tables,policies,indexes};
  await mkdir('docs/modelo',{recursive:true}); await mkdir('outputs',{recursive:true});
  await writeFile('docs/modelo/catalogo-local.json',JSON.stringify(catalog,null,2)+'\n');
  await writeFile('outputs/testes-banco-local.json',JSON.stringify({environment:catalog.source.environment,executedAt:new Date().toISOString(),passed:results.length,tests:results},null,2)+'\n');
  console.log(`${results.length} testes PostgreSQL locais aprovados. Catálogo: docs/modelo/catalogo-local.json`);
} finally { await db.close(); }
