// „J'apprends le roumain”: date, intrebari, separarea celor doua limbi, backup, alegerea limbii, asezare
process.env.APP_URL=(process.env.APP_URL||'http://localhost:8147/index.html').replace('index.html','roumain.html');
const {open,SPEECH,check,end}=require('./lib');const fs=require('fs');const IDX=process.env.APP_URL.replace('roumain.html','index.html');
const lsAll=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
(async()=>{
 let p=await open({acasa:1,ctx:{reducedMotion:'reduce'}}); // fara animatia de intrare, care muta fisa cateva clipe
 // datele
 let r=await p.evaluate(()=>{const bad=[],ids=[...RO_VOCAB,...PHRASES.map(x=>[x.id]),...RO_VERBES.map(v=>[v.id]),...RO_FAUX_AMIS].map(x=>x[0]);
  RO_VOCAB.forEach(w=>{if(w.length!==9||!/^RO-\d{4}$/.test(w[0])||!w[1]||!w[2]||!THEMES[w[7]])bad.push(w[0]);if(w[3]==='n'&&!/^[mfn]$/.test(w[4]))bad.push(w[0]);if(/[şţŞŢ]/.test(w.join('')))bad.push('sedila '+w[0])});
  RO_VERBES.forEach(v=>{if(v.pres.length!==6||v.subj.length!==6)bad.push(v.id)});RO_CONFUSIONS.flat().forEach(i=>{if(!WORD_BY_ID[i])bad.push('conf '+i)});RO_FAITS.forEach(f=>{if(!/^https:/.test(f.url)||!f.source)bad.push(f.titre)});
  return{n:RO_VOCAB.length,dub:ids.length-new Set(ids).size,bad}});check('date: campuri, ID-uri unice, fara sedila',!r.bad.length&&!r.dub&&r.n>=600,r);
 // toate intrebarile posibile
 r=await p.evaluate(()=>{const bad={},add=(k,q)=>{const t=q.opts.map(o=>o.html.replace(/<[^>]+>/g,''));const x=[];if(q.opts.filter(o=>o.ok).length!==1)x.push('corecte');if(new Set(t).size!==t.length)x.push('dubluri');if(t.length<(k==='politesse'?2:3))x.push('putine '+t.length);if(t.some(s=>/undefined|null|NaN/.test(s))||/undefined|null|NaN/.test([q.main,q.full,q.rule,q.label].join(' ')))x.push('undefined');if(x.length)(bad[k]=bad[k]||[]).push(x.join()+': '+(q.main+' | '+t.join(' / ')).slice(0,120))};
  let n=0;WORDS.forEach(w=>{for(let i=0;i<4;i++){add('mot',wordQuestion(w));n++}});const kinds={};
  for(const k in TRAINERS){for(let i=0;i<120;i++)TRAINERS[k].build().forEach(q=>{add(k,q);kinds[q.id]=1;n++;skills[q.id]={a:1,c:1,s:3,t:1}})}
  const t={};Object.values(TRAINERS).forEach(x=>t[x.kind]=Object.keys(kinds).filter(i=>i.startsWith(x.kind+':')).length);skills={};return{n,t,bad:Object.fromEntries(Object.entries(bad).map(([k,v])=>[k,[v.length,...v.slice(0,4)]]))}});
 check('intrebari: un singur raspuns bun, variante diferite',!Object.keys(r.bad).length,r);
 // numere si ore, verificate cu valori scrise de mana
 r=await p.evaluate(()=>[numRo(11),numRo(16),numRo(21),numRo(42),numRo(60),numRo(100),numRo(112),numRo(219),numRo(2,1),numRo(12,1),hourRo(1,0),hourRo(3,30),hourRo(3,45),hourRo(12,50),hourRo(12,0),hourRo(2,15),hourRo(6,20),[19,20,100,101,119,120,200,305].map(n=>+needsDe(n)).join('')].join('|'));
 check('numere, ore, „de”',r==='unsprezece|șaisprezece|douăzeci și unu|patruzeci și doi|șaizeci|o sută|o sută doisprezece|două sute nouăsprezece|două|douăsprezece|ora unu|trei și jumătate|patru fără un sfert|unu fără zece|ora douăsprezece|două și un sfert|șase și douăzeci|01100110',r);
 // o runda intreaga, cu o greseala
 check('prima deschidere: ecranul de inceput',await p.evaluate(()=>!firstPick.hidden&&todayMain.hidden));
 await p.click('#firstGo');const first=await p.evaluate(()=>round.questions.map(q=>q.id).sort().join());check('primele cuvinte sunt cele de la inceputul listei',first===Array.from({length:10},(_,i)=>'RO-00'+String(i+1).padStart(2,'0')).join(),first);
 let g=0;for(let i=0;i<40;i++){const x=await p.evaluate(g=>{if(document.body.classList.contains('ended'))return 2;const q=round.questions[round.idx];document.querySelectorAll('[data-i]')[q.opts.findIndex(o=>g?o.ok:!o.ok)].click();nextBtnBottom.click();return 1},g);g=1;if(x===2)break}
 r=await p.evaluate(()=>({t:document.querySelector('.score-big').textContent,s:Object.keys(wordStats).length,m:mistakeIds.length,d:Object.values(dayLog)[0]}));check('runda: scor, statistica, greseala',r.t==='9 sur 10'&&r.s===10&&r.m===1&&r.d===10,r);
 await p.click('#homeBtn');check('acasa: planul si seria',await p.evaluate(()=>todayMain.hidden===false&&streakCount.textContent==='1'&&mistakesCount.textContent==='1'&&planNote.textContent.startsWith('Le programme du jour est fini')));
 const ls=await lsAll(p),str=Object.keys(ls).filter(k=>!k.startsWith('boitedefiches_ro_')&&!['boitedefiches_mode','boitedefiches_fontZoom','boitedefiches_theme','boitedefiches_voiceURIRo'].includes(k));check('romana scrie numai in cheile ei',!str.length,str);
 // Inapoi, Esc
 await p.click('[data-tab=phrases]');await p.click('[data-sit=route]');await p.waitForTimeout(500);await p.goBack();await p.waitForTimeout(450);r=await p.evaluate(()=>[phraseSheet.classList.contains('show'),currentTab]);await p.goBack();await p.waitForTimeout(450);check('Inapoi: panoul, apoi fila',!r[0]&&r[1]==='phrases'&&await p.evaluate(()=>currentTab)==='azi',r);
 // cautare
 r=await p.evaluate(()=>['maison','casele','paine','j’aime','meargă','la mer','oeuf','zzz'].map(q=>(findWords(q)[0]||{}).ro||'-').join('|'));check('cautare: franceza, fara diacritice, forme',r.startsWith('casă|casă|')&&r.includes('|pâine|')&&r.includes('|a merge|')&&/\|ou\|-$/.test(r),r);
 // nimic romanesc in interfata franceza
 r=await p.evaluate(async()=>{const RX=/\b(și|sau|este|sunt|cuvinte|cuvânt|greșel|rundă|azi|apasă|alege|înapoi|setări|închide|următoarea|corect|greșit|ascultă|caută|nivel|progresul|salvează|încă|exersez|ajutor)\b/i;const out=[],see=()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(e.closest('[lang=ro],script,style,.ph,.rule,.fact,#card'))continue;const t=n.textContent.replace(/«[^»]*»/g,'');if(RX.test(t))out.push(t.trim().slice(0,60))}document.querySelectorAll('[aria-label],[placeholder],[title]').forEach(e=>{const t=[e.ariaLabel,e.placeholder,e.title].join(' ');if(RX.test(t))out.push(t)})};
  for(const t of['azi','mots','phrases','progres']){showTab(t);see()}showTab('azi');return{out:[...new Set(out)],lang:document.documentElement.lang}});check('interfata: nimic in romana',!r.out.length&&r.lang==='fr',r);
 // asezare la 100% si 170%, telefon ingust
 for(const [w,z] of [[390,1],[320,1.7]]){await p.setViewportSize({width:w,height:700});const bad=await p.evaluate(async z=>{fontZoom=z;applyZoom();const out=[],ov=(n)=>{document.getAnimations().forEach(a=>a.finish());const W=innerWidth;document.querySelectorAll('body *').forEach(e=>{if(e.closest('svg,[hidden],.sheet:not(.show)')||!e.offsetParent)return;const b=e.getBoundingClientRect();if(b.width&&(b.right>W+1||b.left<-1)&&!e.classList.contains('deco'))out.push(n+' '+(e.id||e.className||e.tagName)+' '+Math.round(b.right))})};
   for(const t of['azi','mots','phrases','progres']){showTab(t);ov(t)}showTab('azi');for(const k in TRAINERS){openExercise(()=>startTrainer(k));for(let i=0;i<6;i++){const q=round.questions[round.idx];document.querySelectorAll('[data-i]')[0].click();ov(k);const f=document.querySelector('.fisa');if(f.scrollHeight>f.clientHeight+2)out.push(k+' taiat '+f.scrollHeight+'/'+f.clientHeight+' '+document.getElementById('rule').textContent.slice(0,50));nextBtnBottom.click()}closeExercise()}fontZoom=1;applyZoom();return[...new Set(out)].slice(0,12)},z);check(`asezare: ${w}px, ${z*100}%`,!bad.length,bad)}
 check('fara erori JavaScript',!p.errs.length,p.errs);await p.done();
 // voce: numai romaneasca
 p=await open({acasa:1,init:SPEECH});await p.evaluate(()=>{availableRomanianVoices=[];say('casă');say('casă')});r=await p.evaluate(()=>__utt.length);check('fara voce romana: un singur mesaj, nicio voce straina',r===0&&p.dialogs.length===1&&/roumaine/.test(p.dialogs[0]),p.dialogs);
 await p.click('[data-tr=oreille]');check('Écouter fara voce: duce la reglaje',await p.evaluate(()=>settingsSheet.classList.contains('show')&&exScreen.hidden));await p.done();
 // franceza si romana, cot la cot
 const fr={wordStats:{'A1-0001':{attempts:3,correct:3,streak:3,mistakeFlag:false}},streak:{count:5,lastDate:'2026-01-01'},prefs:{levels:['A1'],direction:'mixed',mode:'smart'}};
 p=await open({acasa:1,ls:fr});await p.click('#firstGo');await p.click('[data-i="0"]');let a=await lsAll(p);check('franceza ramane neatinsa cand inveti romana',a.boitedefiches_wordStats===JSON.stringify(fr.wordStats)&&a.boitedefiches_streak===JSON.stringify(fr.streak)&&!!a.boitedefiches_ro_wordStats);
 await p.goto(IDX);await p.waitForTimeout(400);check('alegerea se tine minte: index duce la romana',/roumain\.html$/.test(p.url()),p.url());
 await p.goto(IDX+'?mode=fr');await p.waitForTimeout(400);check('?mode=fr: franceza, cu progresul ei',/index\.html$/.test(p.url())&&await p.evaluate(()=>typeof openExercise==='function'&&typeof VOCAB_DATA!=='undefined'&&wordStats['A1-0001'].attempts===3&&!Object.keys(wordStats).some(k=>k.startsWith('RO-'))),p.url());
 const ro0=(await lsAll(p)).boitedefiches_ro_wordStats;await p.evaluate(()=>recordAnswer('A1-0002',true));check('romana ramane neatinsa cand inveti franceza',(await lsAll(p)).boitedefiches_ro_wordStats===ro0);
 const bk=await p.evaluate(()=>JSON.stringify({_app:'La Boîte de Fiches',_version:1,_exportedAt:'2026-12-24',data:backupData(true)}));check('backup din franceza: contine ambele limbi, fara cheie',/ro_wordStats/.test(bk)&&/A1-0002/.test(bk)&&!/ApiKey/i.test(bk));
 await p.goto(IDX+'?mode=ro');await p.waitForTimeout(400);check('?mode=ro: romana',/roumain\.html$/.test(p.url()));await p.done();
 // backup pe un telefon nou, importat din pagina romana
 p=await open({acasa:1,ls:{ro_wordStats:{'RO-0100':{attempts:2,correct:2,streak:2,mistakeFlag:false}}}});await p.setInputFiles('#backupFileInput',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(bk)});await p.waitForTimeout(1600);a=await lsAll(p);
 check('import: ambele limbi combinate',/A1-0002/.test(a.boitedefiches_wordStats)&&/RO-0100/.test(a.boitedefiches_ro_wordStats)&&Object.keys(JSON.parse(a.boitedefiches_ro_wordStats)).length===2,Object.keys(a));
 await p.setInputFiles('#backupFileInput',{name:'x.json',mimeType:'application/json',buffer:Buffer.from('{"a":1}')});await p.waitForTimeout(200);check('import: fisier strain refuzat',/pas une sauvegarde/.test(await p.evaluate(()=>backupStatus.textContent)));await p.done();
 // date stricate
 p=await open({acasa:1,ls:{ro_wordStats:'{stricat',ro_prefs:{dir:'<img>',themes:['x'],newPerDay:9999}}});r=await p.evaluate(()=>[storageWarnBanner.style.display,localStorage.boitedefiches_ro_wordStats_corupt,prefs.dir,newPerDay,storageWarnText.textContent.slice(0,20)]);check('date stricate: avertisment in franceza, copie pastrata',r[0]==='flex'&&r[1]==='{stricat'&&r[2]==='mixed'&&r[3]===10&&/^Une partie/.test(r[4]),r);await p.done();
 // versiunea
 const V=f=>fs.readFileSync(__dirname+'/../'+f,'utf8').match(/APP_VERSION = '(v\d+)'/)[1];check('aceeasi versiune in ambele pagini',V('index.html')===V('roumain.js'),V('roumain.js'));
 end();
})();
