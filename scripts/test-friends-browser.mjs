// Duas pessoas em navegadores separados sobre o mesmo PostgreSQL local (PGlite), com as
// migrations reais. Auth e Realtime são substitutos: não valida o Supabase remoto.
// Uso: npm run dev, depois node scripts/test-friends-browser.mjs [pasta-das-imagens] [endereço]
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {chromium} from '@playwright/test';
import {readFile,readdir,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out=process.argv[2];if(out)await mkdir(out,{recursive:true});
const base=process.argv[3]||'http://127.0.0.1:5173';
const db=new PGlite({extensions:{pgcrypto}});
await db.exec(await readFile('supabase/tests/local-bootstrap.sql','utf8'));
for(const f of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile('supabase/migrations/'+f,'utf8'));
const people={ana:crypto.randomUUID(),bia:crypto.randomUUID(),caio:crypto.randomUUID()};
const names={ana:'Ana Prado',bia:'Bia Nunes',caio:'Caio Rocha'};
for(const [k,id] of Object.entries(people))await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,k+'@example.com',{full_name:names[k]}]);
const sockets=new Set();let queue=Promise.resolve();
// Uma consulta por vez: a identidade vale para a conexão inteira.
const as=(id,sql,params=[])=>{const job=queue.then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id??'']);
  if(id!=='admin')await db.exec('set role '+(id?'authenticated':'anon'));else await db.query("select set_config('request.jwt.claim.sub','',false)");
  try{return (await db.query(sql,params)).rows;}finally{await db.exec('reset role');
    const news=(await db.query('select topic,event from realtime.messages')).rows;await db.query('delete from realtime.messages');
    for(const n of news)for(const s of sockets)if(s.topics.has(n.topic))s.push(n.topic,n.event);}});
  queue=job.catch(()=>undefined);return job;};
const rpc=(id,name,args)=>{const keys=Object.keys(args);return as(id,`select to_jsonb(f) v from public.${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) f`,Object.values(args)).then(r=>r[0]?.v??null);};
const browser=await chromium.launch({channel:'chrome'});const errors=[];let offline=false;
async function open(who,{path='/',w=1280,h=820,theme='light'}={}){
  const id=people[who];
  const user={id,aud:'authenticated',email:who+'@example.com',app_metadata:{},user_metadata:{full_name:names[who]},created_at:new Date().toISOString()};
  const session={access_token:'x.'+Buffer.from(JSON.stringify({sub:id,exp:4102444800})).toString('base64url')+'.x',refresh_token:'r',token_type:'bearer',expires_in:9e6,expires_at:4102444800,user};
  const c=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<600,isMobile:w<600});
  const ref=/https:\/\/([a-z]+)\.supabase/.exec(await readFile('.env.vercel','utf8'))[1];
  await c.addInitScript(([key,s,t])=>{localStorage.setItem(key,s);localStorage.setItem('cloud-theme',t);},[`sb-${ref}-auth-token`,JSON.stringify(session),theme]);
  await c.routeWebSocket(/supabase/,ws=>{const topics=new Map();let array=false;
    const send=(jr,r,t,e,p)=>ws.send(JSON.stringify(array?[jr,r,t,e,p]:{topic:t,event:e,payload:p,ref:r,join_ref:jr}));
    const s={topics,push:(t,e)=>send(topics.get(t),null,'realtime:'+t,'broadcast',{type:'broadcast',event:e,payload:{}})};sockets.add(s);ws.onClose(()=>sockets.delete(s));
    ws.onMessage(async raw=>{const m=JSON.parse(raw);array=Array.isArray(m);const [jr,r,t,e]=array?m:[m.join_ref,m.ref,m.topic,m.event];const topic=t.replace('realtime:','');
      if(e==='phx_join'){const [{ok}]=await as(id,'select public.drawly_canal_permitido($1) ok',[topic]);if(!ok)return send(jr,r,t,'phx_reply',{status:'error',response:{reason:'negado'}});topics.set(topic,jr);}
      if(e==='phx_leave')topics.delete(topic);
      send(jr,r,t,'phx_reply',{status:'ok',response:e==='phx_join'?{postgres_changes:[]}:{}});});});
  await c.route(/supabase\.co/,async route=>{const q=route.request(),u=new URL(q.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if(q.method()==='OPTIONS')return route.fulfill({status:200,headers});if(offline)return route.abort();
    const reply=(json,status=200)=>route.fulfill({status,json,headers});
    try{const name=u.pathname.split('/').pop();
      if(u.pathname.includes('/rpc/'))return reply(await rpc(id,name,q.postDataJSON()??{}));
      if(u.pathname.includes('/auth/'))return reply(user);
      if(!['quadros','pastas','arquivos_quadro'].includes(name))return reply([]);
      const key=u.searchParams.get('id')?'id':u.searchParams.get('quadro_id')?'quadro_id':'';
      const rows=await as(id,`select * from public.${name}`+(key?` where ${key}=$1`:''),key?[u.searchParams.get(key).slice(3)]:[]);
      return reply(q.headers().accept?.includes('object')?rows[0]:rows);
    }catch(error){return reply({message:error.message,code:error.code},400);}});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(who+': '+e.message));await p.goto(base+path);return p;}
