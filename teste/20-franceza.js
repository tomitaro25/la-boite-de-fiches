// Reguli proprii francezei + serie, lista proprie, backup, cheie (v43)
const {open,check,end,KEY}=require('./lib');(async()=>{
 let p=await open({ls:{...KEY,theme:'dark',speechRate:'0.8'}});
 const el=await p.evaluate(()=>({asp:['handicap','haut-parleur','hors-d’œuvre','onze','oui','ouistiti','huitième','hérisson','haricots','hautes','Hollande','hiérarchie'].filter(needsElision),mut:['homme','héroïne','hôtel','œil','eau','histoires','habit','hésitation','huître','hameçon'].filter(w=>!needsElision(w)),
   voc:BUILTIN.filter(w=>w.artikel&&/^[aeiouyâàéèêïîôûùœh]/i.test(w.fr)&&!needsElision(w.fr)).map(w=>w.fr).sort().join()}));
 check('h aspirat si onze/oui: fara elidare',!el.asp.length,el.asp);check('h mut: cu elidare',!el.mut.length,el.mut);
 check('exceptiile din vocabular sunt cele 9 confirmate (+ yacht, yen)',el.voc==='hall,hanche,haine,haricot,hasard,hauteur,honte,héro,héros,yacht,yaourt,yen'.split(',').sort().join(),el.voc);
 const c=await p.evaluate(()=>{const f=x=>classifyWord(BUILTIN.find(w=>w.fr===x&&!w.artikel)||{fr:x,artikel:''});return{nu:['noir','autre','premier','peut-être','libre','entre','hier'].filter(x=>f(x)==='verb'),da:['être','aller','voir','prendre','haïr','avoir','finir'].filter(x=>f(x)!=='verb')}});
 check('noir, autre, premier nu sunt verbe',!c.nu.length,c.nu);check('verbele raman verbe',!c.da.length,c.da);
 const g=await p.evaluate(()=>{selectedLevels=new Set(['A1','A2','B1','B2']);selectedDirection='fr-ro';let bad=0,n=0;for(let i=0;i<150;i++){buildRound();for(const q of roundQuestions){const inf=o=>/^a (se |-?și )?\S+/.test(o.value);const d=q.options.filter(o=>o.value!==q.correct.value);if(!inf(q.correct)&&!allWordsById()[q.id].artikel){n++;if(d.every(inf))bad++}}}return{n,bad}});check('raspunsul nu se ghiceste: nu toate cele 3 variante gresite sunt infinitive',g.bad<=g.n*.02,g);
 const art=await p.evaluate(()=>['A2-0474','B1-0066'].map(i=>allWordsById()[i].fr+':'+allWordsById()[i].artikel).join());check('genul: le oignon, la odeur',art==='oignon:le,odeur:la',art);
 const v=await p.evaluate(()=>{const L=(t,pp)=>[...new Set(VERB_ENTRIES.filter(e=>e.tense===t&&e.person===pp).map(e=>buildVerbQuestion(e).questionLabel.replace(/<[^>]*>/g,'')))];return[L('passecompose',2),L('plusqueparfait',5),L('present',2)]});check('timpuri compuse: doar Il / Ils',v[0]=='Il'&&v[1]=='Ils'&&v[2]=='Il/elle/on',v);
 // serie
 const ms=await p.evaluate(()=>[mergeStreak({count:30,lastDate:'2026-07-05'},{count:3,lastDate:'2026-07-08'}),mergeStreak({count:30,lastDate:'2026-07-05'},{count:3,lastDate:'2026-07-20'}),mergeStreak({count:5,lastDate:'2026-07-08'},{count:5,lastDate:'2026-07-08'})].map(x=>x.count));check('serii lipite se unesc, cele cu pauza nu',ms.join()==='33,3,5',ms);
 // backup: setari da, cheie niciodata, istoric la cerere
 const bk=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>backupExportBtn.click())]);return require('fs').readFileSync(await d.path(),'utf8')};
 await p.evaluate(()=>saveAiHistory([{id:5,originalText:'secret-istoric',translatedText:'x',source:'text'}]));
 let b=await bk();check('backup: tema si viteza incluse',/boitedefiches_theme/.test(b)&&/boitedefiches_speechRate/.test(b));check('backup: fara cheie API si fara istoric',!/sk-ant|claudeApiKey|secret-istoric/.test(b));
 await p.evaluate(()=>backupAiHistory.checked=true);b=await bk();check('backup cu bifa: istoric da, cheie nu',/secret-istoric/.test(b)&&!/sk-ant|claudeApiKey/.test(b));
 const q=await open();await q.setInputFiles('#backupFileInput',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(b)});await q.waitForTimeout(1900);check('telefon nou: tema si istoricul se restaureaza',await q.evaluate(()=>document.documentElement.dataset.theme==='dark'&&loadAiHistory().length===1));await q.done();
 await p.evaluate(()=>deleteClaudeKeyBtn.click());check('„Sterge cheia” o scoate',await p.evaluate(()=>localStorage.getItem('boitedefiches_claudeApiKey')===null));
 // butonul Verbe iese din „Doar greseli”
 check('versiunea se vede',/v\d+/.test(await p.evaluate(()=>appVersionLabel.textContent)));check('fara erori de pagina',!p.errs.length,p.errs);await p.done();
 // o cautare exacta apare prima
 p=await open();const s=await p.evaluate(()=>['ete','la maison','coeur','a merge'].map(x=>searchWords(BUILTIN,x)[0].fr));check('potrivirea exacta e prima',s[1]==='maison'&&s[2]==='cœur'&&s[3]==='aller',s);await p.done();
 // profil v42 real (sintetic): nimic pierdut
 const ls=require('./fixture-localStorage-v42.json');p=await open({init:`(()=>{if(sessionStorage.f)return;sessionStorage.f=1;const o=${JSON.stringify(ls)};for(const k in o)localStorage.setItem(k,o[k])})()`});
 const r=await p.evaluate(o=>{const a=JSON.parse(o),m=allWordsById();const k=Object.keys(a);return{n:k.length,lipsa:k.filter(i=>!wordStats[i]).length,necunoscute:k.filter(i=>!m[i]).length,dif:k.filter(i=>wordStats[i]&&(wordStats[i].attempts!==a[i].attempts||wordStats[i].correct!==a[i].correct||wordStats[i].streak!==a[i].streak)).length,my:myWords.length,opt:document.querySelectorAll('.opt').length}},ls.boitedefiches_wordStats);
 check('profil v42: toate statisticile, neschimbate',r.n>150&&!r.lipsa&&!r.necunoscute&&!r.dif&&r.my===1&&r.opt===4,r);check('profil v42: ecranul „De unde începi?” nu apare',await p.evaluate(()=>firstPick.hidden&&!todayMain.hidden));check('profil v42: fara erori',!p.errs.length,p.errs);
 const inainte=await p.evaluate(()=>JSON.stringify(wordStats));await p.setInputFiles('#backupFileInput',__dirname+'/fixture-backup-v42.json');await p.waitForTimeout(1900);check('backup v42 importat: cifrele nu se umfla',await p.evaluate(x=>{const a=JSON.parse(x);return Object.keys(a).every(i=>wordStats[i].attempts===a[i].attempts)},inainte));await p.done();
 end()})();
