/* „Conversație”: traducator fata in fata, comun celor doua pagini. Pagina defineste inainte CV: limbile, textele,
   cererile catre Claude si vocile (index.html: me 'ro', them 'fr'; roumain.js: invers).
   Un singur buton mare comută sensul:
   - microfonul tau pornit: vorbești/scrii -> butonul traduce, rostește în limba lui, apoi pornește singur microfonul
     pentru el. Fără text, butonul trece direct pe ascultare.
   - microfonul pentru el pornit: când a terminat, butonul afișează traducerea și repornește microfonul tau
     (imediat; sau după rostirea traducerii, dacă e activă).
   Recunoașterea din browser se oprește după câteva secunde de liniște: o repornim imediat și lipim textul.
   Microfonul e mereu oprit cât vorbește telefonul. */
let cvState = CV.me;           // me | translating | speaking_them | them | speaking_me, cu codul limbii: 'ro', 'fr'
let cvPaused = false;          // microfonul tau oprit (editare, eroare, aplicație în fundal)
let cvHistory = [];            // {who:'me'|'them'|'phrase', ro, fr, unsure, failed}: textul in cele doua limbi
let cvAddress = 'vous';
let cvGender = '';             // 'm' | 'f' | '': numai unde limba lui cere genul vorbitorului (roumain.html)
let cvReadMe = false;          // rostirea traducerii lui, în limba ta
let cvRec = null, cvRecLang = '', cvRecWanted = false;
let cvCommitted = '', cvSessionFinal = '', cvInterim = '';
let cvLowConfidence = false;
let cvStopResolver = null;
let cvSpeakTimer = null;
let cvRunId = 0;               // invalidează apelurile/rostirile vechi după Nouă/Înapoi
let cvPending = null;          // traducerea replicii lui, în curs
let cvBase = '';               // textul tau existent în câmp când a pornit dictarea
let cvSessionId = 0;           // se schimba doar la „Nouă”: replicile platite nu se pierd la alte intreruperi
let cvQuickEnds = 0;           // porniri esuate la rand ale microfonului (evita repornirea la nesfarsit)
let cvNote = '';               // mesaj de stare temporar (eroare, „nu am auzit nimic”)

function cvLoadPrefs(){
  try{
    const p = JSON.parse(localStorage.getItem(K('convPrefs')) || '{}');
    if(p.address === 'tu' || p.address === 'vous') cvAddress = p.address;
    cvReadMe = !!p.speakRo;
    cvGender = CV.gender && (p.gender === 'm' || p.gender === 'f') ? p.gender : '';
  }catch(e){}
}
function cvSavePrefs(){
  try{ localStorage.setItem(K('convPrefs'), JSON.stringify({ address: cvAddress, speakRo: cvReadMe, ...(cvGender ? { gender: cvGender } : {}) })); }catch(e){}
}
function cvRefreshAddressChips(){
  document.querySelectorAll('.cv-address, .cv-gender').forEach(b => {
    const on = b.dataset.gender ? b.dataset.gender === cvGender : b.dataset.address === cvAddress;
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
  });
}
function cvSR(){ return window.SpeechRecognition || window.webkitSpeechRecognition; }
function cvInput(){ return document.getElementById('cvText'); }

