import {chromium,expect} from '@playwright/test';import {createClient} from '@supabase/supabase-js';import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
const e=process.env,url=e.CLOUD_TEST_APP_URL||'http://127.0.0.1:5182';assert.equal(e.CLOUD_TEST_PROJECT_REF,'mbhgkjekulzhdyvpgqge');assert(['http://127.0.0.1:5182','https://drawly-agu.pages.dev'].includes(url));
const tokens=[e.CLOUD_TEST_JWT_A,e.CLOUD_TEST_JWT_B];const clients=tokens.map(t=>createClient(e.VITE_SUPABASE_URL,e.VITE_SUPABASE_PUBLISHABLE_KEY,{accessToken:async()=>t}));const users=tokens.map(t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url')));const [a,b]=clients;const id=crypto.randomUUID(),checks=[],errors=[];
const rpc=async(c,n,p)=>{const r=await c.rpc(n,p);assert(!r.error,`${n}: ${r.error?.message}`);return Array.isArray(r.data)?r.data[0]:r.data;};
await rpc(a,'criar_quadro',{p_id:id,p_titulo:`Colaboração UI fictícia ${Date.now()}`,p_operacao_id:crypto.randomUUID()});
const browser=await chromium.launch({headless:true,channel:'chrome'});const contexts=[];const pages=[];
const dir='outputs/auth-collaboration';mkdirSync(dir,{recursive:true});
async function exported(p){await p.keyboard.press('Escape');const next=p.waitForEvent('download');await p.locator('.main-menu-trigger').click();await p.getByText('Exportar quadro completo',{exact:true}).click();return JSON.parse(readFileSync(await(await next).path(),'utf8'));}
async function draw(p,tool,x,y,w=100,h=75){await p.getByRole('button',{name:tool,exact:true}).click();await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+w,y+h,{steps:10});await p.mouse.up();}
async function remoteCount(count){await expect.poll(async()=>{const r=await a.from('quadros').select('conteudo').eq('id',id).single();return r.data?.conteudo.elements.filter(x=>!x.isDeleted).length;},{timeout:30000}).toBe(count);}
try{
for(let i=0;i<2;i++){
 const auth=await createClient(e.VITE_SUPABASE_URL,e.VITE_SUPABASE_PUBLISHABLE_KEY).auth.getUser(tokens[i]);assert(!auth.error);
 const session={access_token:tokens[i],refresh_token:'',token_type:'bearer',expires_at:users[i].exp,user:auth.data.user};
 const c=await browser.newContext({viewport:{width:1440,height:1000},storageState:{cookies:[],origins:[{origin:url,localStorage:[{name:'sb-mbhgkjekulzhdyvpgqge-auth-token',value:JSON.stringify(session)}]}]},acceptDownloads:true});await c.addInitScript(()=>{delete window.showOpenFilePicker;delete window.showSaveFilePicker;});contexts.push(c);const p=await c.newPage();p.on('pageerror',x=>errors.push(x.message));pages.push(p);
}
const [p,q]=pages;
await p.goto(url+'/?quadro='+id);await p.getByRole('button',{name:'Retângulo',exact:true}).waitFor();
const other=await browser.newContext({storageState:await contexts[0].storageState(),viewport:{width:1440,height:1000}});const old=await other.newPage();old.on('pageerror',x=>errors.push(x.message));await old.goto(url+'/?quadro='+id);await old.getByRole('button',{name:'Retângulo',exact:true}).waitFor();
await draw(p,'Retângulo',440,320);await p.getByRole('button',{name:'Compartilhar',exact:true}).click();await p.getByRole('button',{name:'Gerar convite',exact:true}).click();const link=p.getByRole('textbox',{name:'Link do convite',exact:true});await expect(link).toHaveValue(/#invite=[a-f0-9]{64}/);const invite=await link.inputValue();await remoteCount(1);await p.getByRole('button',{name:'Fechar compartilhamento',exact:true}).click();
await q.goto(invite);await q.getByRole('button',{name:'Aceitar convite',exact:true}).click();await q.getByRole('button',{name:'Retângulo',exact:true}).waitFor();assert.equal((await exported(q)).elements.length,1);checks.push('Sharing while dirty flushes personal scene before activation; invitee receives it');
await draw(old,'Elipse',800,330);await remoteCount(2);await expect(old.locator('.editor-notice').filter({hasText:'Conflito'})).toHaveCount(0);await expect.poll(async()=>(await exported(q)).elements.length,{timeout:25000}).toBe(2);checks.push('Previously opened personal tab switches to shared RPC safely; no silent overwrite or false conflict');
assert.deepEqual(errors,[]);await other.close();writeFileSync(dir+'/sharing-transition.json',JSON.stringify({status:'passed',url,checks,pageErrors:errors},null,2));console.log(checks.join('\n'));
}catch(error){throw error;}finally{await browser.close();for(const c of clients)c.realtime.disconnect();}
