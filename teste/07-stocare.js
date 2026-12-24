const {open,check,end}=require('./lib');(async()=>{
 let p=await open();await p.evaluate(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('plin','QuotaExceededError')}});
 await p.locator('.opt').first().click();const m=await p.evaluate(()=>({mem:Object.keys(wordStats).length,disc:Object.keys(JSON.parse(localStorage.boitedefiches_wordStats||'{}')).length,text:document.body.innerText.match(/spațiu|salvat|memorie/i)}));
 check('localStorage plin: avertizare ca progresul nu se salveaza',m.disc>0||m.text,m);await p.done();
 p=await open({ls:{wordStats:'{"A1-0001":{"attempts":3'}});await p.locator('.opt').first().click();
 let r=await p.evaluate(()=>localStorage.boitedefiches_wordStats+' | chei: '+Object.keys(localStorage).join());check('date corupte: copia veche pastrata',/corupt|old/.test(r),r);await p.done();
 for(const [k,v] of [['wordStats','null'],['mistakeIds','null'],['myWords','null'],['mistakeIds','{}'],['aiHistory','null'],['prefs','{"levels":["ZZ"]}'],['streak','null'],['prefs','{"levels":["A1"],"mode":"xx","direction":"yy"}']]){p=await open({ls:{[k]:v}});
  await p.locator('.opt').first().click({timeout:1000}).catch(()=>{});await p.evaluate(()=>{loadAiHistory().length}).catch(e=>p.errs.push(e.message));check(k+'='+v,!p.errs.length&&await p.locator('.opt').count()===4,(p.errs[0]||'')+' | '+(await p.locator('#card').innerText()).slice(0,50).replace(/\n/g,' '));await p.done()}
 p=await open();const q=await p.context().newPage();await q.goto(p.url());await q.waitForTimeout(400);
 await p.evaluate(()=>{recordAnswer('A1-0001',true);myWords.push({id:'MYWORDS-1',fr:'a',ro:'b',level:'MYWORDS'});saveMyWords()});await q.evaluate(()=>{recordAnswer('A1-0002',true);myWords.push({id:'MYWORDS-2',fr:'c',ro:'d',level:'MYWORDS'});saveMyWords()});r=await p.evaluate(()=>Object.keys(JSON.parse(localStorage.boitedefiches_wordStats)).join()+' / '+localStorage.boitedefiches_myWords);check('doua file: progresul ambelor ramane',r.includes('0001')&&r.includes('0002'),r);await p.done();
 p=await open({ls:{claudeApiKey:'sk-ant-x',aiHistory:[{id:1}]}});await p.evaluate(()=>(closeExercise(),showTab('vorbeste')));await p.locator('#aiHubHistoryBtn').click();await p.waitForTimeout(200);check('istoric AI cu intrare incompleta',!p.errs.length,p.errs[0]||'');await p.done();
 end()})();