/* ---- recunoașterea vocală, fără oprire automată la pauze ---- */
function cvStartRecognition(lang){
  cvStopRecognition();
  cvRecLang = lang; cvRecWanted = true;
  cvCommitted = ''; cvSessionFinal = ''; cvInterim = ''; cvLowConfidence = false;
  cvQuickEnds = 0;
  cvSpawnRecognizer();
}
function cvSpawnRecognizer(){
  const SR = cvSR();
  if(!SR || !cvRecWanted) return;
  const rec = new SR();
  const startedAt = Date.now();
  cvRec = rec;
  rec.lang = cvRecLang;
  rec.continuous = false;       // pe Android, modul continuu dublează rezultatele; repornim noi
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.onresult = (e)=>{
    if(rec !== cvRec) return;
    let fin = '', inter = '';
    for(let i = 0; i < e.results.length; i++){
      const r = e.results[i];
      if(r.isFinal){
        fin += r[0].transcript + ' ';
        const c = r[0].confidence;
        if(typeof c === 'number' && c > 0 && c < 0.55) cvLowConfidence = true;
      } else inter += r[0].transcript;
    }
    cvSessionFinal = fin; cvInterim = inter;
    if(cvNote && (fin || inter)){ cvNote = ''; cvRender(); }
    cvRenderLive();
  };
  rec.onerror = (e)=>{
    if(rec !== cvRec) return;
    let msg = '';
    if(e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'permission-denied')
      msg = CV.t.micDenied;
    else if(e.error === 'network') msg = CV.t.micNet;
    else if(e.error === 'audio-capture') msg = CV.t.micBusy;
    if(msg){
      cvRecWanted = false; cvNote = msg;
      if(cvRecLang === CV.speech[CV.me]) cvPaused = true;
    }
  };
  rec.onend = ()=>{
    if(rec !== cvRec) return;
    const piece = (cvSessionFinal || cvInterim).trim();
    if(piece) cvCommitted = (cvCommitted + ' ' + piece).trim();
    cvSessionFinal = ''; cvInterim = '';
    cvQuickEnds = (!piece && Date.now() - startedAt < 700) ? cvQuickEnds + 1 : 0;
    if(cvRecWanted && cvQuickEnds >= 4){
      cvRecWanted = false; cvNote = CV.t.micFail;
      if(cvRecLang === CV.speech[CV.me]) cvPaused = true;
    }
    if(cvRecWanted){
      setTimeout(()=>{ if(cvRecWanted && rec === cvRec) cvSpawnRecognizer(); }, 120);
    } else {
      cvRec = null;
      if(cvStopResolver){ const r = cvStopResolver; cvStopResolver = null; r(); }
      else cvRender();
    }
    cvRenderLive();
  };
  try{ rec.start(); }
  catch(e){
    cvRec = null; cvRecWanted = false; cvNote = CV.t.micFail;
    if(cvRecLang === CV.speech[CV.me]) cvPaused = true;
    setTimeout(cvRender, 0);
  }
}
// oprire la cererea utilizatorului: așteptăm ultimul rezultat (maxim 1,5 s)
function cvFinishRecognition(){
  return new Promise(resolve => {
    cvRecWanted = false;
    if(!cvRec){ resolve(cvCommitted.trim()); return; }
    const done = ()=> resolve(cvCommitted.trim());
    cvStopResolver = done;
    const rec = cvRec;
    setTimeout(()=>{
      if(cvStopResolver === done){
        cvStopResolver = null;
        const piece = (cvSessionFinal || cvInterim).trim();
        if(piece) cvCommitted = (cvCommitted + ' ' + piece).trim();
        cvSessionFinal = ''; cvInterim = '';
        try{ rec.abort(); }catch(e){}
        if(cvRec === rec) cvRec = null;
        done();
      }
    }, 1500);
    try{ rec.stop(); }catch(e){ cvStopResolver = null; cvRec = null; done(); }
  });
}
function cvStopRecognition(){
  cvRecWanted = false;
  cvCommitted = cvHeardText(); cvSessionFinal = ''; cvInterim = '';
  if(cvStopResolver){ const r = cvStopResolver; cvStopResolver = null; r(); } // cine astepta textul nu ramane blocat
  if(cvRec){ const r = cvRec; cvRec = null; try{ r.abort(); }catch(e){} }
}
function cvHeardText(){
  return (cvCommitted + ' ' + (cvSessionFinal || '') + ' ' + (cvInterim || '')).replace(/\s+/g,' ').trim();
}

/* ---- microfonul tau ---- */
function cvStartMyMic(){
  cvState = CV.me;
  if(!cvSR()){ cvPaused = true; cvRender(); return; }
  cvPaused = false;
  cvBase = cvInput().value.trim();
  cvStartRecognition(CV.speech[CV.me]);
  cvRender();
}
// pauză (ex. utilizatorul atinge câmpul ca să editeze): textul dictat rămâne în câmp
function cvPauseMyMic(){
  if(cvState !== CV.me || cvPaused || cvBusy) return;
  cvInput().value = (cvBase + ' ' + cvHeardText()).replace(/\s+/g,' ').trim();
  cvStopRecognition();
  cvPaused = true;
  cvRender();
}

