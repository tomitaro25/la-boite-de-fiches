const {open,check,end}=require('./lib');(async()=>{
 let r,p;
 // 4 greseli cu sens comun
 p=await open();r=await p.evaluate(()=>{const g={};BUILTIN.forEach(w=>pmRoSenses(w).forEach(s=>(g[s]=g[s]||[]).push(w.id)));const same=Object.values(g).find(a=>a.length>=2);mistakeIds=[...new Set(same)].slice(0,2).concat(['A1-0100','A1-0101']);practiceMode='mistakes';buildRound();return{w:mistakeIds.map(i=>allWordsById()[i].fr+'='+allWordsById()[i].ro),opt:roundQuestions.map(q=>q.options.length)}});check('4 greseli cu sens comun: mereu 4 variante',r.opt.every(x=>x===4),r);await p.done();
 // stergere cuvant propriu
 p=await open();console.log('INFO exista stergere pentru Cuvintele mele:',await p.evaluate(()=>[...document.scripts].some(s=>/myWords\s*=\s*myWords\.filter|myWords\.splice/.test(s.textContent))));
 const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>document.getElementById('templateBtn').click())]);const by=require('fs').readFileSync(await dl.path());check('sablonul CSV are BOM (diacritice corecte in Excel)',by[0]===0xef&&by[1]===0xbb);await p.done();
 // nocivitatea unui JSON corupt: progresul de 500 de cuvinte pierdut la primul raspuns
 const ws=Object.fromEntries(Array.from({length:500},(_,i)=>['A1-'+String(i+1).padStart(4,'0'),{attempts:3,correct:3,streak:3}]));
 p=await open({ls:{wordStats:JSON.stringify(ws).slice(0,-1)}});await p.locator('.opt').first().click();check('JSON trunchiat cu 500 de cuvinte: recuperabil',await p.evaluate(()=>Object.keys(localStorage).some(k=>localStorage[k].includes('A1-0400'))),await p.evaluate(()=>'pe disc raman '+Object.keys(JSON.parse(localStorage.boitedefiches_wordStats)).length));await p.done();
 end()})();
