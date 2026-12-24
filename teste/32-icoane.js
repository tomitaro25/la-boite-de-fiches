// icoane, previzualizarea linkului: fisierele exista, au marimea declarata, iar cele de instalat umplu patratul
const fs=require('fs'),path=require('path');const {check,end}=require('./lib');const R=path.join(__dirname,'..')+'/';
const png=f=>{if(!fs.existsSync(R+f))return null;const b=fs.readFileSync(R+f);return{w:b.readUInt32BE(16),h:b.readUInt32BE(20),alfa:b[25]===6||b[25]===4,kb:b.length/1024}};
const m=JSON.parse(fs.readFileSync(R+'manifest.json','utf8')),sw=fs.readFileSync(R+'sw.js','utf8');let rau=[];
for(const i of [...m.icons,...m.shortcuts.flatMap(s=>s.icons)]){const p=png(i.src);if(!p||`${p.w}x${p.h}`!==i.sizes||!sw.includes('./'+i.src))rau.push(i.src);if(i.purpose==='maskable'&&p&&p.alfa)rau.push(i.src+' transparent')}
check('manifest: icoane prezente, marime corecta, disponibile offline',!rau.length&&m.icons.length===4,rau);rau=[];
for(const f of ['index.html','roumain.html']){const h=fs.readFileSync(R+f,'utf8');
 for(const [,z,s] of h.matchAll(/<link rel="(?:apple-touch-)?icon"[^>]*?sizes="(\d+x\d+)" href="([^"]+)"/g)){const p=png(s);if(!p||`${p.w}x${p.h}`!==z||!sw.includes('./'+s))rau.push(f+' '+s);if(/apple/.test(s)&&p&&p.alfa)rau.push(s+' transparent')}
 if((h.match(/rel="(?:apple-touch-)?icon"/g)||[]).length!==3)rau.push(f+' linkuri');
 const og=(h.match(/og:image" content="https:\/\/tomitaro25\.github\.io\/la-boite-de-fiches\/([^"]+)/)||[])[1],p=png(og||'x');if(!p||p.w!==1200||p.h!==630||p.kb>300||!/og:image:width" content="1200"/.test(h)||!/og:image:alt/.test(h)||!/summary_large_image/.test(h))rau.push(f+' '+og)}
check('pagini: favicon, icoana Apple opaca, imaginea linkului 1200x630 sub 300 KB',!rau.length,rau);
check('nu a ramas nicio icoana veche',!fs.readdirSync(R).some(f=>/^(icon-|og-image)/.test(f)));end();
