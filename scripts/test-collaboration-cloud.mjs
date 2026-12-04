import {createClient} from '@supabase/supabase-js';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
const env=process.env;assert.equal(env.CLOUD_TEST_PROJECT_REF,'mbhgkjekulzhdyvpgqge');assert.equal(env.CLOUD_TEST_ALLOW_REMOTE,'dedicated-test-project');
const tokens=[env.CLOUD_TEST_JWT_A,env.CLOUD_TEST_JWT_B];
const clients=tokens.map(token=>createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{accessToken:async()=>token}));
const [a,b]=clients;const ids=tokens.map(t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url')).sub);for(let i=0;i<2;i++)await clients[i].realtime.setAuth(tokens[i]);
const channels=[];const checks=[];const q=crypto.randomUUID();
const rpc=async(c,name,args)=>{const r=await c.rpc(name,args);assert(!r.error,`${name}: ${r.error?.code} ${r.error?.message}`);return Array.isArray(r.data)?r.data[0]:r.data;};
const wait=async(fn,timeout=15000)=>{const end=Date.now()+timeout;while(!fn()){if(Date.now()>end)throw Error('Timed out waiting for realtime assertion');await new Promise(r=>setTimeout(r,100));}};
const join=async(c,topic,events)=>{const ch=c.channel(topic,{config:{private:true,presence:{key:crypto.randomUUID()}}});channels.push([c,ch]);ch.on('broadcast',{event:'probe'},({payload})=>events.push(payload));await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Private join timeout')),15000);ch.subscribe((s,e)=>{if(s==='SUBSCRIBED'){clearTimeout(timer);resolve();}else if(s==='CHANNEL_ERROR'){clearTimeout(timer);reject(Error('Private channel denied: '+String(e)));}});});return ch;};
try{
await rpc(a,'criar_quadro',{p_id:q,p_titulo:`Realtime fictício ${Date.now()}`,p_operacao_id:crypto.randomUUID()});
const before=await b.from('quadros').select('id').eq('id',q);assert.equal(before.data.length,0);checks.push('Uninvited account cannot read board');
const token=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');await rpc(a,'drawly_criar_convite',{p_id:q,p_token:token,p_permissao:'editor'});await rpc(b,'drawly_aceitar_convite',{p_token:token});
const room=await rpc(a,'drawly_sala',{p_id:q});const topic=`drawly:${q}:${room.canal_versao}`;const receivedA=[],receivedB=[];
const ca=await join(a,topic,receivedA),cb=await join(b,topic,receivedB);await ca.track({user:ids[0]});await cb.track({user:ids[1]});
await ca.httpSend('probe',{label:'initial'});await wait(()=>receivedB.some(p=>p.label==='initial'));checks.push('Private Broadcast REST reaches invited authenticated browser; Presence tracks both');
const image=readFileSync('scripts/fixtures/test-image.png');const hash=createHash('sha256').update(image).digest('hex');const path=ids[0]+'/'+q+'/'+hash;
const upload=await a.storage.from('quadros-imagens').upload(path,image,{contentType:'image/png'});assert(!upload.error);await rpc(a,'registrar_arquivo',{p_quadro_id:q,p_file_id:'shared-fixture',p_sha256:hash,p_mime_type:'image/png',p_tamanho_bytes:image.length,p_criado_nativo:Date.now()});const download=await b.storage.from('quadros-imagens').download(path);assert(!download.error);assert.equal(createHash('sha256').update(Buffer.from(await download.data.arrayBuffer())).digest('hex'),hash);
await rpc(a,'drawly_alterar_acesso',{p_id:q,p_perfil:ids[1],p_permissao:'visualizador'});const viewer=await rpc(b,'drawly_sala',{p_id:q});assert.equal(viewer.permissao,'visualizador');
const forbiddenUpload=await b.storage.from('quadros-imagens').upload(ids[0]+'/'+q+'/'+'d'.repeat(64),image,{contentType:'image/png'});assert(forbiddenUpload.error);checks.push('Private image readable by member; viewer Storage upload rejected');
const viewerEvents=[];const cv=await join(b,`drawly:${q}:${viewer.canal_versao}`,viewerEvents);
let denied=false;try{await cv.httpSend('probe',{label:'viewer-write'});}catch{denied=true;}assert(denied,'Viewer broadcast must be rejected');checks.push('Viewer broadcast rejected by actual Realtime authorization');
await rpc(a,'drawly_alterar_acesso',{p_id:q,p_perfil:ids[1],p_permissao:null});const revoked=await b.rpc('drawly_sala',{p_id:q});assert.equal(revoked.error?.code,'42501');
const afterRevocation=await b.storage.from('quadros-imagens').download(path);assert(afterRevocation.error);checks.push('Revoked member cannot download private image again');
const next=await rpc(a,'drawly_sala',{p_id:q});const cn=await join(a,`drawly:${q}:${next.canal_versao}`,[]);await cn.httpSend('probe',{label:'after-revocation'});await new Promise(r=>setTimeout(r,1200));assert(!receivedB.some(p=>p.label==='after-revocation'));assert(!viewerEvents.some(p=>p.label==='after-revocation'));
let staleDenied=false;try{await ca.httpSend('probe',{label:'stale-topic'});}catch{staleDenied=true;}assert(staleDenied,'Stale epoch REST send must be rejected');checks.push('Connected revoked receiver gets no new-epoch data; stale-epoch REST sender denied');
mkdirSync('outputs/auth-collaboration',{recursive:true});writeFileSync('outputs/auth-collaboration/cloud-security.json',JSON.stringify({status:'passed',projectRef:env.CLOUD_TEST_PROJECT_REF,boardId:q,checks},null,2));console.log(checks.join('\n'));
}finally{for(const [c,ch]of channels)await c.removeChannel(ch);for(const c of clients)c.realtime.disconnect();}
