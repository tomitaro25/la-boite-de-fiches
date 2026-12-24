// vocabularul v52: ID-urile vechi, cuvintele noi, formele feminine, cuvintele vulgare, progresul
const {open,check,end}=require('./lib');const {execSync}=require('child_process');
(async()=>{
 let vechi=null;try{vechi=new Function(execSync('git show bf096eb:vocab-data.js',{cwd:__dirname+'/..',maxBuffer:1e8})+';return VOCAB_DATA')()}catch(e){console.log('INFO fara commitul v51')}
 const st=(n=1)=>({attempts:n,correct:n,streak:n,mistakeFlag:false,lastSeenAt:Date.now()-5*864e5});
 let p=await open({acasa:1,ls:{wordStats:{'B2-0004':st(2),'B1-0070':st(3),'B1-0023':st(1)},prefs:{levels:['A1','A2','B1','B2','C1','C2'],direction:'mixed',mode:'smart'},mistakeIds:['B2-0004','B1-0023']}});
 const V=await p.evaluate(()=>VOCAB_DATA);
 if(vechi){const m=new Map(V.map(r=>[r[0],r]));const rau=vechi.filter(r=>{const n=m.get(r[0]);return !n||n[1]!==r[1]||n[2]!==r[2]||n[3]!==r[3]});check('cele 3.542 vechi: acelasi ID, cuvant, traducere, articol',vechi.length===3542&&!rau.length,rau.slice(0,3))}
 const noi=V.filter(r=>/^FR-/.test(r[0])),fr=V.map(r=>r[1].toLowerCase()),frV=new Set(V.filter(r=>!/^FR-/.test(r[0])).map(r=>r[1].toLowerCase()));
 check('ID-uri unice; cuvintele noi nu dubleaza unele vechi',new Set(V.map(r=>r[0])).size===V.length&&noi.length===135&&!noi.some(r=>frV.has(r[1].toLowerCase()))&&new Set(noi.map(r=>r[1])).size===135);
 check('date corecte: nivel, articol, semn, diacritice',!V.some(r=>r.length!==6||!/^([AB][12]|C[12])$/.test(r[4])||!['','le','la'].includes(r[3])||!/^(v|f:[A-Z0-9]+-\d+)?$/.test(r[5])||/[şţŞŢ]/.test(r[2])));
 let r=await p.evaluate(()=>{const w=activeWords();return{fem:w.some(x=>femBase[x.id]),baza:Object.values(femBase).every(b=>b&&w.includes(b)),n:Object.keys(femBase).length,noi:w.filter(x=>/^FR-/.test(x.id)).length,vulg:w.filter(isVulgar).length,art:getArtNouns().some(x=>femBase[x.id]),jolie:wordStats['B2-0004'].attempts,exersate:getPracticedWords().length,gres:wordsFor('mistakes').length}});
 check('formele feminine nu intra in runde, baza lor da',!r.fem&&r.baza&&r.n===27&&!r.art,r);check('toate cele 135 noi intra in runde',r.noi===135,r.noi);check('progresul vechi ramane (jolie, enfoiré)',r.jolie===2&&r.exersate===3&&r.gres===2,r);
 r=await p.evaluate(()=>{const z=w=>allWordsById()[w];return{v:z('B1-0070').level,s:wordStats['B1-0070'].attempts}});check('vendredi la A1, cu progresul lui',r.v==='A1'&&r.s===3,r);
 check('implicit, cuvintele vulgare raman',r&&await p.evaluate(()=>vulgarOn&&activeWords().filter(isVulgar).length)===9);
 await p.evaluate(()=>document.querySelector('.vulgar-chip[data-vulgar="0"]').click());
 r=await p.evaluate(()=>{let apare=0;for(let i=0;i<40;i++){openExercise('normal');roundQuestions.forEach(q=>{if(q.word&&isVulgar(q.word)||(q.options||[]).some(o=>BUILTIN.some(w=>isVulgar(w)&&w.fr===o.value)))apare++});normalRound=null}return{apare,act:activeWords().filter(isVulgar).length,gres:wordsFor('mistakes').length,st:wordStats['B1-0023'].attempts,bk:/boitedefiches_vulgar/.test(JSON.stringify(backupData(false)))}});
 check('„Nu”: dispar din runde, variante si greseli; progresul ramane; in backup',!r.apare&&!r.act&&r.gres===1&&r.st===1&&r.bk,r);
 await p.reload();await p.waitForTimeout(400);check('alegerea se pastreaza',await p.evaluate(()=>!vulgarOn&&document.querySelector('.vulgar-chip[data-vulgar="0"]').classList.contains('active')));
 r=await p.evaluate(()=>{const f=q=>{const e=document.getElementById('wordSearchInput');e.value=q;e.dispatchEvent(new Event('input'));return document.getElementById('wordSearchResults').innerText};return[f('enfoiré'),f('jolie'),f('écouter')]});
 check('cautarea le gaseste pe toate, cu semn',/cuvânt vulgar/.test(r[0])&&/feminin, vezi joli/.test(r[1])&&/a asculta/.test(r[2]),r);
 r=await p.evaluate(()=>{const w=BUILTIN.find(x=>x.fr==='joli');selectedDirection='fr-ro';round=null;startRound('normal',questionsFor([w],activeWords(),true));const q=roundQuestions[0];const inainte=document.querySelector('.word-note');[...document.querySelectorAll('.opt')].find(b=>decodeURIComponent(b.dataset.value)===q.correct.value).click();return[!!inainte,document.querySelector('.word-note').innerText]});check('femininul apare dupa raspuns',!r[0]&&r[1]==='feminin: jolie',r);
 r=await p.evaluate(()=>[classifyWord({fr:"s'il vous plaît",ro:'vă rog'}),classifyWord({fr:"s'habiller",ro:'a se îmbrăca'})]);check('s’il vous plaît nu e verb',r.join()==='phrase,verb',r);check('fara erori',!p.errs.length,p.errs);await p.done();
 p=await open({acasa:1});await p.evaluate(()=>document.querySelector('.vulgar-chip[data-vulgar="0"]').click());check('utilizator nou: alegerea nu sare peste primul ecran',await p.evaluate(()=>!document.getElementById('firstPick').hidden));await p.done();
 end();})();
