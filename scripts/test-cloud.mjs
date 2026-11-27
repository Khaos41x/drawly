import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

// Execute somente no projeto dedicado autorizado, com DUAS contas fictícias.
// Não cria usuários, não usa service_role e nunca imprime credenciais.
const env=process.env;
const dryRun=process.argv.includes('--dry-run');
const required=['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','CLOUD_TEST_JWT_A','CLOUD_TEST_JWT_B','CLOUD_TEST_PROJECT_REF'];
if(dryRun) {
  console.log('Pré-validação: script de integração API disponível. Nenhuma chamada remota executada.');
  console.log('Exige URL, chave pública, JWTs de duas contas fictícias e referência do projeto dedicado.');
  process.exit(0);
}
const missing=required.filter(key=>!env[key]);
if(missing.length || env.CLOUD_TEST_ALLOW_REMOTE!=='dedicated-test-project') {
  console.error(`Configuração necessária: ${missing.join(', ') || 'CLOUD_TEST_ALLOW_REMOTE=dedicated-test-project'}. Consulte docs/testes-cloud.md. Nenhuma chamada executada.`);
  process.exit(2);
}
const url=new URL(env.VITE_SUPABASE_URL);
if(url.protocol!=='https:' || url.hostname!==`${env.CLOUD_TEST_PROJECT_REF}.supabase.co`) {
  console.error('A URL não corresponde à referência explícita do projeto Supabase dedicado. Nenhuma chamada executada.');
  process.exit(2);
}
const key=env.VITE_SUPABASE_PUBLISHABLE_KEY;
if(!key.startsWith('sb_publishable_')) {
  try { assert.equal(JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role,'anon'); }
  catch { console.error('Use chave publishable ou anon; chaves privilegiadas são recusadas.'); process.exit(2); }
}
const makeClient=token=>createClient(url.href,key,{
  global:{headers:token?{Authorization:`Bearer ${token}`} : {}},
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
});
const A=makeClient(env.CLOUD_TEST_JWT_A), B=makeClient(env.CLOUD_TEST_JWT_B), anonymous=makeClient();
const BUCKET='quadros-imagens';
const run=randomUUID();
const report={kind:'Supabase remoto: Auth getUser + Data API/RPC + Storage real',projectRef:env.CLOUD_TEST_PROJECT_REF,
  startedAt:new Date().toISOString(),plannedGroups:10,tests:[],cleanup:[],limitations:['Não substitui teste de cadastro OAuth pelo navegador, build ou reimportação visual no editor.']};
const trackedBoards=[],trackedFolders=[];
let failed=false;