/* ---- rostire ---- */
function cvSpeak(lang, text, then){
  cvStopRecognition();
  const myRun = cvRunId;
  clearTimeout(cvSpeakTimer);
  let finished = false;
  const finish = ()=>{
    if(finished || myRun !== cvRunId) return; finished = true;
    clearTimeout(cvSpeakTimer);
    then && then();
  };
  let ok = true;
  if(!('speechSynthesis' in window)) ok = false;
  else ok = CV.say[lang](text, finish) !== false;
  if(!ok){ cvNote = lang === CV.them ? CV.t.noVoiceThem : CV.t.noVoiceMe; finish(); return; }
  // plasă de siguranță: unele browsere nu trimit evenimentul de sfârșit la texte lungi
  const est = 2500 + text.length * 90 / Math.max(0.5, speechRate || 1);
  cvSpeakTimer = setTimeout(function poll(){
    if(!window.speechSynthesis.speaking) finish(); else cvSpeakTimer = setTimeout(poll, 500);
  }, est);
}
function cvInterruptSpeech(){
  cvRunId++;                     // anulează continuarea rostirii curente
  clearTimeout(cvSpeakTimer);
  try{ window.speechSynthesis.cancel(); }catch(e){}
}

/* ---- traducere (Haiku, un singur apel pe replică) ---- */
function cvContextBlock(before){
  const last = (before ? cvHistory.slice(0, cvHistory.indexOf(before)) : cvHistory).filter(h => h.who !== 'phrase' && !h.failed).slice(-6);
  if(!last.length) return '';
  return CV.context.title + '\n' + last.map(h => h.who === 'me'
    ? `${CV.context.me}: ${h[CV.me]}\n(${CV.context.toThem}: ${h[CV.them]})`
    : `${CV.context.them}: ${h[CV.them]}\n(${CV.context.toMe}: ${h[CV.me]})`
  ).join('\n') + '\n\n';
}
// ghilimelele se scot numai cand imbraca tot textul, nu si de la un titlu sau un cuvant citat la capat
function cvUnquote(t){
  t = t.trim();
  const m = t.match(/^(?:"([^"]*)"|„([^„“”"]*)[”“"]|“([^“”]*)”|«\s*([^«»]*?)\s*»)$/);
  return m ? (m[1] ?? m[2] ?? m[3] ?? m[4]).trim() : t;
}
async function cvTranslateMine(text){
  const user = cvContextBlock() + `<${CV.tagMine}>\n${stripDelimiterTags(text, CV.tagMine)}\n</${CV.tagMine}>`;
  const out = await callClaudeConversation(CV.promptMine(cvAddress, cvGender), [{ role:'user', content:user }], 400, 0.2);
  return cvUnquote(out);
}
async function cvTranslateTheirs(text, entry){ // entry: la „Tradu din nou”, contextul e doar ce s-a spus inainte
  const user = cvContextBlock(entry) + `<${CV.tagTheirs}>\n${stripDelimiterTags(text, CV.tagTheirs)}\n</${CV.tagTheirs}>`;
  const out = await callClaudeConversation(CV.promptTheirs, [{ role:'user', content:user }], 500, 0.2);
  // modelul mai scrie si „**NECLAR**” sau „NECLAR: …”; fara semn, traducerea se arata ca nesigura
  const flag = out.trim().match(new RegExp(`^[*_\\s]*(OK|${CV.unsureFlag})(?![\\p{L}])[*_.:\\s–—-]*`, 'iu'));
  const mine = cvUnquote(flag ? out.trim().slice(flag[0].length) : out);
  if(!mine) throw new Error(CV.t.empty);
  return { [CV.me]: mine, unsure: !flag || flag[1].toUpperCase() === CV.unsureFlag };
}

