const {open,check,end}=require('./lib');(async()=>{const p=await open();
 const D=await p.evaluate(()=>VERB_DATA);
 const bad=[];
 const eq=(v,t,g,e)=>{g.forEach((x,i)=>{if(x!==e[i])bad.push(`${v} ${t}[${i}] app=${x} asteptat=${e[i]}`)})};
 check('100 de verbe, fara dubluri',D.length===100&&new Set(D.map(v=>v[0])).size===100,D.length);
 // imparfait: din nous-prezent; exceptie etre. Terminatii viitor. (reguli scrise independent)
 const strip=s=>s.replace(/^(me |te |se |nous |vous |m'|t'|s')/,'');
 for(const [inf,pr,im,fu,aux,pp,refl] of D){
  const b=inf.replace(/^(se |s')/,'');const P=refl?pr.map(strip):pr,I=refl?im.map(strip):im,F=refl?fu.map(strip):fu;
  let st=inf==='être'?'ét':P[3].replace(/ons$/,'');const soft=st;
  const i2=x=>/ç$/.test(x)?x.replace(/ç$/,'c'):/ge$/.test(x)?x.slice(0,-1):x;
  eq(inf,'imparfait',I,[st+'ais',st+'ais',st+'ait',i2(st)+'ions',i2(st)+'iez',st+'aient']);
  const irr={'être':'ser','avoir':'aur','aller':'ir','faire':'fer','pouvoir':'pourr','vouloir':'voudr','devoir':'devr','savoir':'saur','voir':'verr','venir':'viendr','devenir':'deviendr','revenir':'reviendr','tenir':'tiendr','obtenir':'obtiendr','mourir':'mourr','souvenir':'souviendr','appeler':'appeller'};
  const fs=irr[b]||b.replace(/e$/,'');eq(inf,'futur',F,['ai','as','a','ons','ez','ont'].map(x=>fs+x));
  if(/er$/.test(b)&&b!=='aller'){let s=b.slice(0,-2),m=s;if(b==='appeler')m='appell';if(/yer$/.test(b))m=s.replace(/y$/,'i');const n=/c$/.test(s)?s.slice(0,-1)+'ç':/g$/.test(s)?s+'e':s;eq(inf,'present',P,[m+'e',m+'es',m+'e',n+'ons',s+'ez',m+'ent']);if(pp!==s+'é')bad.push(inf+' pp '+pp)}
  const ETRE=['aller','venir','devenir','revenir','mourir','arriver','entrer','rester','tomber','retourner','rentrer','partir','sortir','descendre'];
  if((ETRE.includes(b)||refl)!==(aux==='etre'))bad.push(inf+' auxiliar '+aux);
  if(refl){const el=/^[aeiouéêh]/.test(b);const pro=[el?"m'":'me ',el?"t'":'te ',el?"s'":'se ','nous ','vous ',el?"s'":'se '];[pr,im,fu].forEach((t,k)=>t.forEach((f,i)=>{if(!f.startsWith(pro[i]))bad.push(inf+' pronume '+f)}))}
 }
 const pps={être:'été',avoir:'eu',faire:'fait',pouvoir:'pu',vouloir:'voulu',devoir:'dû',savoir:'su',voir:'vu',prendre:'pris',venir:'venu',devenir:'devenu',revenir:'revenu',dire:'dit',écrire:'écrit',lire:'lu',mettre:'mis',connaître:'connu',mourir:'mort',croire:'cru',boire:'bu',suivre:'suivi',vivre:'vécu',tenir:'tenu',obtenir:'obtenu',comprendre:'compris',apprendre:'appris',ouvrir:'ouvert',offrir:'offert',découvrir:'découvert',rire:'ri',conduire:'conduit',détruire:'détruit',battre:'battu',finir:'fini',choisir:'choisi',réfléchir:'réfléchi',partir:'parti',sortir:'sorti',dormir:'dormi',sentir:'senti',servir:'servi',vendre:'vendu',attendre:'attendu',entendre:'entendu',perdre:'perdu',répondre:'répondu',rendre:'rendu',descendre:'descendu','se souvenir':'souvenu'};
 D.forEach(v=>{if(pps[v[0]]&&pps[v[0]]!==v[5])bad.push(v[0]+' participiu '+v[5])});
 check('forme simple, participii si auxiliare vs. reguli independente',!bad.length,bad.slice(0,20));
 // prezentul neregulat: afisat pentru verificare
 const cf=await p.evaluate(()=>{const out=[];const AX={passecompose:AUX_FORMS,plusqueparfait:AUX_IMPARFAIT};const bad=[];let n=0;for(const [k,T] of Object.entries(AX))for(const v of VERB_DATA)for(let i=0;i<6;i++){n++;const f=composedForm(T,v[4],v[5],v[6],i);const a=T[v[4]][i];const pro=v[6]?[/^[eé]/.test(a)?"m'":'me ',/^[eé]/.test(a)?"t'":'te ',/^[eé]/.test(a)?"s'":'se ','nous ','vous ',/^[eé]/.test(a)?"s'":'se '][i]:'';const e=pro+a+' '+v[5]+(v[4]==='etre'&&i>2?'s':'');if(e!==f)bad.push(f+' / '+e)}return{n,bad,ex:[0,1,2,3,4,5].map(i=>composedForm(AUX_FORMS,'etre','couché',true,i)),ex2:[0,1].map(i=>composedForm(AUX_IMPARFAIT,'etre','couché',true,i))}});check('composedForm: 1200 de forme (6 pers x 2 timpuri x 100)',!cf.bad.length,cf);
 const mort=await p.evaluate(()=>[3,4,5].map(i=>composedForm(AUX_FORMS,'etre','mort',false,i)));console.log('INFO',mort.join());
 const lab=await p.evaluate(()=>{let n=0;const ex=[];VERB_ENTRIES.filter(e=>e.person===0).forEach(e=>{const q=buildVerbQuestion(e);const L=q.questionLabel.replace(/<[^>]*>/g,'');if(needsElision(q.correct.value)?!/J'$/.test(L):!/^Je/.test(L)){n++;if(ex.length<4)ex.push(q.questionLabel.replace(/<[^>]*>/g,'')+' + '+q.correct.value)}});return{n,ex}});check('eticheta „Je" inaintea unei vocale (J\')',lab.n===0,lab);
 const dual=await p.evaluate(()=>{const S=new Set(['descendre','sortir','passer','rentrer','retourner']);let n=0;VERB_ENTRIES.forEach(e=>{const inf=VERB_DATA[e.verbIdx][0];if(S.has(inf)&&(e.tense==='passecompose'||e.tense==='plusqueparfait')){const v=VERB_DATA[e.verbIdx],t=e.tense==='passecompose'?AUX_FORMS:AUX_IMPARFAIT;const w=v[4]==='avoir'?'etre':'avoir';const f=t[w][e.person]+' '+pastParticipleAgreed(v[5],w,e.person,false);if(buildVerbQuestion(e).options.some(o=>o.value===f))n++}});return n});check('verbe cu ambele auxiliare corecte: varianta valida nu e respinsa',dual===0,dual+' din 3000 intrebari');
 // elidare
 const el=await p.evaluate(()=>{const nouns=BUILTIN.filter(w=>w.artikel);return{h:nouns.filter(w=>/^h/i.test(w.fr)).map(w=>formatArticleWord(w)),y:nouns.filter(w=>/^[yw]/i.test(w.fr)||/^(on[zc]|oui|ouis|uhl|ulul|unième|yo)/i.test(w.fr)).map(w=>formatArticleWord(w)),alt:nouns.filter(w=>!/^[a-zâàäéèêëïîôöùûüœæç]/i.test(w.fr)).map(w=>w.fr),n:nouns.filter(w=>needsElision(w.fr)).length,test:['haut-parleur','hors-d’œuvre','hérisson','Hollande','handicap','héros','haricot vert','hall d\'entrée','honte','Île','onze','oui','yaourt','ÉCOLE','hache','haie','hareng','hernie','harcèlement','hall'].map(x=>formatArticleWord({fr:x,artikel:'le'}))}});console.log(JSON.stringify(el));
 const plural=await p.evaluate(()=>BUILTIN.filter(w=>/^(le|la|les|l')\b/i.test(w.fr)&&w.fr.includes(' ')).map(w=>w.id+' '+w.fr+' ['+w.artikel+']').slice(0,20));console.log('fr cu articol inclus',plural.join('; '));
 await p.done();end()})();