const shot=async(p,n)=>{if(out)await p.screenshot({path:`${out}/${n}.png`});const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(over>0)errors.push(`${n}: sobra ${over}px`);};
let count=0;async function test(name,f){try{await f();count++;console.log('PASS '+name);}catch(e){if(out)await ana?.screenshot({path:`${out}/falha.png`});errors.push(name+': '+e.message.split('\n').slice(0,6).join(' | '));console.log('FAIL '+name);}}
const see=(p,t,ms=6000)=>p.getByText(t,{exact:false}).first().waitFor({timeout:ms});
const button=(p,name,exact=true)=>p.getByRole('button',{name,exact});
const until=async(f,ms=6000)=>{for(const end=Date.now()+ms;;){if(await f())return;if(Date.now()>end)throw new Error('não aconteceu: '+f);await new Promise(r=>setTimeout(r,100));}};
const row=(p,nome)=>p.locator('.ranking li',{hasText:nome});
const clockOf=async p=>{const [m,s]=(await p.locator('.timer-face time').innerText()).split(':').map(Number);return m*60+s;};
let ana,bia,link;
try{
  await test('Ana abre Amigos, copia o link e Bia aceita',async()=>{ana=await open('ana');await button(ana,'Amigos').click();await see(ana,'Convide alguém');await shot(ana,'sozinha');
    await button(ana,'Convidar').click();await until(async()=>/\/a\/[0-9a-f]{24}$/.test(await ana.getByLabel('Link de amizade').inputValue()));await shot(ana,'convidar');
    link=await ana.getByLabel('Link de amizade').inputValue();await ana.keyboard.press('Escape');
    bia=await open('bia',{path:link.slice(link.indexOf('/a/'))});await see(bia,'Ana Prado quer adicionar você');await shot(bia,'aceitar');await button(bia,'Aceitar amizade').click();
    await row(bia,'Ana Prado').waitFor();await row(ana,'Bia Nunes').waitFor();});
  await test('Pedido a colega de Space chega ao vivo e é aceito',async()=>{
    const pasta=(await rpc(people.ana,'criar_pasta',{p_nome:'Cursinho'})).id;const code=await rpc(people.ana,'drawly_space_link',{p_id:pasta});
    for(const k of ['bia','caio'])await rpc(people[k],'drawly_space_entrar',{p_codigo:code});
    await rpc(people.ana,'criar_quadro',{p_id:crypto.randomUUID(),p_titulo:'Química',p_operacao_id:crypto.randomUUID(),p_pasta_id:pasta});
    await rpc(people.caio,'drawly_amizade_pedir',{p_perfil:people.ana});await see(ana,'Pedidos de amizade');await shot(ana,'pedido');await button(ana,'Aceitar Caio Rocha').click();await row(ana,'Caio Rocha').waitFor();
    await bia.reload();await button(bia,'Amigos',false).first().click();await button(bia,'Adicionar Caio Rocha').click();await button(bia,'Cancelar pedido a Caio Rocha').waitFor();await button(bia,'Cancelar pedido a Caio Rocha').click();await button(bia,'Adicionar Caio Rocha').waitFor();});
  const enter=async p=>{await button(p,'Início').click();await p.getByRole('button',{name:/^(Abrir )?Química/}).first().click();await button(p,'Timer').click();};
  await test('Ana começa em grupo; Bia é avisada, entra e vê o mesmo tempo',async()=>{await enter(ana);await ana.getByRole('switch').check();await shot(ana,'grupo-antes');await button(ana,'Iniciar').click();
    await see(bia,'Ana Prado começou a estudar');await shot(bia,'aviso');await button(bia,'Entrar').click();await enter2(bia);assert(Math.abs(await clockOf(ana)-await clockOf(bia))<=1);assert(await bia.getByRole('switch').isChecked());await shot(bia,'grupo-dentro');});
  async function enter2(p){await button(p,'Início').click();await p.getByRole('button',{name:/^(Abrir )?Química/}).first().click();await p.getByRole('button',{name:/^Timer, /}).click();}
  await test('Pausar e continuar valem para as duas',async()=>{await button(bia,'Pausar').click();await button(ana,'Continuar').waitFor();await new Promise(r=>setTimeout(r,1500));assert.equal(await clockOf(ana),await clockOf(bia));await button(ana,'Continuar').click();await button(bia,'Pausar').waitFor();});
  await test('Recarregar mantém o grupo e o tempo',async()=>{await bia.reload();await bia.getByRole('button',{name:/^Timer, /}).click();assert(await bia.getByRole('switch').isChecked());assert(Math.abs(await clockOf(ana)-await clockOf(bia))<=1);});
  await test('Desligar a chave tira só uma pessoa, que pode voltar',async()=>{await bia.getByRole('switch').uncheck();await see(bia,'O grupo está estudando');await button(bia,'Pausar').click();await button(bia,'Continuar').waitFor();await shot(bia,'grupo-fora');await button(ana,'Pausar').waitFor();await bia.getByRole('switch').check();await button(bia,'Pausar').waitFor();assert(Math.abs(await clockOf(ana)-await clockOf(bia))<=1);});
  await test('Encerrar vale para todos; o timer seguinte termina e avisa as duas',async()=>{await button(bia,'Encerrar').click();await button(ana,'Iniciar').waitFor();await ana.locator('.study-timer').getByRole('button',{name:'Timer',exact:true}).click();await ana.getByLabel('Duração').fill('0:04');await ana.getByLabel('Duração').blur();await button(ana,'Iniciar').click();await Promise.all([ana,bia].map(p=>see(p,'Tempo encerrado',9000)));});
  await test('Sem conexão o tempo segue só aqui, com aviso',async()=>{await ana.getByRole('switch').uncheck();await button(ana,'Cronômetro').click();assert.equal(await ana.getByRole('switch').count(),0);await button(ana,'Pomodoro').click();await ana.getByRole('switch').check();offline=true;await button(ana,'Iniciar').click();await see(ana,'Sem conexão com o grupo');await button(ana,'Pausar').waitFor();await shot(ana,'sem-conexao');offline=false;await button(ana,'Encerrar').click();});
  await test('Ranking ao vivo, com seis horas de Caio, e períodos',async()=>{await as('admin','delete from public.estudos');await as('admin',`insert into public.estudos(perfil_id,inicio,fim,aberto) select v.p,greatest(now()-v.m*interval '1 minute','-infinity'),now(),v.a from (values($1::uuid,372,true),($2::uuid,95,false),($3::uuid,43,false)) v(p,m,a)`,[people.caio,people.bia,people.ana]);
    await ana.goto(base);await button(ana,'Amigos',false).first().click();await button(ana,'Total').click();await row(ana,'Caio Rocha').getByText('6 h 12 min').waitFor();assert.deepEqual((await ana.locator('.ranking-person .truncate').allInnerTexts()).map(x=>x.split(' ')[0]),['Caio','Bia','Ana']);await shot(ana,'ranking');
    assert.equal(await row(ana,'Bia Nunes').getByText('Estudando agora').count(),0);await button(bia,'Iniciar').click();await row(ana,'Bia Nunes').getByText('Estudando agora').waitFor();});
  await test('Escuro e celular',async()=>{const dark=await open('ana',{theme:'dark'});await button(dark,'Amigos',false).first().click();await button(dark,'Total').click();await row(dark,'Caio Rocha').waitFor();await shot(dark,'ranking-escuro');
    const phone=await open('ana',{w:375,h:780});await button(phone,'Lugares').click();await phone.locator('.phone-places').getByRole('button',{name:'Amigos'}).click();await button(phone,'Total').click();await row(phone,'Caio Rocha').waitFor();await shot(phone,'ranking-celular');
    const [{id:quimica}]=await as('admin',"select id from public.quadros where titulo='Química'");await phone.goto(base+'/?quadro='+quimica);await button(phone,'Mais').click();await phone.getByRole('menuitem',{name:'Todas as ferramentas'}).click();await button(phone,'Timer').click();await phone.getByRole('switch').waitFor();await phone.waitForTimeout(400);await shot(phone,'grupo-celular');});
  await test('Desfazer amizade pede confirmação e some do ranking dos dois',async()=>{await button(ana,'Ações de Caio Rocha').click();await ana.getByRole('menuitem',{name:'Desfazer amizade'}).click();await shot(ana,'desfazer');await button(ana,'Desfazer').click();await until(async()=>await row(ana,'Caio Rocha').count()===0);});
  await test('Convite de Space continua funcionando',async()=>{const [{codigo}]=await as('admin','select codigo from public.convites_pasta');const p=await open('caio',{path:'/s/'+codigo});await see(p,'Cursinho');await button(p,'Entrar no Space').click();await p.getByRole('button',{name:/^(Abrir )?Química/}).first().waitFor();await button(p,'Ações de Cursinho').first().click();await p.getByRole('menuitem').first().click();await shot(p,'pessoas');
    const dona=await open('ana');await button(dona,'Ações de Cursinho').first().click();await dona.getByRole('menuitem',{name:'Convidar pessoas'}).click();await until(async()=>(await dona.getByLabel('Link do Space').inputValue()).includes('/s/'+codigo));await shot(dona,'pessoas-dona');});
  console.log(`${count} testes aprovados.`);if(errors.length){console.log(errors.join('\n'));process.exitCode=1;}
}finally{await browser.close();await db.close();}
