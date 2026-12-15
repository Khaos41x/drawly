import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
// PostgreSQL local com substitutos de Auth/Storage/Realtime; não valida o Supabase remoto.
const db=new PGlite({extensions:{pgcrypto}});
const [A,B,C]=Array.from({length:3},()=>crypto.randomUUID());
const sql=(s,p=[])=>db.query(s,p);
const one=async(s,p=[])=>(await sql(s,p)).rows[0];
const admin=()=>db.exec('reset role');
async function user(id){await admin();await sql("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');}
const denied=(s,p=[],code='42501')=>assert.rejects(()=>sql(s,p),e=>e.code===code);
let count=0;async function test(name,f){await f();count++;console.log('PASS '+name);}
const board=async(title,folder)=>one('select * from public.criar_quadro($1,$2,$3,$4)',[crypto.randomUUID(),title,crypto.randomUUID(),folder]);
const sees=async id=>(await sql('select id from public.quadros where id=$1',[id])).rows.length===1;
const allowed=async(topic,write=false)=>(await one('select public.drawly_canal_permitido($1,$2) p',[topic,write])).p;
const messages=async()=>{await admin();const rows=(await sql('select topic,event from realtime.messages')).rows;await sql('delete from realtime.messages');return rows;};
try{
  await db.exec(await readFile('supabase/tests/local-bootstrap.sql','utf8'));
  for(const f of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
  for(const [id,nome] of [[A,'ana'],[B,'bia'],[C,'caio']])await sql('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,nome+'@example.com',{full_name:nome}]);
  await user(A);
  const pasta=(await one("select * from public.criar_pasta('Juntos')")).id;
  const outra=(await one("select * from public.criar_pasta('Só minha')")).id;
  const deA=await board('Da Ana',pasta);const privado=await board('Privado',outra);
  assert.equal(deA.colaborativo,false);
  await test('Pasta pessoal é invisível e não aceita quadro alheio',async()=>{await user(B);assert.equal((await sql('select * from public.pastas')).rows.length,0);await denied('select public.criar_quadro($1,$2,$3,$4)',[crypto.randomUUID(),'x',crypto.randomUUID(),pasta]);});
  await test('Só a dona adiciona; e-mail desconhecido e o próprio são recusados',async()=>{await denied('select public.drawly_pasta_adicionar($1,$2)',[pasta,'bia@example.com']);await user(A);await denied('select public.drawly_pasta_adicionar($1,$2)',[pasta,'ninguem@example.com'],'22023');await denied('select public.drawly_pasta_adicionar($1,$2)',[pasta,'ana@example.com'],'22023');});
  await test('Adicionar por e-mail dá acesso imediato aos quadros da pasta, e só a eles',async()=>{await messages();await user(A);await sql('select public.drawly_pasta_adicionar($1,$2)',[pasta,' BIA@example.com ']);const m=await messages();assert(m.some(x=>x.topic==='drawly-perfil:'+B));await user(B);assert(await sees(deA.id));assert(!await sees(privado.id));assert.equal((await one('select public.drawly_permissao($1) p',[deA.id])).p,'editor');const lista=(await one('select public.drawly_pastas_compartilhadas() l')).l;assert.deepEqual(lista[0].membros.map(x=>[x.nome,x.dono]),[['ana',true],['bia',false]]);});
  let deB;
  await test('Participante cria quadro próprio na pasta; dona vê, edita e é avisada',async()=>{await messages();await user(B);deB=await board('Da Bia',pasta);assert.equal(deB.proprietario_id,B);assert.equal(deB.colaborativo,true);assert((await messages()).some(x=>x.topic.startsWith('drawly-pasta:'+pasta)));await user(A);assert(await sees(deB.id));const cena={type:'excalidraw',version:2,source:'t',elements:[{id:'r',type:'rectangle',version:1,versionNonce:1,index:'a0'}],appState:{}};const s=await one('select * from public.salvar_quadro_compartilhado($1,0,$2,$3)',[deB.id,crypto.randomUUID(),cena]);assert.equal(s.conteudo.elements.length,1);await denied('select public.iniciar_exclusao_quadro($1,$2)',[deB.id,s.revisao]);});
  await test('Terceiro não vê pasta, membros, quadros nem canais',async()=>{await user(A);const canal='drawly-pasta:'+pasta+':'+(await one('select canal_versao c from public.pastas where id=$1',[pasta])).c;assert(await allowed(canal));assert(!await allowed(canal,true));await user(C);assert(!await allowed(canal));assert(!await allowed('drawly-perfil:'+A));assert(await allowed('drawly-perfil:'+C));assert(!await sees(deA.id));assert.equal((await sql('select * from public.participantes_pasta')).rows.length,0);await denied('select public.drawly_pasta_remover($1,$2)',[pasta,B]);});
  await test('Mover para a pasta compartilha; tirar dela revoga e troca o canal',async()=>{await user(A);let p=await one('select * from public.quadros where id=$1',[privado.id]);const mover=async destino=>p=await one('select * from public.atualizar_quadro($1,$2,$3,$4,$5)',[p.id,p.revisao,crypto.randomUUID(),p.titulo,destino]);await mover(pasta);assert.equal(p.colaborativo,true);const epoca=p.canal_versao;await user(B);assert(await sees(p.id));await user(A);await mover(null);assert.notEqual(p.canal_versao,epoca);await user(B);assert(!await sees(p.id));});
  await test('Quem sai leva os próprios quadros, perde os demais e os canais antigos',async()=>{await user(B);const antigo='drawly-pasta:'+pasta+':'+(await one('select canal_versao c from public.pastas where id=$1',[pasta])).c;await denied('select public.drawly_pasta_remover($1,$2)',[pasta,A]);await sql('select public.drawly_pasta_remover($1,$2)',[pasta,B]);assert(!await allowed(antigo));assert(!await sees(deA.id));assert(await sees(deB.id));await user(A);assert(!await allowed(antigo));assert(!await sees(deB.id));});
  await test('Excluir a pasta preserva os quadros de todos na raiz de cada um',async()=>{await user(A);await sql('select public.drawly_pasta_adicionar($1,$2)',[pasta,'bia@example.com']);await user(B);const novo=await board('Outro',pasta);await denied('select public.excluir_pasta($1)',[pasta]);await user(A);await sql('select public.excluir_pasta($1)',[pasta]);assert(await sees(deA.id));assert(!await sees(novo.id));await user(B);assert.equal((await one('select pasta_id from public.quadros where id=$1',[novo.id])).pasta_id,null);});
  await test('Redefinição de senha: só administrador, troca o hash e encerra sessões',async()=>{await denied('select public.drawly_redefinir_senha($1)',['ana@example.com']);await denied('select public.drawly_avisar_membros($1)',[outra]);await admin();await sql('insert into auth.sessions(user_id) values($1)',[A]);const {s}=await one('select public.drawly_redefinir_senha($1) s',['ANA@example.com']);assert.match(s,/^([0-9a-f]{4}-){3}[0-9a-f]{4}$/);assert((await one('select encrypted_password=extensions.crypt($1,encrypted_password) ok from auth.users where id=$2',[s,A])).ok);assert.equal((await sql('select * from auth.sessions')).rows.length,0);await denied('select public.drawly_redefinir_senha($1)',['ninguem@example.com'],'22023');});
  console.log(count+' testes de pastas colaborativas aprovados.');
}finally{await db.close();}