/* ---- jurnalul conversației ---- */
// in franceza, semnul nu ramane singur pe rand
const cvHtml = (lang, t) => lang === 'fr' ? escapeHtml(t).replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : escapeHtml(t);
function cvRenderLog(){
  const log = document.getElementById('cvLog');
  const empty = document.getElementById('cvEmpty');
  log.querySelectorAll('.cv-msg').forEach(n => n.remove());
  empty.style.display = cvHistory.length ? 'none' : 'block';
  cvHistory.forEach((h, idx)=>{
    const div = document.createElement('div');
    div.className = 'cv-msg ' + h.who + (idx === cvHistory.length - 1 ? ' latest' : '');
    if(h.who === 'them'){
      div.innerHTML = `<div class="cv-main" lang="${CV.me}">${cvHtml(CV.me, h[CV.me])}</div>` +
        `<div class="cv-sub" lang="${CV.them}">${cvHtml(CV.them, h[CV.them])}</div>` +
        `<div class="cv-meta">${h.unsure ? `<span class="cv-warn">⚠ ${CV.t.unsure}</span>` : ''}` +
        (h.failed ? `<button class="cv-mini" data-cv-retry="${idx}"${h.busy ? ' disabled' : ''}>${h.busy ? CV.t.translating : CV.t.retry}</button>` : `<button class="cv-mini" data-cv-say-me="${idx}" aria-label="${CV.t.sayMe}">${CV.t.again}</button>`) + '</div>';
    } else {
      div.innerHTML = `<div class="cv-main" lang="${CV.them}">${cvHtml(CV.them, h[CV.them])}</div>` +
        `<div class="cv-sub" lang="${CV.me}">${cvHtml(CV.me, h[CV.me])}</div>` +
        `<div class="cv-meta"><button class="cv-mini" data-cv-say-them="${idx}" aria-label="${CV.t.sayThem}">${CV.t.again}</button></div>`;
    }
    log.appendChild(div);
  });
  if(cvHistory.length) requestAnimationFrame(()=>{ // inceputul ultimei replici, nu capatul paginii: pe ecrane mici traducerea ramanea ascunsa sus
    const sc = log.closest('.sheet-body-scroll'), m = log.querySelector('.latest');
    if(sc && m) sc.scrollTop += m.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
  });
}
function cvAddHistory(entry){ cvHistory.push(entry); cvRenderLog(); }

/* ---- zona de comandă ---- */
function cvRenderLive(){
  if(cvState === CV.them){
    const fin = (cvCommitted + ' ' + cvSessionFinal).trim();
    document.getElementById('cvLive').innerHTML = fin || cvInterim
      ? `${escapeHtml(fin)} <span class="interim">${escapeHtml(cvInterim)}</span>`
      : '<span class="interim">…</span>';
    const lv = document.getElementById('cvLive'); lv.scrollTop = lv.scrollHeight;
  }
  if(cvState === CV.me && !cvPaused){
    cvInput().value = (cvBase + ' ' + cvHeardText()).replace(/\s+/g,' ').trim();
    cvUpdateMainLabel();
  }
}
function cvUpdateMainLabel(){
  const main = document.getElementById('cvMainBtn');
  if(cvState !== CV.me) return;
  const hasText = cvInput().value.trim().length > 0;
  main.innerHTML = `<span>${hasText ? CV.t.sayIt : CV.t.listen}</span>`;
  document.getElementById('cvClearBtn').disabled = !hasText;
}
function cvRender(){
  const dock = document.getElementById('cvDock');
  const stateEl = document.getElementById('cvState');
  const live = document.getElementById('cvLive');
  const input = cvInput();
  const main = document.getElementById('cvMainBtn');
  const theirs = cvState === CV.them || cvState === 'speaking_' + CV.them;
  dock.classList.toggle('mode-them', theirs);
  live.style.display = cvState === CV.them ? 'block' : 'none';
  input.style.display = (cvState === CV.me || cvState === 'translating' && !cvPending) ? 'block' : 'none';
  input.readOnly = cvState !== CV.me;
  input.rows = cvState === CV.me && input.value.trim() ? 3 : 2;
  const listening = cvRecWanted && (cvState === CV.me || cvState === CV.them);
  stateEl.className = 'cv-state' + (listening ? ' listening' : '') + ((cvState === CV.me && cvPaused) || (cvState === CV.them && !cvRecWanted) ? ' paused' : '');
  let label = '', mainLabel = '', mainDisabled = false;
  switch(cvState){
    case CV.me: label = cvNote || (!cvPaused ? CV.t.hearMe : cvSR() ? CV.t.micOff : CV.t.noSR); break;
    case 'translating': label = CV.t.translating; mainLabel = CV.t.translating; mainDisabled = true; break;
    case 'speaking_' + CV.them: label = CV.t.speakingThem; mainLabel = CV.t.listenNow; break;
    case CV.them: label = cvNote || CV.t.hearThem; mainLabel = '✓ ' + CV.t.done; break;
    case 'speaking_' + CV.me: label = CV.t.speakingMe; mainLabel = CV.t.stopAndReply; break;
  }
  stateEl.textContent = label;
  main.disabled = mainDisabled;
  document.getElementById('cvIntroBtn').disabled = cvState === 'translating';
  if(cvState === CV.me) cvUpdateMainLabel(); else { main.innerHTML = `<span>${mainLabel}</span>`; document.getElementById('cvClearBtn').disabled = true; }
  const read = document.getElementById('cvReadToggle');
  read.classList.toggle('active', cvReadMe); read.setAttribute('aria-pressed', cvReadMe);
  read.textContent = cvReadMe ? CV.t.readOn : CV.t.readOff;
  document.getElementById('cvClearBtn').style.visibility = theirs ? 'hidden' : 'visible';
  cvRenderLive();
}

