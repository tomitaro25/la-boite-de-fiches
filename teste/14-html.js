const {open,check,end}=require('./lib');(async()=>{const p=await open();await p.evaluate(()=>openSheet());
 await p.setInputFiles('#fileInput',{name:'a.csv',mimeType:'text/csv',buffer:Buffer.from('french,romana\nzzz<img src=x onerror="window.__rulat=1">,unu\nb,doi\nc,trei\nd,patru')});await p.waitForTimeout(200);console.log(await p.evaluate(()=>uploadStatus.textContent+' '+customWords[0].fr));
 await p.fill('#wordSearchInput','zzz');await p.waitForTimeout(400);check('CSV importat: codul din celula nu ruleaza la cautare',!(await p.evaluate(()=>window.__rulat)));await p.done();end()})();
