import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
// PostgreSQL local com substitutos de Auth/Storage/Realtime; não valida o Supabase remoto.
const db=new PGlite({extensions:{pgcrypto}});
const [A,B,C,D]=Array.from({length:4},()=>crypto.randomUUID());
const sql=(s,p=[])=>db.query(s,p);
const val=async(s,p=[])=>Object.values((await sql(s,p)).rows[0])[0];
const admin=()=>db.exec('reset role');
async function user(id){await admin();await sql("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);await db.exec('set role '+(id?'authenticated':'anon'));}
const denied=(s,p=[],code='42501')=>assert.rejects(()=>sql(s,p),e=>e.code===code);
let count=0;async function test(name,f){await f();count++;console.log('PASS '+name);}
const amigos=(periodo='hoje')=>val('select public.drawly_amigos($1)',[periodo]);
const nomes=lista=>lista.map(x=>x.nome).sort();
const marcar=ativo=>sql('select public.drawly_estudo_marcar($1)',[ativo]);
const avisos=async()=>{await admin();const r=(await sql('select topic,event from realtime.messages')).rows;await sql('delete from realtime.messages');return r;};
const timer=(id,over={})=>{const t={modo:'focus',ritmo:25,fase:'focus',rodada:0,duracao:1500000,ativo:true,decorrido:0,correndo:true,...over};return val('select public.drawly_timer_definir($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,t.modo,t.ritmo,t.fase,t.rodada,t.duracao,t.ativo,t.decorrido,t.correndo]);};
try{
  await db.exec(await readFile('supabase/tests/local-bootstrap.sql','utf8'));
  for(const f of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
  for(const [id,nome] of [[A,'ana'],[B,'bia'],[C,'caio'],[D,'duda']])await sql('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,nome+'@example.com',{full_name:nome}]);
  let link;
  await test('Tabelas e funções internas são inacessíveis; visitante só lê o nome do link',async()=>{
    await user(A);link=await val('select public.drawly_amizade_link()');assert.match(link,/^[0-9a-f]{24}$/);assert.equal(await val('select public.drawly_amizade_link()'),link);
    for(const t of ['amizades','convites_amizade','estudos','timers_pasta']){await denied('select * from public.'+t);}
    await denied('insert into public.estudos(perfil_id) values($1)',[A]);await denied('select public.drawly_amizade_firmar($1,$2)',[A,B]);await denied('select public.drawly_amigos_de($1)',[B]);
    await user(null);assert.equal(await val('select public.drawly_amizade_convite($1)',[link]),'ana');assert.equal(await val('select public.drawly_amizade_convite($1)',['0'.repeat(24)]),null);
    await denied('select public.drawly_amizade_entrar($1)',[link]);await denied('select public.drawly_amigos()');});
  await test('O link firma a amizade na hora, sem duplicar, e avisa os dois',async()=>{
    await user(A);await denied('select public.drawly_amizade_entrar($1)',[link],'22023');await avisos();
    await user(B);await sql('select public.drawly_amizade_entrar($1)',[link]);await sql('select public.drawly_amizade_entrar($1)',[link]);
    assert.deepEqual((await avisos()).map(x=>x.topic).sort(),['drawly-perfil:'+A,'drawly-perfil:'+B].sort());
    for(const id of [A,B]){await user(id);assert.deepEqual(nomes((await amigos()).ranking),['ana','bia']);}
    await user(C);assert.deepEqual(nomes((await amigos()).ranking),['caio']);});
  let pasta;
  await test('Pedido só entre colegas de Space; aceitar, recusar e cancelar',async()=>{
    await user(A);await denied('select public.drawly_amizade_pedir($1)',[C]);pasta=(await sql("select id from public.criar_pasta('Juntos')")).rows[0].id;const convite=await val('select public.drawly_space_link($1)',[pasta]);
    for(const id of [C,D]){await user(id);await sql('select public.drawly_space_entrar($1)',[convite]);}
    await user(A);assert.deepEqual((await amigos()).colegas.map(x=>[x.nome,x.pedido]),[['caio',false],['duda',false]]);
    await sql('select public.drawly_amizade_pedir($1)',[C]);await sql('select public.drawly_amizade_pedir($1)',[C]);assert.equal((await amigos()).colegas[0].pedido,true);assert.equal((await amigos()).ranking.length,2);
    await user(C);let eu=await amigos();assert.deepEqual(nomes(eu.pedidos),['ana']);assert.deepEqual(nomes(eu.colegas),['duda']);assert.equal(eu.ranking.length,1);
    await sql('select public.drawly_amizade_remover($1)',[A]);assert.equal((await amigos()).pedidos.length,0);
    await user(A);await sql('select public.drawly_amizade_pedir($1)',[C]);await user(C);await sql('select public.drawly_amizade_pedir($1)',[A]);eu=await amigos();assert.deepEqual(nomes(eu.ranking),['ana','caio']);assert.equal(eu.pedidos.length,0);});
  await test('Desfazer a amizade esconde o tempo e invalida o link antigo',async()=>{
    await user(A);await sql('select public.drawly_amizade_remover($1)',[B]);assert.deepEqual(nomes((await amigos()).ranking),['ana','caio']);
    await user(B);assert.deepEqual(nomes((await amigos()).ranking),['bia']);await denied('select public.drawly_amizade_entrar($1)',[link],'22023');
    await user(A);const novo=await val('select public.drawly_amizade_link()');assert.notEqual(novo,link);await user(B);await sql('select public.drawly_amizade_entrar($1)',[novo]);});
  const recuar=async(id,min)=>{await admin();await sql("update public.estudos set inicio=inicio-$2*interval '1 minute',fim=fim-$2*interval '1 minute' where perfil_id=$1 and aberto",[id,min]);await user(id);};
  const meu=async(periodo='tudo')=>(await amigos(periodo)).ranking.find(x=>x.nome==='bia');
  await test('O servidor soma o tempo entre sinais e avisa amigos só ao começar e parar',async()=>{
    await user(B);await avisos();await user(B);await marcar(true);assert.equal((await avisos()).filter(x=>x.event==='amigos').length,1);
    await recuar(B,4);await marcar(true);assert.equal((await avisos()).length,0);await user(B);let eu=await meu();assert.equal(eu.estudando,true);assert(Math.abs(eu.segundos-240)<=2,eu.segundos);
    await recuar(B,2);await marcar(false);assert.equal((await avisos()).length,1);await user(B);eu=await meu();assert.equal(eu.estudando,false);assert(Math.abs(eu.segundos-360)<=2,eu.segundos);
    await marcar(false);assert.equal((await avisos()).length,0);});
  await test('Sumir por horas não vira hora de estudo',async()=>{
    await user(B);const antes=(await meu()).segundos;await marcar(true);await recuar(B,300);assert.equal((await meu()).estudando,false);await marcar(true);await marcar(false);assert((await meu()).segundos-antes<=2);});
  await test('Hoje corta à meia-noite de Brasília; total guarda tudo; ordem por tempo',async()=>{
    await admin();await sql('delete from public.estudos');
    const meiaNoite=await val("select date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'");
    const passou=(Date.now()-meiaNoite)/1000;const depois=Math.min(1800,Math.floor(passou));
    await sql("insert into public.estudos(perfil_id,inicio,fim,aberto) values($1,$2::timestamptz-interval '1 hour',$2::timestamptz+$3*interval '1 second',false),($4,$2::timestamptz-interval '30 days',$2::timestamptz-interval '30 days'+interval '6 hours',false)",[B,meiaNoite,depois,A]);
    await user(A);const hoje=(await amigos()).ranking;if(depois>0)assert.equal(hoje[0].nome,'bia');assert.equal(hoje.find(x=>x.nome==='bia').segundos,depois);assert.equal(hoje.find(x=>x.nome==='ana').segundos,0);
    const tudo=(await amigos('tudo')).ranking;assert.deepEqual(tudo.slice(0,2).map(x=>[x.nome,x.segundos]),[['ana',21600],['bia',3600+depois]]);assert.equal((await amigos('semana')).ranking.find(x=>x.nome==='ana').segundos,0);});
  await test('Timer em grupo: só participantes, versão crescente, tempo do servidor e aviso no canal',async()=>{
    await user(A);await avisos();await user(A);assert.equal(Number(await timer(pasta)),1);assert((await avisos()).some(x=>x.event==='timer'&&x.topic.startsWith('drawly-pasta:'+pasta)));
    await sql("update public.timers_pasta set correndo_desde=correndo_desde-interval '5 minutes'");await user(C);let t=(await val('select public.drawly_timers()'))[0];assert.equal(t.nome,'ana');assert.equal(t.correndo,true);assert(Math.abs(t.decorrido_ms-300000)<2000);
    assert.equal(Number(await timer(pasta,{decorrido:300000,correndo:false})),2);t=(await val('select public.drawly_timers()'))[0];assert.deepEqual([t.nome,t.correndo,t.decorrido_ms],['caio',false,300000]);
    await denied('select public.drawly_timer_definir($1,$2,25,$3,0,1000,true,0,true)',[pasta,'stopwatch','focus'],'23514');
    await user(B);assert.deepEqual(await val('select public.drawly_timers()'),[]);await assert.rejects(()=>timer(pasta),e=>e.code==='42501');});
  console.log(count+' testes de amigos, estudo e timer em grupo aprovados.');
}finally{await db.close();}
