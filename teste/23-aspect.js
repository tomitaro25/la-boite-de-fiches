// Titlul, bannerul la 360 px si 170%, versiunea, fara derulare laterala
const {open,check,end}=require('./lib');(async()=>{
 const st=Object.fromEntries(Array.from({length:25},(_,i)=>['A1-'+String(i+1).padStart(4,'0'),{attempts:2,correct:2,streak:2}]));
 for(const [w,h,z] of [[360,740,1.7],[360,740,1],[390,844,1],[1280,800,1]]){const p=await open({ctx:{viewport:{width:w,height:h}},ls:{fontZoom:String(z),wordStats:st}});await p.waitForTimeout(400);
  const r=await p.evaluate(()=>{const b=document.getElementById('backupReminderBanner'),t=document.querySelector('.brand-title');b.style.display='flex';if(!backupReminderText.textContent)backupReminderText.textContent='Ai exersat 25 de cuvinte și nu ai un backup. Salvează-l acum, ca să nu pierzi progresul.';return{banner:Math.round(b.offsetHeight),card:Math.round(document.getElementById('card').getBoundingClientRect().height),titluTaiat:t.scrollWidth>t.clientWidth+1,lateral:document.documentElement.scrollWidth>innerWidth}});
  check(`${w}px ${z*100}%`,r.banner<h*.35&&r.card>200&&!r.titluTaiat&&!r.lateral,r);await p.done()}
 end()})();
