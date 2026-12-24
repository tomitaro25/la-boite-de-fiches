// Inapoi, Esc, tastatura, cititor de ecran, runda intrerupta
const {open,check,end,KEY}=require('./lib');(async()=>{
 const p=await open({acasa:1,ls:{...KEY,firstPick:'1',prefs:{levels:['A1'],direction:'mixed',mode:'smart'},wordStats:{'A1-0001':{attempts:2,correct:1,streak:0,mistakeFlag:true}},mistakeIds:['A1-0001']}});p.setDefaultTimeout(4000);
 const w=()=>p.waitForTimeout(600);const back=async()=>{await p.goBack().catch(()=>{});await w()};const st=()=>p.evaluate(()=>[currentTab,exScreen.hidden?'':'runda',navDepth(),navPushed].join());
 const e=async(n,x)=>{const r=await st();check(n,r===x,r)};
 await e('pornire pe Azi','azi,,0,0');
 await p.click('#openSheetBtn');await w();await back();await e('Inapoi inchide Setarile','azi,,0,0');
 await p.click('[data-tab=cuvinte]');await w();await p.click('#openWordListBrowseBtn');await w();await e('lista de cuvinte = 2 niveluri','cuvinte,,2,2');await back();await e('Inapoi: lista -> Cuvinte','cuvinte,,1,1');await back();await e('Inapoi: Cuvinte -> Azi','azi,,0,0');
 await p.click('#openPairMatchBtn');await w();await back();await e('Inapoi: Perechi -> Azi','azi,,0,0');
 await p.click('#practiceBtn');await w();await p.keyboard.press('Escape');await w();await e('Esc inchide „Ce exersezi”','azi,,0,0');
 await p.click('[data-tab=vorbeste]');await w();await p.click('#aiHubContextBtn');await w();await p.click('#aiContextManualBtn');await w();let r=await p.evaluate(()=>navDepth()===navPushed);check('AI > context > lista: istoricul browserului potrivit',r,await st());await back();r=await p.evaluate(()=>currentAiView);check('Inapoi: lista -> context',r==='context',r);await back();await e('Inapoi: context -> Vorbește','vorbeste,,1,1');await back();await e('Inapoi: Azi','azi,,0,0');
 // runda
 await p.click('#goBtn');await w();await e('runda deschisa','azi,runda,1,1');await p.locator('.opt').first().click();await p.waitForTimeout(200);await p.click('#nextBtnBottom');const q=await p.evaluate(()=>roundQuestions[currentIndex].id);await back();await e('Inapoi: runda -> Azi','azi,,0,0');
 r=await p.evaluate(()=>goBtn.innerText);check('butonul devine „Continuă”',/Continuă/.test(r),r);await p.click('#goBtn');await w();check('continua cu aceeasi intrebare',await p.evaluate(()=>roundQuestions[currentIndex].id)===q);
 await p.click('.aa-open >> visible=true');await w();await back();await e('Aa in runda: Inapoi inchide doar panoul','azi,runda,1,1');await back();
 await p.click('#mistakesBtn');await w();r=await p.evaluate(()=>({runda:roundQuestions.map(x=>x.id),gresite:mistakeIds}));check('Greșeli: doar cele greșite',r.runda.length>0&&r.runda.every(x=>r.gresite.includes(x)),r);await back();
 await p.click('#verbBtn');await w();check('Verbe: doar verbe',await p.evaluate(()=>roundQuestions.length>3&&roundQuestions.every(x=>x.id.startsWith('VERB'))));await back();
 await p.click('#antsynBtn');await w();check('Antonime: doar antonime/sinonime',await p.evaluate(()=>roundQuestions.length>3&&roundQuestions.every(x=>x.id.startsWith('ANTSYN'))));await back();
 r=await p.evaluate(()=>goBtn.innerText);check('exercitiile scurte nu sterg runda inceputa',/Continuă/.test(r),r);
 // accesibilitate
 const f=await p.evaluate(()=>[...document.querySelectorAll('button,a,input,select,textarea,[tabindex="0"]')].filter(e=>e.closest('.sheet')&&!e.closest('[inert]')).length);check('panouri inchise fara focus',f===0,f);
 const nr=await p.evaluate(()=>[...document.querySelectorAll('span.chip')].filter(c=>!c.closest('#aiContextAutoWordsBox,#aiContextManualWordsList')&&(!c.hasAttribute('role')||c.tabIndex!==0)).map(c=>c.className+c.id));check('toate comutatoarele au rol si focus',!nr.length,nr);
 const fn=await p.evaluate(()=>[...document.querySelectorAll('button,a[href],input:not([type=file]),select,textarea')].filter(b=>!(b.innerText||b.textContent).trim()&&!b.getAttribute('aria-label')&&!b.getAttribute('aria-labelledby')&&!b.labels?.length&&!b.title&&b.id!=='installBannerBtn'/* primeste text cand apare */).map(b=>b.id||b.className));check('butoane si campuri cu nume',!fn.length,fn);
 await p.click('#practiceBtn');await w();await p.focus('.level-chip[data-level="A2"]');await p.keyboard.press('Enter');check('nivel ales din tastatura',await p.evaluate(()=>selectedLevels.has('A2')&&document.querySelector('.level-chip[data-level="A2"]').getAttribute('aria-pressed')==='true'));await p.keyboard.press('Escape');await w();
 await p.evaluate(()=>{selectedDirection='ro-fr';normalRound=null;openExercise('normal')});await w();check('variantele franceze au lang=fr',await p.evaluate(()=>document.querySelectorAll('.opt [lang=fr]').length)===4);
 const pos=()=>p.evaluate(()=>[...document.querySelectorAll('.opt')].map(e=>Math.round(e.getBoundingClientRect().top)).join());const a=await pos();await p.focus('.opt');await p.keyboard.press('Enter');await p.waitForTimeout(200);check('variantele nu sar dupa raspuns',a===await pos(),a);
 check('focus pe Următoarea',await p.evaluate(()=>document.activeElement.id)==='nextBtnBottom');await p.keyboard.press('Enter');check('avanseaza cu 1',await p.evaluate(()=>currentIndex)===1);
 check('fara erori de pagina',!p.errs.length,p.errs);await p.done();
 // primul ecran, telefon nou
 const n=await open({acasa:1});check('telefon nou: „De unde începi?”',await n.evaluate(()=>!firstPick.hidden&&todayMain.hidden));await n.click('[data-first="B1,B2"]');await n.waitForTimeout(500);r=await n.evaluate(()=>[...selectedLevels].join()+(exScreen.hidden?'':' runda')+' '+firstPick.hidden);check('alegerea porneste cu nivelurile alese',/^B1,B2/.test(r)&&/true$/.test(r),r);await n.done();
 end()})();
