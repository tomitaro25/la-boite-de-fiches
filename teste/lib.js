const {chromium}=require('playwright');
const URL=process.env.APP_URL||'http://localhost:8147/index.html';
async function open(o={}){
  const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',...(o.ctx||{})});
  const p=await c.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); p.dialogs=[]; p.on('dialog',d=>{p.dialogs.push(d.message());d.accept()});
  await c.route('**api.anthropic.com/**',r=>r.abort());
  if(o.clock) await p.clock.install({time:new Date(o.clock)});
  if(o.ls) await c.addInitScript(ls=>{ if(sessionStorage.__s) return; sessionStorage.__s=1; for(const k in ls) localStorage.setItem('boitedefiches_'+k, typeof ls[k]==='string'?ls[k]:JSON.stringify(ls[k])); },o.ls);
  if(o.init) await c.addInitScript(o.init);
  await p.goto(URL); await p.waitForTimeout(o.clock?100:350);
  if(!o.acasa) await p.evaluate(()=>openExercise('normal')); // majoritatea testelor pornesc din fisa
  p.done=()=>b.close(); return p;
}
const SPEECH=()=>{ window.__recs=[]; window.__utt=[];
  window.SpeechRecognition=window.webkitSpeechRecognition=class{constructor(){__recs.push(this)} start(){if(window.__throwStart)throw new Error('start');this.on=1} stop(){this.on=0;setTimeout(()=>this.onend&&this.onend(),5)} abort(){this.aborted=1;this.on=0;setTimeout(()=>this.onend&&this.onend(),5)}
    say(t){const r=[{transcript:t,confidence:.9}];r.isFinal=true;this.onresult&&this.onresult({results:[r]});this.on=0;this.onend&&this.onend()} fail(e){this.on=0;this.onerror&&this.onerror({error:e});this.onend&&this.onend()}};
  const s=window.speechSynthesis; s.speak=u=>__utt.push(u); s.cancel=()=>{window.__cancel=(window.__cancel||0)+1}; };
const KEY={claudeApiKey:'sk-ant-test'};
const H={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
const reply=(text,extra={})=>({status:200,contentType:'application/json',headers:H,body:JSON.stringify({content:[{type:'text',text}],stop_reason:'end_turn',...extra})});
async function api(p,handler){p.n=0;p.bodies=[];await p.context().unroute('**api.anthropic.com/**');await p.context().route('**api.anthropic.com/**',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:H});p.n++;const b=r.request().postDataJSON();p.bodies.push(b);await handler(r,b,p.n)})}
let fails=0; const check=(n,ok,info='')=>{ if(!ok)fails++; console.log((ok?'OK   ':'BUG  ')+n+(info!==''?'  -> '+(typeof info==='string'?info:JSON.stringify(info)):'')); };
process.on('unhandledRejection',e=>{console.log('ESEC SCRIPT',e.message.slice(0,400));process.exit(2)});
module.exports={open,SPEECH,KEY,H,reply,api,check,end:()=>{process.exitCode=fails?1:0}};