function safeFailure(error) {
  // Não registrar mensagens de serviços, queries, tokens, emails ou metadados.
  return error instanceof assert.AssertionError ? 'Asserção de comportamento esperado não atendida' : 'Operação de teste falhou';
}
async function test(name,fn) {
  try { await fn(); report.tests.push({name,status:'passed'}); console.log(`PASS ${name}`); }
  catch(error) { report.tests.push({name,status:'failed',reason:safeFailure(error)}); failed=true; console.error(`FAIL ${name}`); throw new Error('Teste interrompido; consultar relatório sem credenciais.'); }
}
async function rpc(client,name,args) {
  const result=await client.rpc(name,args);
  if(result.error) throw new Error(`RPC ${name} falhou`);
  return Array.isArray(result.data)?result.data[0]:result.data;
}
async function denied(action) {
  const result=await action;
  // SELECT protegido pode responder zero linhas. Escritas/RPCs devem falhar.
  assert.ok(result.error,'Operação proibida não retornou erro');
  return result.error;
}
async function createBoard(client,folder,title) {
  const id=randomUUID(); trackedBoards.push({client,id});
  return rpc(client,'criar_quadro',{p_id:id,p_titulo:title,p_operacao_id:randomUUID(),p_pasta_id:folder});
}
try {
  let userA,userB,boardA,boardB,folderA,folderB;
  await test('Duas sessões Auth válidas e identidades distintas',async()=>{
    const [a,b]=await Promise.all([A.auth.getUser(env.CLOUD_TEST_JWT_A),B.auth.getUser(env.CLOUD_TEST_JWT_B)]);
    assert.equal(a.error,null); assert.equal(b.error,null); assert.ok(a.data.user?.id); assert.ok(b.data.user?.id);
    userA=a.data.user.id;userB=b.data.user.id;assert.notEqual(userA,userB);
  });
  await test('Criar pastas e quadros fictícios por RPC',async()=>{
    folderA=await rpc(A,'criar_pasta',{p_nome:`Teste A ${run}`}); trackedFolders.push({client:A,id:folderA.id});
    folderB=await rpc(B,'criar_pasta',{p_nome:`Teste B ${run}`}); trackedFolders.push({client:B,id:folderB.id});
    boardA=await createBoard(A,folderA.id,`Teste integração A ${run}`);
    boardB=await createBoard(B,folderB.id,`Teste integração B ${run}`);
    assert.equal(boardA.proprietario_id,userA);assert.equal(boardB.proprietario_id,userB);
  });
  await test('RLS impede leituras cruzadas e acesso anônimo',async()=>{
    const results=await Promise.all([
      B.from('quadros').select('id').eq('id',boardA.id),A.from('quadros').select('id').eq('id',boardB.id),
      B.from('pastas').select('id').eq('id',folderA.id),A.from('perfis').select('id').eq('id',userB),
    ]);
    for(const result of results) {assert.equal(result.error,null);assert.deepEqual(result.data,[]);}
    await denied(anonymous.from('quadros').select('id').eq('id',boardA.id));
    await denied(anonymous.rpc('criar_pasta',{p_nome:`Anônimo ${run}`}));
  });
  await test('DML direto e funções cruzadas não contornam permissões',async()=>{
    await denied(A.from('quadros').update({titulo:'Bypass'}).eq('id',boardA.id));
    await denied(A.from('quadros').delete().eq('id',boardA.id));
    await denied(B.rpc('atualizar_quadro',{p_id:boardA.id,p_revisao:0,p_operacao_id:randomUUID(),p_titulo:'Ataque',p_pasta_id:null}));
    await denied(B.rpc('iniciar_exclusao_quadro',{p_id:boardA.id,p_revisao:0}));
    await denied(A.rpc('criar_quadro',{p_id:randomUUID(),p_titulo:'FK cruzada',p_operacao_id:randomUUID(),p_pasta_id:folderB.id}));
  });
  // Fixture PNG RGBA 1x1; decodificação validada com Pillow, sem dados pessoais.
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPIjf3zHwAFxwLG3uaTmwAAAABJRU5ErkJggg==','base64');
  const hash=createHash('sha256').update(png).digest('hex');
  let path;
  const fileId=`photo-${run}`;
  await test('Storage privado recebe PNG real e registro confere metadados',async()=>{
    path=`${userA}/${boardA.id}/${hash}`;
    const upload=await A.storage.from(BUCKET).upload(path,png,{contentType:'image/png',upsert:false});
    assert.equal(upload.error,null);
    const wrong=await A.rpc('registrar_arquivo',{p_quadro_id:boardA.id,p_file_id:fileId,p_sha256:hash,p_mime_type:'image/png',p_tamanho_bytes:png.length+1,p_criado_nativo:Date.now()});
    assert.ok(wrong.error);
    const registered=await rpc(A,'registrar_arquivo',{p_quadro_id:boardA.id,p_file_id:fileId,p_sha256:hash,p_mime_type:'image/png',p_tamanho_bytes:png.length,p_criado_nativo:Date.now()});
    assert.equal(registered.sha256,hash);
  });
  await test('Storage impede download/upload cruzado e download anônimo',async()=>{
    await denied(B.storage.from(BUCKET).download(path));
    await denied(anonymous.storage.from(BUCKET).download(path));
    await denied(B.storage.from(BUCKET).upload(`${userA}/${boardA.id}/${'b'.repeat(64)}`,png,{contentType:'image/png',upsert:false}));
    const hidden=await B.from('arquivos_quadro').select('file_id').eq('quadro_id',boardA.id);
    assert.equal(hidden.error,null);assert.deepEqual(hidden.data,[]);
  });
  const scene={type:'excalidraw',version:2,source:'excalidraw-cloud-test',appState:{viewBackgroundColor:'#ffffff'},elements:[{
    id:`image-${run}`,type:'image',x:10,y:10,width:100,height:100,angle:0,strokeColor:'transparent',backgroundColor:'transparent',
    fillStyle:'solid',strokeWidth:1,strokeStyle:'solid',roughness:1,opacity:100,groupIds:[],frameId:null,roundness:null,
    seed:1,version:1,versionNonce:1,isDeleted:false,boundElements:null,updated:Date.now(),link:null,locked:false,
    fileId,status:'saved',scale:[1,1],crop:null,
  }]};
  await test('Salvar cena e rejeitar revisão antiga, mantendo idempotência imediata',async()=>{
    const operation=randomUUID();
    const args={p_id:boardA.id,p_revisao:0,p_operacao_id:operation,p_conteudo:scene};
    const saved=await rpc(A,'salvar_quadro',args);assert.equal(saved.revisao,1);
    const repeat=await rpc(A,'salvar_quadro',args);assert.equal(repeat.revisao,1);
    const conflict=await denied(A.rpc('salvar_quadro',{...args,p_operacao_id:randomUUID()}));assert.equal(conflict.code,'40001');
    boardA=saved;
  });
  await test('Cliente limpo sem cache recupera cena e bytes íntegros',async()=>{
    const clean=makeClient(env.CLOUD_TEST_JWT_A);
    const stored=await clean.from('quadros').select('*').eq('id',boardA.id).single();
    assert.equal(stored.error,null);assert.deepEqual(stored.data.conteudo,scene);
    const files=await clean.from('arquivos_quadro').select('*').eq('quadro_id',boardA.id);
    assert.equal(files.error,null);assert.equal(files.data.length,1);
    const downloaded=await clean.storage.from(BUCKET).download(path);
    assert.equal(downloaded.error,null);
    assert.equal(createHash('sha256').update(Buffer.from(await downloaded.data.arrayBuffer())).digest('hex'),hash);
  });
  await test('Arquivo ativo não permite overwrite ou remoção',async()=>{
    await denied(A.storage.from(BUCKET).upload(path,png,{contentType:'image/png',upsert:true}));
    // Algumas APIs retornam sucesso vazio em DELETE negado. A prova é o objeto continuar presente.
    await A.storage.from(BUCKET).remove([path]);
    const stillThere=await A.storage.from(BUCKET).download(path);assert.equal(stillThere.error,null);
  });
  await test('Excluir pasta preserva quadro e incrementa revisão',async()=>{
    await rpc(A,'excluir_pasta',{p_id:folderA.id});
    const r=await A.from('quadros').select('pasta_id,revisao').eq('id',boardA.id).single();
    assert.equal(r.error,null);assert.equal(r.data.pasta_id,null);assert.equal(r.data.revisao,2);
    trackedFolders.splice(trackedFolders.findIndex(f=>f.id===folderA.id),1);
  });
} catch {
  failed=true;
} finally {
  // Só remove os UUIDs criados por esta execução; nenhum recurso preexistente é tocado.
  for(const {client,id} of trackedBoards) {
    try {
      const selected=await client.from('quadros').select('id,revisao,proprietario_id,estado').eq('id',id).maybeSingle();
      if(selected.error) throw new Error('Seleção de limpeza falhou');
      if(!selected.data) {report.cleanup.push({kind:'quadro',status:'absent'});continue;}
      const q=selected.data;
      await rpc(client,'iniciar_exclusao_quadro',{p_id:id,p_revisao:q.revisao});
      const prefix=`${q.proprietario_id}/${id}`;
      let cleanupPages=0;
      for(;;) {
        if(++cleanupPages>10) throw new Error('Limpeza sem progresso ou além do limite da fixture');
        const listed=await client.storage.from(BUCKET).list(prefix,{limit:100,offset:0});
        if(listed.error) throw new Error('Listagem de limpeza falhou');
        if(!listed.data.length) break;
        const removed=await client.storage.from(BUCKET).remove(listed.data.map(o=>`${prefix}/${o.name}`));
        if(removed.error) throw new Error('Remoção de limpeza falhou');
      }
      await rpc(client,'finalizar_exclusao_quadro',{p_id:id});
      report.cleanup.push({kind:'quadro',status:'removed'});
    } catch {failed=true;report.cleanup.push({kind:'quadro',id,status:'failed: retomar exclusão pela aplicação'});}
  }
  for(const {client,id} of trackedFolders) {
    try {await rpc(client,'excluir_pasta',{p_id:id});report.cleanup.push({kind:'pasta',status:'removed'});}
    catch {failed=true;report.cleanup.push({kind:'pasta',id,status:'failed: remover pasta fictícia pela aplicação'});}
  }
  report.finishedAt=new Date().toISOString();
  report.passed=report.tests.filter(t=>t.status==='passed').length;
  report.status=failed?'failed':'passed';
  await mkdir('outputs',{recursive:true});
  await writeFile('outputs/testes-cloud.json',JSON.stringify(report,null,2)+'\n');
  console.log(`Relatório: outputs/testes-cloud.json; ${report.passed} grupos aprovados; estado ${report.status}.`);
  process.exitCode=failed?1:0;
}
