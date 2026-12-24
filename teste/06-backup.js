const {open,check,end}=require('./lib');(async()=>{
 const ws={'A1-0001':{attempts:10,correct:8,streak:5,mistakeFlag:false,lastSeenAt:200}};
 const imp=(d)=>({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({_app:'La Boîte de Fiches',_exportedAt:'2026-01-01',data:Object.fromEntries(Object.entries(d).map(([k,v])=>['boitedefiches_'+k,typeof v==='string'?v:JSON.stringify(v)]))}))});
 const up=async(p,d)=>{await p.setInputFiles('#backupFileInput',imp(d));await p.waitForTimeout(1700)};
 let p=await open({ls:{wordStats:ws,mistakeIds:[]}});
 for(let i=0;i<2;i++)await up(p,{wordStats:ws});
 let r=await p.evaluate(()=>wordStats['A1-0001'].attempts);check('acelasi backup importat de 2 ori nu umfla',r===10,'attempts 10 -> '+r);
 await up(p,{wordStats:{'A1-0001':{attempts:1,correct:0,streak:0,mistakeFlag:true,lastSeenAt:100}},mistakeIds:['A1-0001']});
 r=await p.evaluate(()=>({m:mistakeIds,flag:wordStats['A1-0001'].mistakeFlag}));check('greseala rezolvata nu reapare',r.m.length===0,r);await p.done();
 p=await open();await up(p,{prefs:{levels:['B1','B2'],direction:'ro-fr',mode:'random',normalLevels:['B1','B2']},wordStats:ws,voiceURI:'x'});
 r=await p.evaluate(()=>[...selectedLevels].join());check('telefon nou: nivelurile din backup se restaureaza',r==='B1,B2',r);await p.done();
 p=await open();await p.evaluate(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='boitedefiches_wordStats')throw new DOMException('q','QuotaExceededError');return o.call(this,k,v)}});
 await p.setInputFiles('#backupFileInput',imp({wordStats:ws}));await p.waitForTimeout(300);r=await p.evaluate(()=>backupStatus.textContent);check('import esuat (cota plina) semnalat',!/combinat/i.test(r),r);await p.done();
 // malformate
 for(const [n,d] of [['wordStats cu null',{wordStats:{'A1-0001':null}}],['wordStats = vector',{wordStats:[1,2]}],['wordStats valori text',{wordStats:{'A1-0001':{attempts:'5',correct:'4',streak:'2'}}}],['myWords fara fr',{myWords:[{id:'MYWORDS-1',level:'MYWORDS'}]}],['mistakeIds = text',{mistakeIds:'"abc"'}],['streak {lastDate:"9999-12-31",count:"x"}',{streak:{lastDate:'9999-12-31',count:'x'}}]]){
  p=await open({ls:{prefs:{levels:['A1','MYWORDS'],normalLevels:['A1','MYWORDS'],direction:'mixed',mode:'smart'},wordStats:{'A1-0002':{attempts:1,correct:1,streak:1}}}});await up(p,d);
  const c=await p.evaluate(()=>{const o={};try{selectedLevels=new Set(['MYWORDS','A1']);for(let i=0;i<30;i++){roundSize=900;buildRound()}o.round=document.querySelectorAll('.opt').length}catch(e){o.e=e.message}try{recordAnswer('A1-0001',true);o.st=JSON.stringify(wordStats['A1-0001'])}catch(e){o.e2=e.message}try{renderLevelProgress();getPracticedWords();renderWordList()}catch(e){o.e3=e.message}try{updateMistakesChipLabel();o.m=JSON.stringify(mistakeIds).slice(0,40)}catch(e){o.e4=e.message}o.s=summaryLine.textContent;return o});
  check('import '+n,!p.errs.length&&!c.e&&!c.e2&&!c.e3&&c.round===4,{errs:p.errs.slice(0,2),...c});await p.done()}
 // dublu import streak + local vs importat
 p=await open();r=await p.evaluate(()=>['aiHistory','theme','fontZoom','speechRate','ttsVolume','voiceURIRo','vpRole'].filter(k=>!BACKUP_KEYS.includes('boitedefiches_'+k)));console.log('INFO chei neincluse in backup:',r.join());
 r=await p.evaluate(()=>[mergeStreak({count:30,lastDate:'2026-07-05'},{count:3,lastDate:'2026-07-06'}),mergeWordStats({a:{attempts:3,correct:3,streak:3}},{a:{attempts:5,correct:4,streak:0,mistakeFlag:true}})]);console.log('INFO mergeStreak 30@05 + 3@06:',JSON.stringify(r));await p.done();end()})();