/* ---- butonul mare ---- */
let cvPressedAt = 0;
let cvBusy = false; // cat asteptam ultimul cuvant auzit, o a doua apasare nu face nimic
async function cvMainPress(){
  if(cvBusy || Date.now() - cvPressedAt < 400) return; // apasare dubla
  cvPressedAt = Date.now();
  const myRun = cvRunId;
  switch(cvState){
    case CV.me: {
      cvNote = '';
      let text;
      if(cvPaused) text = cvInput().value.trim();
      else { cvBusy = true; await cvFinishRecognition(); cvBusy = false; if(myRun !== cvRunId) return; text = (cvBase + ' ' + cvCommitted).replace(/\s+/g,' ').trim(); cvInput().value = text; }
      if(!text){ cvStartTheirMic(); return; }         // fără text: ascultăm direct franceza
      cvState = 'translating'; cvRender();
      try{
        if(cvPending) await cvPending;          // replica lui intră în istoric înaintea răspunsului tău
        const session = cvSessionId, out = await cvTranslateMine(text);
        if(session !== cvSessionId) return;
        // ecran blocat sau panou inchis intre timp: traducerea platita ramane in jurnal, nerostita
        if(cvBase === text || myRun === cvRunId) cvBase = '';
        if(cvInput().value.startsWith(text)) cvInput().value = cvInput().value.slice(text.length).trim();
        cvAddHistory({ who:'me', [CV.me]: text, [CV.them]: out });
        if(myRun !== cvRunId){ cvRender(); return; }
        cvState = 'speaking_' + CV.them; cvRender();
        cvSpeak(CV.them, out, ()=> cvStartTheirMic());
      }catch(err){
        if(myRun !== cvRunId) return;
        cvNote = CV.t.failed + ' ' + err.message + ' ' + CV.t.kept;
        cvState = CV.me; cvPaused = true; cvRender();
      }
      break;
    }
    case 'speaking_' + CV.them:
      cvInterruptSpeech(); cvStartTheirMic(); break;
    case CV.them: {
      cvNote = '';
      cvBusy = true;
      const heard = await cvFinishRecognition();
      cvBusy = false;
      const lowConf = cvLowConfidence;
      if(myRun !== cvRunId) return;
      if(!heard){ cvNote = CV.t.heardNothing; cvStartMyMic(); return; }
      const run2 = cvRunId, session = cvSessionId;
      cvPending = (async ()=>{
        let entry;
        try{ const r = await cvTranslateTheirs(heard); entry = { who:'them', [CV.them]: heard, [CV.me]: r[CV.me], unsure: r.unsure || lowConf }; }
        catch(err){ entry = { who:'them', [CV.them]: heard, [CV.me]: `(${CV.t.failed} ${err.message})`, unsure: false, failed: true }; }
        if(session === cvSessionId) cvAddHistory(entry);
        return entry;
      })();
      const pending = cvPending;
      if(!cvReadMe){
        cvStartMyMic();      // microfonul RO pornește imediat, traducerea apare când e gata
        await pending; if(cvPending === pending) cvPending = null;
        cvRender();
      } else {
        cvState = 'translating'; cvRender();
        const entry = await pending; if(cvPending === pending) cvPending = null;
        if(run2 !== cvRunId) return;
        if(entry.failed){ cvStartMyMic(); return; } // mesajul de eroare nu se rosteste
        cvState = 'speaking_' + CV.me; cvRender();
        cvSpeak(CV.me, entry[CV.me], ()=>{ cvStartMyMic(); });
      }
      break;
    }
    case 'speaking_' + CV.me:
      cvInterruptSpeech(); cvStartMyMic(); break;
  }
}
function cvStartTheirMic(){
  cvState = CV.them;
  if(!cvSR()){ cvNote = CV.t.noSRThem; cvState = CV.me; cvPaused = true; cvRender(); return; }
  cvStartRecognition(CV.speech[CV.them]);
  cvRender();
}
function cvSayIntro(){
  if(cvState === 'translating' || cvBusy) return;
  cvKeepHeard();
  cvStopRecognition(); cvInterruptSpeech();
  if(cvState === CV.me && !cvPaused) cvInput().value = (cvBase + ' ' + cvHeardText()).trim();
  cvAddHistory({ who:'phrase', ...CV.intro[cvAddress] });
  cvState = 'speaking_' + CV.them; cvNote = ''; cvRender();
  cvSpeak(CV.them, CV.intro[cvAddress][CV.them], ()=> cvStartTheirMic());
}
// ascultarea franceza e intrerupta (ecran blocat, Deschidere, Ascultă din nou): ce s-a auzit ramane in jurnal
function cvKeepHeard(){
  const heard = cvState === CV.them ? cvHeardText() : '';
  if(heard) cvAddHistory({ who:'them', [CV.them]: heard, [CV.me]: `(${CV.t.interrupted})`, unsure: false, failed: true });
}
function cvStopAll(){
  cvKeepAwake(false);
  cvInterruptSpeech();
  cvKeepHeard();
  if(cvState === CV.me && !cvPaused) cvInput().value = (cvBase + ' ' + cvHeardText()).trim();
  cvStopRecognition();
  cvState = CV.me; cvPaused = true; cvNote = '';
}
// ecranul ramane aprins cat dureaza conversatia (unde browserul stie)
let cvWake = null;
function cvKeepAwake(on){
  if(!on){ if(cvWake) cvWake.release().catch(()=>{}); cvWake = null; return; }
  if(cvWake || !navigator.wakeLock) return;
  navigator.wakeLock.request('screen').then(l => {
    if(!CV.isOpen() || document.hidden){ l.release().catch(()=>{}); return; }
    cvWake = l; l.addEventListener('release', ()=>{ if(cvWake === l) cvWake = null; });
  }).catch(()=>{});
}
function initConversationView(){
  cvInterruptSpeech(); // altfel microfonul asculta ce mai spune telefonul
  cvLoadPrefs(); cvRefreshAddressChips();
  cvNote = '';
  if(!loadClaudeKey().startsWith('sk-ant-')){
    cvState = CV.me; cvPaused = true; cvNote = CV.t.needKey;
    cvRenderLog(); cvRender(); return;
  }
  cvRenderLog(); cvKeepAwake(true);
  cvStartMyMic();                                   // intri în modul: microfonul RO e deja pornit
}

