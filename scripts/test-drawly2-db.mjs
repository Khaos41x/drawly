import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
// PostgreSQL local com substitutos de Auth/Storage/Realtime; não valida o Supabase remoto.
const db=new PGlite({extensions:{pgcrypto}});
const [A,B,C]=Array.from({length:3},()=>crypto.randomUUID());
const id=()=>crypto.randomUUID();
const sql=(s,p=[])=>db.query(s,p);
const val=async(s,p=[])=>Object.values((await sql(s,p)).rows[0])[0];
const admin=()=>db.exec('reset role');
async function user(u){await admin();await sql("select set_config('request.jwt.claim.sub',$1,false)",[u??'']);await db.exec('set role '+(u?'authenticated':'anon'));}
const denied=(s,p=[],code='42501')=>assert.rejects(()=>sql(s,p),e=>e.code===code||assert.fail(`${e.code} ${e.message}`));
const avisos=async()=>{await admin();const r=(await sql('select topic,event,payload from realtime.messages')).rows;await sql('delete from realtime.messages');return r;};
let count=0;async function test(name,f){await f();count++;console.log('PASS '+name);}
const texto=(t,extra={})=>({id:id(),type:'text',version:1,versionNonce:1,text:t,originalText:t,...extra});
const cena=(...elements)=>({type:'excalidraw',version:2,source:'teste',elements,appState:{}});
try{
  await db.exec(await readFile('supabase/tests/local-bootstrap.sql','utf8'));
  const files=(await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort();
  const nova=files.find(f=>f.includes('drawly_2'));
  for(const f of files.filter(f=>f<nova))await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
  for(const [u,nome] of [[A,'ana'],[B,'bia'],[C,'caio']])await sql('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[u,nome+'@example.com',{full_name:nome}]);
  const Q=id();await user(A);
  await sql("select public.criar_quadro($1,'Loja',$2)",[Q,id()]);
  await sql('select public.salvar_quadro($1,0,$2,$3)',[Q,id(),cena(texto('Preço do frete'),texto('apagado',{isDeleted:true}))]);
  await admin();const antes=(await sql('select atualizado_em,revisao from public.quadros')).rows[0];
  await db.exec(await readFile('supabase/migrations/'+nova,'utf8'));
  await test('Migração preenche a busca sem mudar data nem revisão dos quadros antigos',async()=>{
    const q=(await sql('select texto,atualizado_em,revisao from public.quadros')).rows[0];
    assert.equal(q.texto,'Preço do frete');assert.deepEqual([q.atualizado_em,q.revisao],[antes.atualizado_em,antes.revisao]);});
  const S=id();await user(A);
  const pasta=await val("select id from public.criar_pasta('Equipe')");
  const convite=await val('select public.drawly_space_link($1)',[pasta]);
  await user(B);await sql('select public.drawly_space_entrar($1)',[convite]);await user(A);
  await sql("select public.criar_quadro($1,'Junto',$2,$3)",[S,id(),pasta]);
  const D=id();
  await test('Escrita direta e funções internas são negadas; visitante não lê nada',async()=>{
    for(const t of ['documentos','versoes_quadro','kanbans','comentarios','mencoes','pedidos_ia','repositorios_quadro']){
      await user(A);await denied(`delete from public.${t}`);await user(null);await denied(`select * from public.${t}`);}
    await user(A);await denied('select * from public.comentarios');await denied("select public.drawly_guardar_versao($1,'{}','[]',$2,now())",[Q,A]);
    await denied('select public.drawly_avisar_quadro($1,$2)',[S,'patch']);await denied('select public.drawly_ia_avisar($1)',[id()]);
    await user(null);await denied("select public.drawly_buscar('frete')");});

  const doc=(q,rev,t)=>val('select public.drawly_documento_salvar($1,$2,$3,$4,$5)',[q,rev,'AAA=',JSON.stringify([{type:'paragraph',content:t}]),t]);
  await test('Documento: revisão esperada, acesso do Space e recusa de estranho',async()=>{
    await user(A);assert.equal(Number(await doc(S,0,'um')),1);
    await user(B);await assert.rejects(()=>doc(S,0,'x'),e=>e.code==='40001');await avisos();await user(B);assert.equal(Number(await doc(S,1,'Ação e coração')),2);
    assert.ok((await avisos()).some(x=>x.event==='documento'&&x.payload.revisao===2));
    await user(C);await assert.rejects(()=>doc(S,2,'x'),e=>e.code==='42501');assert.equal((await sql('select * from public.documentos')).rows.length,0);});

  await test('Histórico: ponto automático a cada dez minutos, com o conteúdo de antes e o autor',async()=>{
    const salvar=async(t)=>{const r=await val('select revisao from public.quadros where id=$1',[Q]);await sql('select public.salvar_quadro($1,$2,$3,$4)',[Q,r,id(),cena(texto(t))]);};
    const passar=async(min)=>{await admin();await db.exec('alter table public.quadros disable trigger user');await sql(`update public.quadros set atualizado_em=atualizado_em-interval '${min} minutes',criado_em=criado_em-interval '${min} minutes'`);await sql(`update public.versoes_quadro set criado_em=criado_em-interval '${min} minutes',registrado_em=registrado_em-interval '${min} minutes'`);await db.exec('alter table public.quadros enable trigger user');await user(A);};
    await user(A);await salvar('dois');assert.equal((await val('select public.drawly_versoes($1)',[Q])).length,0);
    await passar(11);await salvar('três');await salvar('quatro');
    let v=await val('select public.drawly_versoes($1)',[Q]);assert.equal(v.length,1);assert.equal(v[0].autor,'ana');
    assert.equal(await val("select conteudo->'elements'->0->>'text' from public.versoes_quadro where id=$1",[v[0].id]),'dois');
    await passar(12);await salvar('cinco');assert.equal((await val('select public.drawly_versoes($1)',[Q])).length,2);
    const nomeada=await val("select public.drawly_versao_nomear($1,' Antes da reunião ')",[Q]);
    v=await val('select public.drawly_versoes($1)',[Q]);assert.equal(v[0].nome,'Antes da reunião');
    await user(B);assert.equal((await val('select public.drawly_versoes($1)',[Q])).length,0);await denied('select public.drawly_versao_excluir($1)',[nomeada]);await denied("select public.drawly_versao_nomear($1,'x')",[Q]);
    await admin();for(let i=0;i<45;i++)await sql("select public.drawly_guardar_versao($1,$2,null,$3,now()-interval '1 day'+$4*interval '1 minute')",[Q,cena(),A,i]);
    assert.equal(Number(await val('select count(*) from public.versoes_quadro where quadro_id=$1 and nome is null',[Q])),40);
    assert.equal(Number(await val('select count(*) from public.versoes_quadro where nome is not null')),1);
    await user(A);await denied("select public.drawly_versao_excluir($1)",[v[1].id]);await sql('select public.drawly_versao_excluir($1)',[nomeada]);});

  const K=id(),conteudo=(...t)=>({colunas:[{id:'a',nome:'A fazer',cartoes:t.map(titulo=>({id:id(),titulo}))}]});
  await test('Kanban: nasce no quadro, o Space edita, conflito é recusado e só o dono exclui',async()=>{
    await user(A);await sql("select public.drawly_kanban_criar($1,'Lançamento',$2,$3)",[K,conteudo('Pagar frete'),S]);
    await denied("select public.drawly_kanban_criar($1,'x',$2)",[id(),{}],'23514');await avisos();
    await user(B);assert.equal(await val('select public.drawly_kanban_permissao($1)',[K]),'editor');
    assert.equal(Number(await val("select revisao from public.drawly_kanban_salvar($1,1,'Lançamento',$2)",[K,conteudo('Pagar frete','Fotos')])),2);
    await denied("select public.drawly_kanban_salvar($1,1,'Velho',$2)",[K,conteudo()],'40001');await denied('select public.drawly_kanban_excluir($1)',[K]);
    assert.deepEqual((await avisos()).map(x=>[x.topic,x.payload.revisao]),[['drawly-kanban:'+K,2]]);
    await user(C);assert.equal((await sql('select * from public.kanbans')).rows.length,0);await denied("select public.drawly_kanban_salvar($1,2,'x',$2)",[K,conteudo()]);
    await denied("select public.drawly_kanban_criar($1,'x',$2,$3)",[id(),conteudo(),S]);await denied("select public.drawly_kanban_criar($1,'x',$2)",[K,conteudo()]);
    await denied("select public.drawly_kanban_criar($1,'x',$2,null,$3)",[id(),conteudo(),pasta]);});

  const M=id();
  await test('Comentários: menção só para quem está no quadro, resposta avisa a conversa, resolver e apagar',async()=>{
    await user(A);await avisos();await user(A);
    await sql('select public.drawly_comentar($1,$2,$3,null,$4,$5)',[M,S,' E o frete? ',{x:1,y:2},[B,C,A]]);
    assert.deepEqual((await avisos()).map(x=>x.topic.split(':')[0]).sort(),['drawly','drawly-perfil']);
    await user(B);let meus=await val('select public.drawly_meus_comentarios()');assert.equal(meus.length,1);assert.equal(meus[0].novo,true);assert.equal(meus[0].quadro,'Junto');
    const R=id();await sql('select public.drawly_comentar($1,$2,$3,$4)',[R,S,'Resolvo',M]);await sql('select public.drawly_mencoes_ler($1)',[M]);
    assert.equal((await val('select public.drawly_meus_comentarios()'))[0].novo,false);
    await denied("select public.drawly_comentario_editar($1,'x')",[M]);await denied('select public.drawly_comentario_excluir($1)',[M]);
    await user(A);assert.equal((await val('select public.drawly_meus_comentarios()'))[0].texto,'Resolvo');
    const lista=await val('select public.drawly_comentarios($1)',[S]);assert.deepEqual(lista.map(c=>[c.texto,c.autor]),[['E o frete?','ana'],['Resolvo','bia']]);
    assert.deepEqual(await val('select public.drawly_contagem_comentarios()'),{[S]:1});
    await user(B);await sql('select public.drawly_comentario_resolver($1,true)',[M]);assert.deepEqual(await val('select public.drawly_contagem_comentarios()'),{});
    await denied('select public.drawly_comentario_resolver($1,true)',[R]);
    await user(C);assert.deepEqual(await val('select public.drawly_comentarios($1)',[S]),[]);await denied('select public.drawly_comentar($1,$2,$3)',[id(),S,'oi']);await denied('select public.drawly_comentario_resolver($1,false)',[M]);});

  await test('Busca: sem acento, em tudo, e nunca no que a pessoa não abre',async()=>{
    await user(A);await sql('select public.salvar_quadro($1,(select revisao from public.quadros where id=$1),$2,$3)',[Q,id(),cena(texto('Preço do FRETE'))]);
    assert.deepEqual([...new Set((await val("select public.drawly_buscar('frete')")).map(x=>x.tipo))].sort(),['comentario','kanban','quadro']);
    assert.equal((await val("select public.drawly_buscar('CORACAO')"))[0].tipo,'documento');assert.match((await val("select public.drawly_buscar('preco')"))[0].trecho,/Preço do FRETE/);
    assert.deepEqual(await val("select public.drawly_buscar('f')"),[]);assert.deepEqual(await val("select public.drawly_buscar('%%')"),[]);
    await user(B);assert.ok((await val("select public.drawly_buscar('frete')")).every(x=>x.quadro_id===S));
    await user(C);assert.deepEqual(await val("select public.drawly_buscar('frete')"),[]);});

  await test('Pedidos à IA: privados, um por vez, e cancelado continua cancelado',async()=>{
    const P=id(),P2=id();await user(A);await sql("select public.drawly_ia_pedir($1,$2,'Põe um Redis','claude')",[P,S]);await sql("select public.drawly_ia_pedir($1,$2,'Outro','codex')",[P2,S]);
    await user(B);assert.equal((await sql('select * from public.pedidos_ia')).rows.length,0);assert.equal((await sql("select * from public.drawly_ia_pegar('{claude,codex}')")).rows.length,0);
    await denied("select public.drawly_ia_atualizar($1,'feito')",[P]);
    await user(A);assert.equal((await sql("select id from public.drawly_ia_pegar('{claude}')")).rows[0].id,P);assert.equal((await sql("select * from public.drawly_ia_pegar('{claude}')")).rows.length,0);
    assert.equal(await val("select public.drawly_ia_atualizar($1,'proposta','[\"Leu\"]','Pronto','{\"elementos\":[]}')",[P]),'proposta');
    await sql("select public.drawly_ia_atualizar($1,'feito')",[P]);assert.equal((await sql('select proposta from public.pedidos_ia where id=$1',[P])).rows[0].proposta,null);
    await sql("select public.drawly_ia_atualizar($1,'cancelado')",[P2]);assert.equal(await val("select public.drawly_ia_atualizar($1,'fazendo')",[P2]),'cancelado');
    await user(C);await denied("select public.drawly_ia_pedir($1,$2,'x','claude')",[id(),S]);});

  await test('GitHub e canais: só quem edita liga; ninguém escreve nos avisos',async()=>{
    await user(B);await sql("select public.drawly_github_ligar($1,'loja/api')",[S]);await denied("select public.drawly_github_ligar($1,'https://x')",[S],'23514');
    assert.equal(await val('select public.drawly_canal_permitido($1)',['drawly-ia:'+B]),true);assert.equal(await val('select public.drawly_canal_permitido($1)',['drawly-ia:'+A]),false);
    assert.equal(await val('select public.drawly_canal_permitido($1,true)',['drawly-ia:'+B]),false);assert.equal(await val('select public.drawly_canal_permitido($1)',['drawly-kanban:'+K]),true);
    await user(C);assert.equal(await val('select public.drawly_canal_permitido($1)',['drawly-kanban:'+K]),false);await denied("select public.drawly_github_ligar($1,'a/b')",[S]);});
  await test('Excluir quadro leva documento, histórico e comentários; o Kanban fica com o dono',async()=>{
    await user(A);await sql('select public.iniciar_exclusao_quadro($1,(select revisao from public.quadros where id=$1))',[S]);await sql('select public.finalizar_exclusao_quadro($1)',[S]);
    await admin();assert.equal(Number(await val('select count(*) from public.documentos')),0);assert.equal(Number(await val('select count(*) from public.comentarios')),0);
    await user(A);assert.equal(await val('select public.drawly_kanban_permissao($1)',[K]),'proprietario');await user(B);assert.equal(await val('select public.drawly_kanban_permissao($1)',[K]),null);});
  console.log(count+' testes do Drawly 2.0 no PostgreSQL local aprovados');
}finally{await db.close();}
