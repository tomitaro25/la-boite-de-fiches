const {open,check,end}=require('./lib');(async()=>{
 const st=ids=>Object.fromEntries(ids.map(i=>[i,{attempts:1,correct:0,streak:0,mistakeFlag:true,lastSeenAt:1}]));
 for(const [n,ids] of [['0 greseli',[]],['1 vocab',['A1-0001']],['3 vocab',['A1-0001','A1-0002','A1-0003']],['4 vocab',['A1-0010','A1-0011','A1-0012','A1-0013']],['6 verbe/antonime',['VERB-present-0-0','VERB-present-1-0','VERB-futur-2-1','VERB-futur-3-1','ANTSYN-ANT-0-A','ANTSYN-ANT-1-A']],['4 vocab + 6 verbe',['A1-0010','A1-0011','A1-0012','A1-0013','VERB-present-0-0','VERB-present-1-0','VERB-futur-2-1','VERB-futur-3-1','ANTSYN-ANT-0-A','ANTSYN-ANT-1-A']]]){
  const p=await open({ls:{mistakeIds:ids,wordStats:st(ids)}});
  await p.evaluate(()=>document.querySelector('.mode-chip[data-mode=mistakes]').click());
  const r=await p.evaluate(()=>({chip:mistakesModeChip.textContent,pool:activeWords().length,card:document.getElementById('card').innerText.slice(0,90).replace(/\n/g,' '),opts:document.querySelectorAll('.opt').length}));
  check(n,ids.length===0||(r.opts===4&&r.pool===ids.length),r);
  if(n==='4 vocab'){ // raspund corect la toate -> urmatoarea runda
    await p.evaluate(()=>{for(const q of roundQuestions)recordAnswer(q.id,true);buildRound()});
    console.log('  dupa rezolvare:',await p.evaluate(()=>document.getElementById('card').innerText.replace(/\n/g,' ')));
    await p.evaluate(()=>document.querySelector('.mode-radio[data-mode=verbe]').click());
    const x=await p.evaluate(()=>({sum:summaryLine.textContent,opts:document.querySelectorAll('.opt').length,card:document.getElementById('card').innerText.slice(0,60)}));check('⚡ Verbe dupa „Doar greseli" porneste verbele',x.opts===4,x);
    await p.reload();await p.waitForTimeout(300);console.log('  dupa repornire:',await p.evaluate(()=>document.getElementById('card').innerText.slice(0,80).replace(/\n/g,' ')));
  } await p.done(); }
 // distractori fr->ro in modul greseli/variante
 end()})();
