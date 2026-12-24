const {open,SPEECH,KEY,H,reply,api,check,end}=require('./lib');(async()=>{
 const ws=Object.fromEntries(Array.from({length:20},(_,i)=>['A1-'+String(i+1).padStart(4,'0'),{attempts:3,correct:3,streak:3,lastSeenAt:1}]));
 const go=async(h,ex={})=>{const p=await open({ls:{...KEY,wordStats:ws,...ex},init:SPEECH});await api(p,h);await p.evaluate(()=>(closeExercise(),showTab('vorbeste')));return p};
 const err=(s,m)=>r=>r.fulfill({status:s,contentType:'application/json',headers:H,body:JSON.stringify({type:'error',error:{type:'x',message:m}})});
 const tr=async(p,ms=700)=>{await p.locator('#aiHubTranslateBtn').click();await p.fill('#aiInputText','Merg acasa');await p.locator('#aiTranslateBtn').click();await p.waitForTimeout(ms);return p.evaluate(()=>({st:aiStatus.textContent,res:aiResultBox.textContent,vis:aiResultSection.style.display}))};
 for(const [n,h] of [['401',err(401,'invalid x-api-key')],['429',err(429,'This request would exceed your organization’s rate limit')],['529',err(529,'Overloaded')],['400 credit',err(400,'Your credit balance is too low to access the Anthropic API.')],['retea',r=>r.abort()],['JSON stricat',r=>r.fulfill({status:200,headers:H,body:'<html>'})]]){
  const p=await go(h);const r=await tr(p,3500);check(n+': mesaj in romana',/cheie|cheia|încearcă|conexiun|aglomerat|limit[ăa] |credit în contul/i.test(r.st),`"${r.st}" (cereri: ${p.n})`);await p.done();}
 let p=await go(r=>r.fulfill(reply('',{content:[]})));let r=await tr(p);check('raspuns gol: semnalat',!!r.st,{...r,istoric:await p.evaluate(()=>loadAiHistory().length)});await p.done();
 p=await go(r=>r.fulfill(reply('',{content:[],stop_reason:'refusal'})));r=await tr(p);check('refuz (stop_reason refusal): semnalat',!!r.st,r);await p.done();
 p=await go(r=>r.fulfill(reply('[FR] Je rentre à la maison et puis',{stop_reason:'max_tokens'})));r=await tr(p);check('raspuns taiat (max_tokens): semnalat',/incomplet|trunchiat|tăiat/i.test(r.st+r.res),r);await p.done();
 p=await go(async r=>{await new Promise(z=>setTimeout(z,300));r.fulfill(reply('Je ne fais que traduire.'))});await p.locator('#aiHubTranslateBtn').click();await p.fill('#aiInputText','Merg');await p.locator('#aiTranslateBtn').dblclick();await p.waitForTimeout(1000);
 r=await p.evaluate(()=>loadAiHistory().length);check('apasare dubla pe Tradu = o cerere',p.n===1,`cereri ${p.n}, intrari istoric ${r}`);await p.done();
 p=await go(async()=>{});await p.clock.install();await p.locator('#aiHubTranslateBtn').click();await p.fill('#aiInputText','Merg');await p.locator('#aiTranslateBtn').click();await p.clock.fastForward('10:00');check('server care nu raspunde: renunta',await p.evaluate(()=>aiStatus.textContent!=='Se traduce...'),'dupa 10 min: '+await p.evaluate(()=>aiStatus.textContent));await p.done();
 // bloc thinking la Sonnet
 const D='[FR] Il me dénigre.\n[RO] El ma face usor.';
 p=await go((r,b)=>{ if(b.model==='claude-sonnet-5')return r.fulfill(reply('',{content:[{type:'thinking',thinking:'',signature:'x'},{type:'text',text:'[FIX] mă denigrează'}]}));
   if(p.n===2)return r.fulfill(reply('#1\n[FR] Il me dénigre.\n[RO] El [UNCERTAIN]ma face usor[/UNCERTAIN].'));return r.fulfill(reply(D))});
 r=await tr(p);check('escaladarea Sonnet merge si cand raspunsul incepe cu bloc thinking',/denigrează/.test(r.res),r.res+' | modele: '+p.bodies.map(b=>b.model).join());await p.done();
 // UNCERTAIN pe linie FR/multi si raspuns de retraducere
 p=await go((r,b)=>p.n===2?r.fulfill(reply('#1\n[FR] Il me dénigre.\n[RO] El [UNCERTAIN]ma face usor.')):r.fulfill(reply(p.n===1?D:'x')));r=await tr(p);check('eticheta [UNCERTAIN] neinchisa nu apare pe ecran',!/UNCERTAIN/.test(r.res),r.res);await p.done();
 // Arata traducerea x3
 p=await go((r,b)=>r.fulfill(reply(p.n===1?'1. Je vais.':p.n===2?'1. Merg.':'OK')));await p.locator('#aiHubExerciseBtn').click();await p.fill('#aiExerciseTheme','casa');await p.locator('#aiExerciseGenerateBtn').click();await p.waitForTimeout(600);console.log('INFO exercitiu:',await p.evaluate(()=>aiExerciseStatus.textContent+'|'+aiExerciseTextBox.textContent));for(let i=0;i<3;i++)await p.evaluate(()=>aiExerciseRevealBtn.click());
 r=await p.evaluate(()=>loadAiHistory().length);check('„Arata traducerea" x3 = o intrare in istoric',r===1,r);await p.done();
 // imagine mare
 p=await go(r=>r.fulfill(reply('x')));await p.locator('#aiHubTranslateBtn').click();const big=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=4000;c.height=3000;const x=c.getContext('2d'),d=x.createImageData(4000,3000);for(let i=0;i<d.data.length;i++)d.data[i]=i%4===3?255:Math.random()*255;x.putImageData(d,0,0);return c.toDataURL('image/jpeg',.8).split(',')[1]});
 await p.setInputFiles('#aiImageInput',{name:'f.jpg',mimeType:'image/jpeg',buffer:Buffer.from(big,'base64')});await p.waitForTimeout(800);await p.locator('#aiTranslateBtn').click();await p.waitForTimeout(1500);const sz=(p.bodies[0]?.messages[0].content[0].source.data||'').length;check('poza mare micsorata inainte de trimitere',sz<5e6,`trimis ${(sz/1e6).toFixed(1)} MB base64`);
 await p.locator('#aiImageRemoveBtn').click();await p.done();
 // schimbarea modului in timpul cererii
 p=await go(async(r)=>{await new Promise(z=>setTimeout(z,400));r.fulfill(reply(D))});await p.locator('#aiHubTranslateBtn').click();await p.fill('#aiInputText','Il me dénigre');await p.locator('#aiTranslateBtn').click();await p.evaluate(()=>{closeAiSheet()});await p.waitForTimeout(2500);console.log('INFO panou inchis in timpul cererii: cereri',p.n,await p.evaluate(()=>loadAiHistory().length+' in istoric'));await p.done();
 // doua generari suprapuse „context"
 p=await go(async(r,b,n)=>{const k=n;await new Promise(z=>setTimeout(z,k===1?900:100));r.fulfill(reply('[TEXT1]\nText '+k+'\n[/TEXT1]\n[TEXT2]\nAlt '+k+'\n[/TEXT2]'))},{wordStats:Object.fromEntries(Object.keys(ws).map(k=>[k,{attempts:1,correct:1,streak:1}]))});await p.locator('#aiHubContextBtn').click();await p.locator('#aiContextGenAutoBtn').dblclick();await p.waitForTimeout(1500);r=await p.evaluate(()=>({t:aiContextText1.textContent,h:loadAiHistory().length,cuv:aiContextAutoWordsBox.innerText.replace(/\n/g,' '),ist:loadAiHistory().at(-1).originalText}));check('apasare dubla pe Generează: o cerere, textul corespunde cuvintelor',p.n===1,{n:p.n,...r});await p.done();
 end()})();
