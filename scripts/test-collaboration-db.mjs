import {PGlite} from '@electric-sql/pglite';import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite({extensions:{pgcrypto}});
const ids=Array.from({length:3},()=>crypto.randomUUID());const [A,B,C]=ids;const Q=crypto.randomUUID();
const sql=(s,p=[])=>db.query(s,p);const one=async(s,p=[]) => (await sql(s,p)).rows[0];
async function user(id){await db.exec('reset role');await sql("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');}
async function denied(s,p=[],code='42501'){await assert.rejects(()=>sql(s,p),e=>e.code===code);}
const checks=[];async function test(name,f){await f();checks.push(name);console.log('PASS '+name);}
try{
await db.exec(await readFile('supabase/tests/local-bootstrap.sql','utf8'));
for(const f of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
for(const [i,id] of ids.entries())await sql('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,{username:'pessoa_'+i}]);
await test('Username único e perfis anteriores compatíveis',async()=>{await denied('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[crypto.randomUUID(),{username:'PESSOA_0'}],'23505');});
await user(A);await sql('select public.criar_quadro($1,$2,$3)',[Q,'Colaboração fictícia',crypto.randomUUID()]);
let token='a'.repeat(64),token2='b'.repeat(64),epoch,oldTopic;
await test('Convite só pelo proprietário; segredo não é persistido',async()=>{const c=await one('select * from public.drawly_criar_convite($1,$2,$3)',[Q,token,'editor']);assert.notEqual(c.token_hash,token);assert.equal(c.permissao,'editor');});
await user(C);await test('Não convidado não lê nem administra',async()=>{assert.equal((await sql('select * from public.quadros where id=$1',[Q])).rows.length,0);await denied('select public.drawly_sala($1)',[Q]);await denied('select public.drawly_criar_convite($1,$2,$3)',[Q,token2,'editor']);});
await user(B);await test('Aceitação autenticada concede editor',async()=>{assert.equal((await one('select public.drawly_aceitar_convite($1) id',[token])).id,Q);assert.equal((await one('select public.drawly_permissao($1) p',[Q])).p,'editor');});
await user(C);await test('Convite de uso único não pode ser reutilizado por outra conta',async()=>{await denied('select public.drawly_aceitar_convite($1)',[token]);});
const element=(id,version=1,versionNonce=5,isDeleted=false)=>({id,type:'rectangle',index:'a'+id,version,versionNonce,isDeleted,x:0,y:0,width:10,height:10});
const scene=elements=>({type:'excalidraw',version:2,source:'test',elements,appState:{}});
const save=async(rev,e)=>one('select * from public.salvar_quadro_compartilhado($1,$2,$3,$4)',[Q,rev,crypto.randomUUID(),scene(e)]);
await user(A);let a,b;
await test('Edições concorrentes adicionam elementos sem substituir cena',async()=>{a=await save(0,[element('a')]);await user(B);b=await save(0,[element('b')]);assert.equal(b.conteudo.elements.length,2);});
await test('Empates convergem por versão e nonce; exclusão permanece tombstone',async()=>{let r=await save(b.revisao,[{...element('a',2,20),x:10}]);await user(A);r=await save(0,[{...element('a',2,10),x:20}]);assert.equal(r.conteudo.elements.find(e=>e.id==='a').x,20);r=await save(r.revisao,[element('a',3,1,true)]);await user(B);r=await save(0,[element('a',2,1)]);assert.equal(r.conteudo.elements.find(e=>e.id==='a').isDeleted,true);});
await test('Viewer sem escrita; revogação rotaciona época e bloqueia canal antigo',async()=>{await user(A);let sala=(await one('select public.drawly_sala($1) s',[Q])).s;epoch=sala.canal_versao;oldTopic=`drawly:${Q}:${epoch}`;await sql('select public.drawly_alterar_acesso($1,$2,$3)',[Q,B,'visualizador']);await user(B);assert.equal((await one('select public.drawly_permissao($1) p',[Q])).p,'visualizador');await denied('select public.salvar_quadro_compartilhado($1,0,$2,$3)',[Q,crypto.randomUUID(),scene([element('c')])]);assert.equal((await one('select public.drawly_canal_permitido($1) p',[oldTopic])).p,false);await user(A);await sql('select public.drawly_alterar_acesso($1,$2,null)',[Q,B]);await user(B);await denied('select public.drawly_sala($1)',[Q]);assert.equal((await sql('select * from public.quadros where id=$1',[Q])).rows.length,0);await denied('select public.drawly_aceitar_convite($1)',[token]);});
await user(A);await test('Convite revogado não concede acesso',async()=>{const c=await one('select * from public.drawly_criar_convite($1,$2,$3)',[Q,token2,'visualizador']);await sql('select public.drawly_revogar_convite($1)',[c.id]);await user(C);await denied('select public.drawly_aceitar_convite($1)',[token2]);});
await user(A);await test('Convite expirado não concede acesso',async()=>{const c=await one('select * from public.drawly_criar_convite($1,$2,$3)',[Q,'c'.repeat(64),'editor']);await db.exec('reset role');await sql("update public.convites_quadro set criado_em=now()-interval '2 days',expira_em=now()-interval '1 day' where id=$1",[c.id]);await user(C);await denied('select public.drawly_aceitar_convite($1)',['c'.repeat(64)]);});
await mkdir('outputs/auth-collaboration',{recursive:true});await writeFile('outputs/auth-collaboration/local-db.json',JSON.stringify({status:'passed',environment:'PGlite PostgreSQL; Auth/Storage/Realtime contracts mocked, not Supabase Cloud',checks},null,2));
}finally{await db.close();}
