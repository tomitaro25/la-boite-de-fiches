const {open,check,end}=require('./lib');(async()=>{
 for(const lv of [['A1'],['A2'],['B1'],['B2'],['A1','B1'],['C1']]){
  const p=await open({ls:{prefs:{levels:lv,direction:'fr-ro',mode:'smart',normalLevels:lv}}});
  const r=await p.evaluate(()=>{const seen=new Set();const per=[];for(let k=0;k<30;k++){ if(k)buildRound(); let nw=0; for(const q of roundQuestions){ if(!seen.has(q.id))nw++; seen.add(q.id); recordAnswer(q.id,true);} per.push(nw);} return {distincte:seen.size,din:activeWords().length,noiPeRunda:per.slice(0,10).join(','),benzi:unlockedBandCount,peste4:Object.values(wordStats).filter(s=>s.attempts>4).length,b1:[...seen].filter(i=>i.startsWith('B1')).length}});
  check(lv.join('+')+': 30 runde',r.distincte>=100,r); await p.done(); }
 // selectia reala vs. aparitia primelor cuvinte (frecventa)
 const p=await open({ls:{prefs:{levels:['A2'],direction:'fr-ro',mode:'smart',normalLevels:['A2']}}});
 console.log('A2 prima runda, id-uri:',await p.evaluate(()=>roundQuestions.map(q=>q.id).join(' ')));
 const rep=await p.evaluate(()=>{const c={};for(let k=0;k<200;k++){buildRound();}return 0});
 await p.done();
 // banda A1 cu 1 cuvant ramas
 const ids=Array.from({length:199},(_,i)=>i);const q=await open();
 const z=await q.evaluate(()=>{const b=freqOrderedWords.slice(0,200);b.slice(0,199).forEach(w=>wordStats[w.id]={attempts:5,correct:5,streak:5,mistakeFlag:false});buildRound();const last=b[199].id;return {ultimul:last,inRunda:roundQuestions.some(x=>x.id===last),benziBlocate:unlockedBandCount,stiuteInRunda:roundQuestions.filter(x=>wordStats[x.id]?.streak>=5).length}});console.log('199/200 incercate:',JSON.stringify(z));await q.done();
 end()})();