document.getElementById('cvMainBtn').addEventListener('click', cvMainPress);
document.getElementById('cvClearBtn').addEventListener('click', ()=>{
  if(cvState !== CV.me || cvBusy) return;
  cvInput().value = ''; cvBase = ''; cvNote = '';
  cvStartMyMic();                                   // textul șters, microfonul RO pornește din nou
});
document.getElementById('cvReadToggle').addEventListener('click', ()=>{
  cvReadMe = !cvReadMe; cvSavePrefs(); cvRender();
});
document.getElementById('cvState').addEventListener('click', ()=>{
  if(cvState === CV.me && cvPaused && loadClaudeKey().startsWith('sk-ant-')){ cvNote = ''; cvStartMyMic(); }
  else if(cvState === CV.them && !cvRecWanted){ // eroare de microfon cat asculta franceza: reluam, pastrand ce s-a auzit
    const heard = cvCommitted; cvNote = ''; cvStartTheirMic(); cvCommitted = heard; cvRenderLive();
  }
});
// atingerea câmpului de text = editare: microfonul RO intră în pauză, textul rămâne
cvInput().addEventListener('focus', ()=> cvPauseMyMic());
cvInput().addEventListener('input', ()=>{ if(cvState === CV.me) cvUpdateMainLabel(); });
async function cvRetry(h){
  if(!h || h.busy) return;
  h.busy = true; cvRenderLog();
  try{ const r = await cvTranslateTheirs(h[CV.them], h); h[CV.me] = r[CV.me]; h.unsure = r.unsure; h.failed = false; }
  catch(err){ h[CV.me] = `(${CV.t.failed} ${err.message})`; }
  h.busy = false; cvRenderLog();
}
document.getElementById('cvLog').addEventListener('click', (e)=>{
  const again = e.target.closest('[data-cv-retry]');
  if(again){ cvRetry(cvHistory[+again.dataset.cvRetry]); return; }
  const b = e.target.closest('[data-cv-say-me], [data-cv-say-them]');
  if(!b || cvState === 'translating' || cvBusy) return;
  const mine = 'cvSayMe' in b.dataset, h = cvHistory[+(mine ? b.dataset.cvSayMe : b.dataset.cvSayThem)], lang = mine ? CV.me : CV.them;
  cvKeepHeard();
  if(cvState === CV.me && !cvPaused) cvInput().value = (cvBase + ' ' + cvHeardText()).trim();
  cvStopRecognition(); cvInterruptSpeech();
  cvState = 'speaking_' + lang; cvNote = ''; cvRender();
  cvSpeak(lang, h[lang], mine ? cvStartMyMic : cvStartTheirMic);
});
document.getElementById('cvIntroBtn').addEventListener('click', cvSayIntro);
document.querySelectorAll('.cv-address').forEach(b => b.addEventListener('click', ()=>{
  cvAddress = b.dataset.address; cvSavePrefs(); cvRefreshAddressChips();
}));
document.querySelectorAll('.cv-gender').forEach(b => b.addEventListener('click', ()=>{
  cvGender = cvGender === b.dataset.gender ? '' : b.dataset.gender; cvSavePrefs(); cvRefreshAddressChips(); // a doua atingere: fara gen
}));
document.getElementById('cvResetBtn').addEventListener('click', ()=>{
  cvStopAll();
  cvSessionId++;
  cvHistory = []; cvPending = null;
  cvInput().value = ''; cvBase = '';
  cvRenderLog();
  if(loadClaudeKey().startsWith('sk-ant-')){ cvKeepAwake(true); cvStartMyMic(); } else cvRender();
});
// aplicația trece în fundal (ecran blocat, altă aplicație): oprim microfonul și rostirea
document.addEventListener('visibilitychange', ()=>{
  if(!CV.isOpen()) return;
  if(document.hidden){ cvStopAll(); cvRender(); } else cvKeepAwake(true);
});
// scurtătura din iconița aplicației (apăsare lungă -> „Conversație”) deschide direct modulul
function cvOpenFromShortcut(){
  try{
    if(new URLSearchParams(location.search).get('mod') !== 'conversatie') return;
    CV.open(); // fara cheie, deschide pasii pentru cheie
    history.replaceState(null, '', location.pathname);
  }catch(e){}
}
window.addEventListener('load', ()=> setTimeout(cvOpenFromShortcut, 50));
