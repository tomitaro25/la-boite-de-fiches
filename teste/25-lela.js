// antrenorul le/la: intrebari, un/une in fata vocalei, reguli, exceptii, istoric separat, backup
const {open,check,end}=require('./lib');
const pick=(p,good)=>p.evaluate(good=>{const q=roundQuestions[currentIndex];[...document.querySelectorAll('.art-btn')].find(b=>(b.dataset.art===q.correct.value)===good).click()},good);
const show=(p,fr)=>p.evaluate(fr=>{const w=BUILTIN.find(x=>x.fr===fr);startRound('art',[{type:'art',id:w.id,word:w,correct:{value:w.artikel}}])},fr);
(async()=>{await Promise.all([(async()=>{
 const p=await open({acasa:1,ls:{prefs:{levels:['A1'],direction:'mixed',mode:'smart'}}});
 await p.click('#artBtn');check('runda de 15, doua butoane',await p.evaluate(()=>round.base===15&&document.querySelectorAll('.art-btn').length===2&&round.questions.every(q=>q.word.level==='A1')));
 await show(p,'table');let x=await p.innerText('#card');check('la consoana: le / la, fara raspuns la vedere',/le\s*masculin\s*la\s*feminin/.test(x)&&!/la table/.test(x)&&!await p.isVisible('#artIcons'),x);
 await pick(p,true);x=await p.innerText('#card');check('dupa raspuns: la table, Corect',/la table/.test(x)&&/Corect/.test(x),x);
 await show(p,'école');x=await p.innerText('#card');check("la vocala: l'école, un / une",/l'école/.test(x)&&/un\s*masculin\s*une\s*feminin/.test(x),x);
 await pick(p,false);x=await p.innerText('#card');check('gresit: une école, revine in runda',/une école/.test(x)&&/Greșit/.test(x)&&await p.evaluate(()=>roundQuestions.length===2),x);
 await p.evaluate(()=>nextQuestion());await pick(p,true);await p.evaluate(()=>nextQuestion());x=await p.innerText('#card');check('final: de retinut cu un/une',/0 din 1/.test(x)&&/une école/.test(x)&&/Rundă nouă/.test(x),x);
 await p.click('#repeatBtn');check('repeta greselile',await p.evaluate(()=>round.base===1&&document.querySelectorAll('.art-btn').length===2));
 const st=await p.evaluate(()=>({a:JSON.parse(localStorage.boitedefiches_artStats),w:Object.keys(wordStats).length,m:mistakeIds.length,plan:planToday().newLeft}));
 check('istoric separat: sensul, greselile si planul neatinse',Object.keys(st.a).length===2&&st.w===0&&st.m===0&&st.plan===10,st);
 await show(p,'table');await p.keyboard.press('2');check('tastatura: 2 = la',await p.evaluate(()=>round.answered&&round.right===1));
 await show(p,'héros');check('h aspirat: le héros, nu un',await p.evaluate(()=>document.querySelector('.art-btn').innerText.startsWith('le')));
 const rule=(...a)=>p.evaluate(a=>a.map(f=>artRule(BUILTIN.find(w=>w.fr===f))),a);
 let r=await rule('nation','silence','plage','voyage','couleur','eau','table');
 check('regula, exceptie si fara regula',/-tion sunt aproape mereu feminine/.test(r[0]||'')&&/^Excepție.*feminine/.test(r[1])&&/^Excepție.*masculine/.test(r[2])&&/-age sunt de obicei masculine/.test(r[3])&&/-eur/.test(r[4])&&/^Excepție/.test(r[5])&&/nu ajută/.test(r[6]),r);
 // pe tot vocabularul: fiecare regula trebuie sa fie adevarata pe cuvintele noastre
 const bad=await p.evaluate(()=>ART_RULES.map(([e,a,s])=>{const x=BUILTIN.filter(w=>w.artikel&&ART_RULES.find(q=>w.fr.endsWith(q[0]))?.[0]===e),ok=x.filter(w=>w.artikel===a).length;return{e,n:x.length,p:x.length?ok/x.length:0,s:!!s}}).filter(o=>o.n<2||o.p<(o.s?.9:.75)));
 check('regulile tin pe vocabular (90% / 75%)',!bad.length,bad);
 const n=await p.evaluate(()=>{const N=getArtNouns();return{n:N.length,rele:N.filter(w=>/^(livre|élève|tour|mars|Angleterre)$/.test(w.fr)).length,reg:N.filter(w=>!/nu ajută/.test(artRule(w))).length}});check('cuvintele cu doua genuri sunt scoase',n.rele===0&&n.n>1800,n);
 const m=await p.evaluate(()=>mergeArtStats({a:{a:3,c:2,s:0,t:5}},{a:{a:2,c:2,s:2,t:9},b:{a:1,c:1,s:1,t:1}}));check('backup: se combina',m.a.a===3&&m.a.s===2&&!!m.b&&await p.evaluate(()=>BACKUP_KEYS.includes('boitedefiches_artStats')&&BACKUP_MERGE_KEYS.includes('boitedefiches_artStats')),m);
 check('fara erori JS',!p.errs.length,p.errs);await p.done()})(),
(async()=>{const p=await open({acasa:1,ls:{prefs:{levels:['MYWORDS']},artStats:'{stricat'}});await p.click('#artBtn');check('niveluri fara substantive: A1+A2; date stricate pastrate separat',await p.evaluate(()=>round.base===15&&localStorage.boitedefiches_artStats_corupt==='{stricat'));await p.done()})(),
...[[390,844,1,'light'],[360,740,1.7,'dark']].map(async([w,h,z,th])=>{const p=await open({acasa:1,ctx:{viewport:{width:w,height:h},deviceScaleFactor:2},ls:{theme:th,fontZoom:String(z),prefs:{levels:['A1']}}});
 const ov=()=>p.evaluate(()=>[...document.querySelectorAll('#card *:not(.deco), #artBtn, #artBtn *')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&!e.closest('svg')&&b.right>innerWidth+1}).map(e=>e.className));
 await p.screenshot({path:`${__dirname}/out/lela-${th}-azi.png`});let o=await ov();await p.click('#artBtn');await show(p,'administration');await p.waitForTimeout(400);await p.screenshot({path:`${__dirname}/out/lela-${th}-1.png`});o=o.concat(await ov());await pick(p,false);await p.waitForTimeout(400);await p.screenshot({path:`${__dirname}/out/lela-${th}-2.png`});o=o.concat(await ov());check('fisa nu taie si nu suprapune textul '+th,await p.evaluate(()=>{const f=document.querySelector('.fisa'),a=f.querySelector('.tag-row').getBoundingClientRect(),b=f.querySelector('.prompt-label').getBoundingClientRect(),s=stamp.getBoundingClientRect();return f.scrollHeight<=f.clientHeight+1&&s.bottom<=b.top+1&&a.bottom<=b.top+1}));check('incape pe ecran '+w+' '+th,!o.length,o);await p.done()})]);end()})();
