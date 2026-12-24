// planul zilei: scadente, cuvinte noi, plafoane, progres vechi, ziua urmatoare, backup
const {open,check,end}=require('./lib');
const fix=require('./fixture-localStorage-v42.json');
const DAY=864e5, T='2026-12-24T10:00:00', now=+new Date(T);
const prefs=(o={})=>({levels:['A1'],direction:'fr-ro',mode:'smart',...o});
const plan=p=>p.evaluate(()=>{const x=planToday();return{due:x.due.length,late:x.late.length,n:x.newLeft,done:x.doneToday,tomorrow:x.tomorrow}});
// raspunde la toata runda; corect(i) hotaraste raspunsul
const run=(p,wrong=0)=>p.evaluate(wrong=>{let n=0,k=0;while(!document.body.classList.contains('ended')&&n++<200){const q=roundQuestions[currentIndex];const bad=!q.tries&&k++<wrong;
  [...document.querySelectorAll('.opt')].find(b=>(decodeURIComponent(b.dataset.value)===q.correct.value)!==bad).click();nextQuestion()}return round.base},wrong);
const old=(n,f)=>Object.fromEntries(Array.from({length:n},(_,i)=>['A1-'+String(i+1).padStart(4,'0'),{attempts:3,correct:3,streak:3,mistakeFlag:false,lastSeenAt:now-30*DAY,...f}]));
(async()=>{
 await Promise.all([
 (async()=>{ // cont nou
  const p=await open({acasa:1,clock:T,ls:{prefs:prefs()}});
  check('cont nou: 10 noi, nimic de repetat',JSON.stringify(await plan(p))==='{"due":0,"late":0,"n":10,"done":0,"tomorrow":0}',await plan(p));
  check('planul e pe Azi',/0\s*de repetat\s*10\s*noi\s*0\s*exersate azi/.test(await p.innerText('#planNums')),await p.innerText('#planNums'));
  await p.click('#goBtn');const ids=await p.evaluate(()=>round.questions.map(q=>q.id));
  check('runda are doar cele 10 cuvinte noi, din primele 200',new Set(ids).size===10&&await p.evaluate(ids=>{const f=new Set(freqOrderedWords.slice(0,200).map(w=>w.id));return ids.every(i=>f.has(i))},ids),ids);
  await run(p,2);const e=await p.innerText('#card');
  check('la final: planul e gata, cu ce urmeaza maine',/8 din 10/.test(e)&&/Gata pe azi\. Mâine: \d+ de repetat · 10 noi/.test(e)&&/Încă o rundă/.test(e),e.slice(0,250));
  await p.click('#exCloseBtn');check('Azi arata planul gata',/Încă o rundă/.test(await p.innerText('#goBtn'))&&/Gata pe azi/.test(await p.innerText('#planNote'))&&(await plan(p)).done===10);
  await p.click('#goBtn');const again=await run(p);check('runda in plus merge si dupa plan',again===15,again);
  const st=await p.evaluate(()=>Object.values(wordStats));check('campurile planului sunt valide',st.every(s=>s.fs>0&&s.fd>=1&&s.fd<=10&&s.f0>0));
  check('greselile revin a doua zi',st.filter(s=>s.mistakeFlag).every(s=>s.fs<1.5));
  await p.clock.setFixedTime(new Date(now+DAY));await p.evaluate(()=>showTab('azi'));const d=await plan(p);check('a doua zi: iar 10 noi si repetarile scadente',d.n===10&&d.due>0&&d.done===0,d);
  check('fara erori JS',!p.errs.length,p.errs);await p.done();})(),
 (async()=>{ // pauza lunga, plafon, date vechi
  const p=await open({acasa:1,clock:T,ls:{prefs:prefs(),wordStats:old(150)}});let d=await plan(p);
  check('pauza lunga: cel mult 60 de repetari',d.due===60&&d.late===90,d);check('maine continua cu restul',d.tomorrow===60,d);
  await p.click('#goBtn');const m=await p.evaluate(()=>round.questions.filter(q=>wordStats[q.id]).length);check('runda: 10 repetari si 5 noi',m===10,m);
  await run(p);d=await plan(p);check('planul scade cu ce ai facut',d.due===50&&d.n===5&&d.done===15,d);
  await p.evaluate(()=>closeExercise());await p.evaluate(()=>document.querySelector('.new-chip[data-new="0"]').click());
  check('0 cuvinte noi',(await plan(p)).n===0&&await p.evaluate(()=>JSON.parse(localStorage.boitedefiches_prefs).newPerDay)===0);
  await p.evaluate(()=>document.querySelector('.mode-chip[data-mode="random"]').click());
  check('la intamplare: fara plan',await p.evaluate(()=>planBox.hidden&&newPerDayBox.hidden)&&/15 cuvinte/.test(await p.innerText('#goBtn')));await p.done();})(),
 (async()=>{ // cuvinte vechi: bine stiute vs gresite; fara lastSeenAt; niveluri nealese
  const s={'A1-0001':{attempts:9,correct:9,streak:9,mistakeFlag:false,lastSeenAt:now-3*DAY},'A1-0002':{attempts:4,correct:1,streak:0,mistakeFlag:true,lastSeenAt:now-DAY},'A1-0003':{attempts:4,correct:4,streak:4,mistakeFlag:false},
   'A1-0004':{attempts:4,correct:4,streak:4,mistakeFlag:false,lastSeenAt:now-DAY,fs:'5',fd:null,f0:'x'}};
  const p=await open({acasa:1,clock:T,ls:{prefs:prefs(),wordStats:s}});const ids=await p.evaluate(()=>planToday().due.map(w=>w.id));
  check('stiute: raman; gresite sau fara data: de repetat',ids.sort().join()==='A1-0002,A1-0003',ids);
  check('date stricate in campurile planului sunt ignorate',await p.evaluate(()=>!('fs' in wordStats['A1-0004'])&&!('f0' in wordStats['A1-0004'])));
  await p.evaluate(()=>recordAnswer('A1-0003',true));check('raspunsul vechi numarat ca repetare, nu ca nou',(await plan(p)).n===10&&(await plan(p)).done===1);
  await p.evaluate(()=>recordAnswer(VERB_ENTRIES[0].id,true));check('verbele nu consuma planul',(await plan(p)).done===1);await p.done();})(),
 (async()=>{ // profil real v42: nimic pierdut
  const ls=Object.fromEntries(Object.entries(fix).map(([k,v])=>[k.replace('boitedefiches_',''),v]));
  const p=await open({acasa:1,ls});const r=await p.evaluate(raw=>{const a=JSON.parse(raw);const same=Object.keys(a).every(id=>wordStats[id]&&['attempts','correct','streak','mistakeFlag'].every(k=>a[id][k]===undefined||wordStats[id][k]===a[id][k]));planToday();return{same,n:Object.keys(a).length}},ls.wordStats&&typeof ls.wordStats!=='string'?JSON.stringify(ls.wordStats):ls.wordStats);
  check('profil v42: istoricul intact',r.same&&r.n>0,r);await p.done();})(),
 (async()=>{ // backup: campurile planului se combina dupa cea mai recenta folosire
  const p=await open({acasa:1});const r=await p.evaluate(()=>{const m=mergeWordStats({a:{attempts:5,correct:4,streak:1,lastSeenAt:10,fs:2,fd:5,f0:1}},{a:{attempts:4,correct:4,streak:4,lastSeenAt:20,fs:9,fd:4,f0:1}});return m.a});
  check('backup: memoria cea mai recenta',r.fs===9&&r.fd===4&&r.attempts===5,r);await p.done();})()
 ]);end()})();
