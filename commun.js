/* Cod comun al celor doua pagini: index.html („Invat franceza”) si roumain.html („J'apprends le roumain”).
   Pagina poate defini inainte `var COMMUN = { prefix, warnWrite, warnRead, claude }`; progresul are chei separate.
   Functiile de aici folosesc variabilele paginii: wordStats, mistakeIds, newPerDay, dayLog, activeWords()... */
const CFG = Object.assign({
  prefix: 'boitedefiches_',
  noRoVoice: 'Nicio voce română găsită pe acest dispozitiv',
  netVoice: ' · rețea',
  pct: '%',
  warnWrite: 'Progresul nu s-a putut salva: spațiul de stocare e plin sau blocat. Salvează un backup acum.',
  warnRead: 'O parte din datele salvate nu s-a putut citi. Originalul a fost păstrat separat; dacă ai un backup, importă-l din Setări → Backup și fișiere.',
  claude: {
    401: 'Cheia API nu e valabilă sau a expirat. Verific-o în „Ajutor — AI”.',
    credit: 'Nu mai ai credit în contul Anthropic. Adaugă credit în Anthropic Console.',
    403: 'Contul Anthropic nu permite această cerere (acces refuzat).',
    404: 'Modelul AI folosit de aplicație nu mai e disponibil. Actualizează aplicația.',
    413: 'Textul sau imaginea e prea mare. Încearcă ceva mai scurt.',
    429: 'Prea multe cereri într-un timp scurt. Așteaptă un minut și încearcă din nou.',
    unreadable: 'Răspunsul de la Claude nu a putut fi citit. Încearcă din nou.',
    busy: 'Serviciul Claude e supraîncărcat sau indisponibil acum. Încearcă din nou peste câteva minute.',
    refused: 'Cererea a fost respinsă',
    timeout: 'Claude nu a răspuns la timp. Încearcă din nou.',
    offline: 'Fără conexiune la Claude. Verifică internetul și încearcă din nou.',
    empty: 'Claude a trimis un răspuns gol. Încearcă din nou.',
    cut: 'Textul e prea lung: răspunsul a fost tăiat la mijloc. Împarte-l în bucăți mai scurte.'
  }
}, window.COMMUN);
const K = (name) => CFG.prefix + name; // cheia de progres a paginii curente

/* ---------- stocare ---------- */
const unsaved = {}; // ce nu a incaput in stocare: backup-ul il ia de aici
function writeStored(key, value){
  const text = JSON.stringify(value);
  try{ localStorage.setItem(key, text); delete unsaved[key]; return true; }
  catch(e){
    unsaved[key] = text;
    showStorageWarning(CFG.warnWrite);
    return false;
  }
}
// Citire validata. Daca textul salvat e stricat, originalul se pastreaza intr-o copie, nu se suprascrie tacut.
function readStored(key, clean, empty){
  let raw = null;
  try{ raw = localStorage.getItem(key); }catch(e){ return empty; }
  if(raw === null) return empty;
  try{
    const v = clean(JSON.parse(raw));
    if(v !== null) return v;
  }catch(e){}
  try{ if(localStorage.getItem(key + '_corupt') === null) localStorage.setItem(key + '_corupt', raw); }catch(e){}
  showStorageWarning(CFG.warnRead);
  return empty;
}
/* ---------- validarea datelor (salvate sau importate): fisierele importate nu sunt de incredere ---------- */
const nonNegNum = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const isPlainObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isSafeId = v => typeof v === 'string' && v.length > 0 && v.length <= 200 && v !== '__proto__';
function cleanWordStats(obj){
  if(!isPlainObject(obj)) return null;
  const out = {};
  Object.keys(obj).forEach(id=>{
    const s = obj[id];
    if(!isSafeId(id) || !isPlainObject(s)) return;
    const c = {};
    // campurile necunoscute (dintr-o versiune mai noua) se pastreaza, daca sunt valori simple
    Object.keys(s).forEach(k=>{ if(k !== '__proto__' && ['number','boolean','string'].includes(typeof s[k])) c[k] = s[k]; });
    c.attempts = nonNegNum(s.attempts); c.correct = Math.min(nonNegNum(s.correct), c.attempts);
    c.streak = nonNegNum(s.streak); c.mistakeFlag = s.mistakeFlag === true;
    if(s.lastSeenAt !== undefined) c.lastSeenAt = nonNegNum(s.lastSeenAt);
    ['fs', 'fd', 'f0'].forEach(k=>{ if(k in c && !(typeof c[k] === 'number' && Number.isFinite(c[k]) && c[k] > 0)) delete c[k]; }); // campurile planului
    out[id] = c;
  });
  return out;
}
function cleanMistakeIds(arr){ return Array.isArray(arr) ? [...new Set(arr.filter(isSafeId))].slice(0, 200) : null; }
function cleanStreak(o){
  if(!isPlainObject(o)) return null;
  return { count: Math.floor(nonNegNum(o.count)), lastDate: /^\d{4}-\d{2}-\d{2}$/.test(o.lastDate) ? o.lastDate : null };
}

/* ---------- planul zilei: FSRS-6 (parametrii impliciti, tinta de retinere 90%) ----------
   Pe langa statistica existenta, fiecare cuvant are fs = stabilitate (zile pana scade retinerea la 90%),
   fd = dificultate (1-10) si f0 = prima intalnire. Sunt campuri in wordStats, deci intra in backup si se
   combina ca restul. Cuvintele exersate inainte de v45 pornesc de la o estimare din istoricul lor. */
const FSRS_W = [0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542];
const REVIEWS_PER_DAY = 60; // dupa o pauza lunga, restantele se impart pe mai multe zile
const clampNum = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const dayNum = (ts)=>{ const d = new Date(ts); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }; // zile LOCALE
const intervalDays = (stab) => clampNum(Math.round(stab), 1, 365);
const recallChance = (days, stab) => Math.pow(1 + (Math.pow(0.9, -1 / FSRS_W[20]) - 1) * days / stab, -FSRS_W[20]);
const startDifficulty = (g) => clampNum(FSRS_W[4] - Math.exp((g - 1) * FSRS_W[5]) + 1, 1, 10);
function memoryOf(s){
  const today = dayNum(Date.now());
  let stab = s.fs, diff = s.fd;
  if(!(stab > 0 && stab <= 36500 && diff >= 1 && diff <= 10)){ // exersat inainte de v45
    stab = s.mistakeFlag && !s.streak ? 0.5 : [1, 2.3, 5, 10, 20, 35][Math.min(5, Math.floor(nonNegNum(s.streak)))];
    diff = clampNum(3 + 6 * (1 - nonNegNum(s.correct) / Math.max(1, nonNegNum(s.attempts))), 1, 10);
  }
  const last = s.lastSeenAt ? Math.min(today, dayNum(s.lastSeenAt)) : today - intervalDays(stab);
  return { stab, diff, elapsed: today - last, due: last + intervalDays(stab) };
}
function nextMemory(m, correct){
  const w = FSRS_W, g = correct ? 3 : 1, { stab: s, diff: d } = m;
  let ns;
  if(m.elapsed === 0){ // a doua oara in aceeasi zi
    const inc = Math.pow(s, -w[19]) * Math.exp(w[17] * (g - 3 + w[18]));
    ns = s * (correct ? Math.max(inc, 1) : inc);
  } else {
    const p = recallChance(m.elapsed, s);
    ns = correct
      ? s * (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - p) * w[10]) - 1))
      : Math.min(s / Math.exp(w[17] * w[18]), w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - p) * w[14]));
  }
  const moved = d - w[6] * (g - 3) * (10 - d) / 9;
  return { stab: clampNum(ns, 0.001, 36500), diff: clampNum(w[7] * (w[4] - Math.exp(3 * w[5]) + 1) + (1 - w[7]) * moved, 1, 10) };
}
function updateMemory(s, correct){
  const g = correct ? 3 : 1;
  const next = s.attempts ? nextMemory(memoryOf(s), correct) : { stab: FSRS_W[g - 1], diff: startDifficulty(g) };
  if(!s.attempts) s.f0 = Date.now();
  s.fs = +next.stab.toFixed(4); s.fd = +next.diff.toFixed(4);
}
// Ce e de facut azi: repetarile scadente (cele mai aproape de uitare primele) si cuvintele noi ramase
function planToday(words = activeWords()){
  const today = dayNum(Date.now()), map = allWordsById();
  let newToday = 0, reviewed = 0; // cuvinte diferite exersate azi, din orice nivel
  Object.keys(wordStats).forEach(id=>{
    const s = wordStats[id], w = map[id];
    if(!w || DIRECTION_AGNOSTIC_LEVELS.has(w.level) || !s.lastSeenAt || dayNum(s.lastSeenAt) !== today) return;
    if(s.f0 && dayNum(s.f0) === today) newToday++; else reviewed++;
  });
  const due = [], fresh = [], rest = [];
  let tomorrow = 0;
  words.forEach(w=>{
    const s = wordStats[w.id];
    if(!s || !s.attempts){ fresh.push(w); return; }
    const m = memoryOf(s);
    if(m.due <= today) due.push({ w, p: recallChance(m.elapsed, m.stab) });
    else { if(m.elapsed) rest.push(w); if(m.due === today + 1) tomorrow++; }
  });
  due.sort((a, b) => a.p - b.p);
  const room = clampNum(REVIEWS_PER_DAY - reviewed, 0, due.length);
  return {
    due: due.slice(0, room).map(x => x.w), late: due.slice(room).map(x => x.w), fresh, rest,
    newLeft: clampNum(newPerDay - newToday, 0, fresh.length),
    doneToday: newToday + reviewed,
    tomorrow: Math.min(REVIEWS_PER_DAY, tomorrow + due.length - room)
  };
}
function planRound(words, size){
  const p = planToday(words);
  if(p.due.length + p.newLeft){
    const news = Math.min(p.newLeft, Math.max(5, size - p.due.length));
    return shuffle(p.due.slice(0, size - news).concat(weightedSample(p.fresh, news)));
  }
  // planul e gata, dar vrei inca o runda: restante, apoi cuvinte nevazute azi, apoi orice
  const out = p.late.slice(0, size);
  [p.rest.concat(newPerDay ? p.fresh : []), words].forEach(list=>{
    if(out.length < size) out.push(...weightedSample(list.filter(w => !out.includes(w)), size - out.length));
  });
  return shuffle(out);
}
function recordAnswer(id, correct){
  noteAnswer();
  if(!wordStats[id]) wordStats[id] = {attempts:0, correct:0, streak:0, mistakeFlag:false};
  if(wordStats[id].streak === undefined) wordStats[id].streak = 0; // migrare date vechi, fara camp streak
  if(wordStats[id].mistakeFlag === undefined) wordStats[id].mistakeFlag = false; // migrare, fara camp mistakeFlag
  updateMemory(wordStats[id], correct); // inainte de attempts/lastSeenAt: are nevoie de starea veche
  wordStats[id].attempts++;
  wordStats[id].lastSeenAt = Date.now();
  if(correct){
    wordStats[id].correct++;
    wordStats[id].streak++; // raspunsuri corecte CONSECUTIVE - reseteaza la orice greseala
    // "iertare": dupa 3 raspunsuri corecte de la ultima greseala, stergem urma rosie -
    // de aici incolo cuvantul se comporta si arata identic cu unul care n-a gresit niciodata
    if(wordStats[id].mistakeFlag && wordStats[id].streak >= 3){
      wordStats[id].mistakeFlag = false;
    }
    const idx = mistakeIds.indexOf(id);
    if(idx !== -1){ mistakeIds.splice(idx, 1); saveMistakes(); }
  } else {
    wordStats[id].streak = 0;
    wordStats[id].mistakeFlag = true;
    const idx = mistakeIds.indexOf(id);
    if(idx !== -1) mistakeIds.splice(idx, 1);
    mistakeIds.unshift(id);
    if(mistakeIds.length > 200) mistakeIds.length = 200;
    saveMistakes();
  }
  saveStats();
}

/* ---------- utile ---------- */
function shuffle(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function csvEscape(v){
  let s = String(v == null ? '' : v);
  if(/^[=+@-]/.test(s)) s = "'" + s; // Excel ar rula valoarea ca formula; la reimport apostroful se scoate
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
}
function downloadBlob(content, filename, type){
  if(/^text\/csv/.test(type || '')) content = '\ufeff' + content; // Excel recunoaste astfel diacriticele
  const blob = new Blob([content], {type});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ---------- serie si jurnal ---------- */
// data LOCALA (nu UTC: intre 00:00 si 02:00 ziua ar fi fost inca cea de ieri)
function localDateStr(d){
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function updateStreak(){
  const now = new Date();
  const today = localDateStr(now);
  const streak = readStored(K('streak'), cleanStreak, {count:0, lastDate:null});
  if(!streak.lastDate || streak.lastDate < today){
    const yesterday = localDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    streak.count = (streak.lastDate === yesterday) ? streak.count + 1 : 1;
    streak.lastDate = today;
    writeStored(K('streak'), streak);
  }
  return streak;
}
// seria afisata: 0 daca ultima zi exersata e mai veche de ieri
function streakNow(){
  const now = new Date(), last = currentStreak && currentStreak.lastDate;
  return last && last >= localDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) ? currentStreak.count : 0;
}
const cleanDayLog = (o)=>{
  if(!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out = {};
  Object.keys(o).filter(k => /^\d{4}-\d\d-\d\d$/.test(k)).sort().slice(-400).forEach(k => { out[k] = Math.floor(nonNegNum(o[k])); });
  return out;
};
const mergeDayLog = (l, i)=>{ const out = { ...l }; Object.keys(i).forEach(k => { out[k] = Math.max(out[k] || 0, i[k]); }); return out; };
function noteAnswer(){
  refreshStreak();
  const d = localDateStr(new Date());
  dayLog[d] = (dayLog[d] || 0) + 1;
  writeStored(K('days'), dayLog);
}

/* ---------- antrenoare: istoric separat de sensul cuvintelor ---------- */
const cleanArtStats = (o)=>{
  if(!isPlainObject(o)) return null;
  const out = {};
  Object.keys(o).forEach(id=>{ const s = o[id]; if(isSafeId(id) && isPlainObject(s)) out[id] = { a: nonNegNum(s.a), c: nonNegNum(s.c), s: nonNegNum(s.s), t: nonNegNum(s.t) }; });
  return out;
};
function mergeArtStats(local, imported){
  const out = { ...local };
  Object.keys(imported).forEach(id=>{
    const l = out[id], i = imported[id];
    out[id] = l ? { ...(i.t > l.t ? i : l), a: Math.max(l.a, i.a), c: Math.max(l.c, i.c) } : i;
  });
  return out;
}

/* ---------- backup: combinarea progresului de pe doua dispozitive ---------- */
// Maximul, nu suma: istoricul comun celor doua dispozitive s-ar numara de doua ori, iar acelasi
// backup importat repetat ar umfla statisticile (10 -> 20 -> 30 de incercari)
function mergeWordStats(local, imported){
  const result = {...local};
  Object.keys(imported).forEach(id=>{
    if(!result[id]){
      result[id] = imported[id];
    } else {
      const l = result[id], im = imported[id];
      const mostRecent = (im.lastSeenAt||0) > (l.lastSeenAt||0) ? im : l;
      result[id] = {
        ...mostRecent, // pastreaza si campurile adaugate de versiuni mai noi
        attempts: Math.max(l.attempts||0, im.attempts||0),
        correct: Math.max(l.correct||0, im.correct||0),
        streak: mostRecent.streak,
        mistakeFlag: mostRecent.mistakeFlag,
        lastSeenAt: mostRecent.lastSeenAt
      };
    }
  });
  return result;
}
function mergeMistakeIds(local, imported){
  return [...new Set([...imported, ...local])].slice(0, 200);
}
function mergeStreak(local, imported){
  if(!local || !local.lastDate || !local.count) return imported;
  if(!imported || !imported.lastDate || !imported.count) return local;
  const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 86400000);
  const [older, newer] = local.lastDate <= imported.lastDate ? [local, imported] : [imported, local];
  const olderEnd = day(older.lastDate), newerEnd = day(newer.lastDate);
  const start = Math.min(olderEnd - older.count, newerEnd - newer.count);
  return olderEnd >= newerEnd - newer.count ? { count: newerEnd - start, lastDate: newer.lastDate } : newer;
}

function cleanMyWords(arr){
  if(!Array.isArray(arr)) return null;
  return arr.filter(w => isPlainObject(w) && isSafeId(w.id) && typeof w.fr === 'string' && typeof w.ro === 'string' && w.fr.trim() && w.ro.trim())
    .map(w => ({ id:w.id, fr:w.fr.slice(0,300), ro:w.ro.slice(0,300), artikel:['le','la'].includes(w.artikel) ? w.artikel : '', level:'MYWORDS', category:'' }));
}
function cleanCustomList(o){
  if(!isPlainObject(o)) return null;
  const words = cleanMyWords(o.words);
  if(!words) return null;
  return { name: String(o.name || '').slice(0, 200), active: o.active === true && words.length > 0, words: words.map(w => ({ ...w, level:'Custom' })) };
}
function cleanAiHistory(arr){
  if(!Array.isArray(arr)) return null;
  return arr.filter(e => isPlainObject(e) && Number.isFinite(e.id) && typeof e.originalText === 'string' && typeof e.translatedText === 'string')
    .map(e => ({ ...e, exersare: typeof e.exersare === 'string' ? e.exersare : undefined }));
}
function mergeMyWords(local, imported){
  const existingIds = new Set(local.map(w=>w.id));
  const merged = [...local];
  imported.forEach(w=>{ if(w && w.id && !existingIds.has(w.id)){ merged.push(w); existingIds.add(w.id); } });
  return merged;
}
function mergeAiHistory(local, imported){
  const ids = new Set(local.map(e => e.id));
  return local.concat(imported.filter(e => !ids.has(e.id) && ids.add(e.id))).sort((a,b) => a.id - b.id);
}
const mergeCustomList = (l, i)=> l && l.words.length ? l : i; // lista de pe dispozitiv ramane; altfel, cea din backup
// setarile: se preiau doar pe un dispozitiv fara progres. Cheia API nu intra NICIODATA in backup.
const BACKUP_SETTINGS_KEYS = ['prefs', 'voiceURI', 'voiceURIRo', 'theme', 'fontZoom', 'speechRate', 'ttsVolume', 'vpRole', 'scene', 'vulgar', 'convPrefs', 'ro_prefs', 'ro_convPrefs'].map(k => 'boitedefiches_' + k);
// progresul: [validare, gol, combinare], pentru ambele limbi (ro_ = „J'apprends le roumain”)
const BACKUP_PARTS = {
  boitedefiches_wordStats:     [cleanWordStats, {}, mergeWordStats],
  boitedefiches_myWords:       [cleanMyWords, [], mergeMyWords],
  boitedefiches_mistakeIds:    [cleanMistakeIds, [], mergeMistakeIds],
  boitedefiches_streak:        [cleanStreak, null, mergeStreak],
  boitedefiches_customList:    [cleanCustomList, null, mergeCustomList],
  boitedefiches_days:          [cleanDayLog, {}, mergeDayLog],
  boitedefiches_artStats:      [cleanArtStats, {}, mergeArtStats],
  boitedefiches_numStats:      [cleanArtStats, {}, mergeArtStats],
  boitedefiches_phrStats:      [cleanArtStats, {}, mergeArtStats],
  boitedefiches_aiHistory:     [cleanAiHistory, [], mergeAiHistory],
  boitedefiches_ro_wordStats:  [cleanWordStats, {}, mergeWordStats],
  boitedefiches_ro_mistakeIds: [cleanMistakeIds, [], mergeMistakeIds],
  boitedefiches_ro_streak:     [cleanStreak, null, mergeStreak],
  boitedefiches_ro_days:       [cleanDayLog, {}, mergeDayLog],
  boitedefiches_ro_skills:     [cleanArtStats, {}, mergeArtStats]
};
const BACKUP_KEYS = Object.keys(BACKUP_PARTS).filter(k => k !== 'boitedefiches_aiHistory').concat(BACKUP_SETTINGS_KEYS);
function backupData(withHistory){
  const data = {};
  BACKUP_KEYS.concat(withHistory ? ['boitedefiches_aiHistory'] : []).forEach(key=>{
    try{ const raw = localStorage.getItem(key); if(raw !== null) data[key] = raw; }catch(e){}
    if(unsaved[key] !== undefined) data[key] = unsaved[key];
  });
  return data;
}
// combina progresul din backup cu cel de pe dispozitiv; intoarce partile care nu s-au putut prelua
function combineBackup(data){
  const failed = [];
  Object.keys(BACKUP_PARTS).forEach(key=>{ // o parte corupta nu opreste restul, dar este raportata
    if(data[key] === undefined) return;
    const [clean, empty, merge] = BACKUP_PARTS[key];
    try{
      const imported = clean(JSON.parse(data[key]));
      if(imported === null) throw new Error('format');
      let merged = merge(readStored(key, clean, empty), imported);
      if(/mistakeIds$/.test(key)){ // greselile deja rezolvate pe unul dintre dispozitive nu reapar
        const st = readStored(key.replace('mistakeIds', 'wordStats'), cleanWordStats, {});
        merged = merged.filter(id => !st[id] || st[id].mistakeFlag);
      }
      if(!writeStored(key, merged)) throw new Error('stocare');
    }catch(err){ failed.push(key.replace('boitedefiches_', '')); }
  });
  return failed;
}
// ce limbi nu au inca progres pe acest dispozitiv; se intreaba inainte de combineBackup()
function emptyLanguages(){
  const gol = (...names)=> names.every(n=>{ const t = lsGet('boitedefiches_' + n); return !t || t === '{}' || t === '[]'; });
  return { fr: gol('wordStats', 'artStats', 'numStats', 'phrStats', 'myWords'), ro: gol('ro_wordStats', 'ro_skills') };
}
// preferintele unei limbi se preiau doar daca limba nu are progres; cele comune, doar pe un dispozitiv gol
function takeBackupSettings(data, empty){
  BACKUP_SETTINGS_KEYS.forEach(key=>{
    const liber = key === 'boitedefiches_prefs' ? empty.fr : /_ro_/.test(key) ? empty.ro : empty.fr && empty.ro;
    if(liber && typeof data[key] === 'string'){ try{ localStorage.setItem(key, data[key]); }catch(err){} }
  });
}

/* ---------- voce: viteza, volum, vocea romana ---------- */
let speechRate = 1.0; // reglabila din Setari (0.5-1.5), valabila la ambele voci
let ttsVolume = 1.0; // reglabil din Setari (0-1), valabil la ambele voci - butoanele fizice
                      // de volum ale telefonului nu pot fi interceptate de o pagina web
                      // (API-ul nu exista, e o restrictie de sistem), asta-i alternativa
function loadTtsVolume(){
  try{
    const raw = localStorage.getItem('boitedefiches_ttsVolume');
    ttsVolume = raw ? parseFloat(raw) : 1.0;
    if(isNaN(ttsVolume) || ttsVolume < 0 || ttsVolume > 1) ttsVolume = 1.0;
  }catch(e){ ttsVolume = 1.0; }
}
function saveTtsVolume(vol){
  try{ localStorage.setItem('boitedefiches_ttsVolume', String(vol)); }catch(e){}
}
function loadSpeechRate(){
  try{
    const raw = localStorage.getItem('boitedefiches_speechRate');
    speechRate = raw ? parseFloat(raw) : 1.0;
    if(isNaN(speechRate) || speechRate < 0.5 || speechRate > 1.5) speechRate = 1.0; // intervalul cursorului
  }catch(e){ speechRate = 1.0; }
}
function saveSpeechRate(rate){
  try{ localStorage.setItem('boitedefiches_speechRate', String(rate)); }catch(e){}
}
function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* ---------- Sinteza vocala romana - separata de cea franceza (voci diferite), cu propria
   preferinta salvata in Setari, la fel ca la franceza ---------- */
let availableRomanianVoices = [];
let selectedVoiceURIRo = '';
function loadVoicePrefRo(){
  try{ selectedVoiceURIRo = localStorage.getItem('boitedefiches_voiceURIRo') || ''; }
  catch(e){ selectedVoiceURIRo = ''; }
}
function saveVoicePrefRo(uri){
  try{ localStorage.setItem('boitedefiches_voiceURIRo', uri); }catch(e){}
}
function refreshRomanianVoices(){
  if(!('speechSynthesis' in window)) return;
  const all = window.speechSynthesis.getVoices();
  availableRomanianVoices = all.filter(v => v.lang && v.lang.toLowerCase().startsWith('ro'));
  const select = document.getElementById('voiceSelectRo');
  if(!select) return;
  if(availableRomanianVoices.length === 0){
    select.innerHTML = `<option value="">${CFG.noRoVoice}</option>`;
    return;
  }
  select.innerHTML = availableRomanianVoices.map(v =>
    `<option value="${escapeHtml(v.voiceURI)}">${escapeHtml(v.name)} (${escapeHtml(v.lang)})${v.localService ? '' : CFG.netVoice}</option>`
  ).join('');
  const savedExists = availableRomanianVoices.some(v => v.voiceURI === selectedVoiceURIRo);
  if(savedExists){
    select.value = selectedVoiceURIRo;
  } else {
    const networkVoice = availableRomanianVoices.find(v => !v.localService);
    selectedVoiceURIRo = (networkVoice || availableRomanianVoices[0]).voiceURI;
    select.value = selectedVoiceURIRo;
    saveVoicePrefRo(selectedVoiceURIRo);
  }
}
// intoarce true/false - util modulelor care trebuie sa reactioneze onest daca vocea romana
// nu exista deloc pe dispozitiv (nu toate dispozitivele au voci romanesti instalate implicit)
function speakRomanian(text, onEndCallback){
  try{
    if(!('speechSynthesis' in window) || !availableRomanianVoices.length) return false;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ro-RO';
    utter.rate = speechRate;
    utter.volume = ttsVolume;
    const chosen = availableRomanianVoices.find(v => v.voiceURI === selectedVoiceURIRo);
    utter.voice = chosen || availableRomanianVoices[0];
    if(onEndCallback){ utter.onend = onEndCallback; utter.onerror = onEndCallback; }
    window.speechSynthesis.speak(utter);
    return true;
  }catch(e){ return false; }
}

/* ---------- Claude, cu cheia utilizatorului (aceeasi in ambele limbi) ---------- */
const CLAUDE_FAST_MODEL = 'claude-haiku-4-5-20251001';
function loadClaudeKey(){
  try{ return localStorage.getItem('boitedefiches_claudeApiKey') || ''; }catch(e){ return ''; }
}
function saveClaudeKey(key){
  try{ localStorage.setItem('boitedefiches_claudeApiKey', key); }catch(e){}
}
function stripDelimiterTags(s, tag){
  return String(s).replace(new RegExp('<[ \\t]*\\/?[ \\t]*' + tag + '[ \\t]*>', 'gi'), '');
}
// diacritice cu sedila si cateva scapari cunoscute ale modelului
function fixRomanianArtifacts(text){
  return String(text).split('\n').map(line=>{
    if(/^[ \t]*\[FR\]/.test(line)) return line;
    if(!/^[ \t]*\[RO\]/.test(line) && !/[ăâîșțşţĂÂÎȘȚŞŢ]/.test(line)) return line;
    return line.replace(/ş/g, 'ș').replace(/ţ/g, 'ț').replace(/Ş/g, 'Ș').replace(/Ţ/g, 'Ț')
      .replace(/\bquando\b/g, 'când').replace(/\bQuando\b/g, 'Când').replace(/\bQUANDO\b/g, 'CÂND');
  }).join('\n');
}
const CLAUDE_TIMEOUT_MS = 90000;
function claudeErrorText(status, msg){
  const M = CFG.claude;
  if(status === 400 && /credit|billing/i.test(msg)) return M.credit;
  if(status < 400) return M.unreadable;
  if(status >= 500) return M.busy;
  return M[status] || `${M.refused} (${status}): ${msg}`;
}
async function postClaudeMessages(body){
  const send = async (b) => {
    const ctrl = new AbortController();
    const timer = setTimeout(()=> ctrl.abort(), CLAUDE_TIMEOUT_MS);
    try{
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': loadClaudeKey(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(b),
        signal: ctrl.signal
      });
      const data = await res.json().catch(err => { if(ctrl.signal.aborted) throw err; return null; });
      return { ok: res.ok && !!data, status: res.status, data, msg: data?.error?.message || `HTTP ${res.status}` };
    }catch(err){
      throw new Error(ctrl.signal.aborted
        ? CFG.claude.timeout
        : CFG.claude.offline);
    }finally{ clearTimeout(timer); }
  };
  let res = await send(body);
  if(!res.ok && (res.status === 429 || res.status === 529)){ // o singura reincercare, dupa o pauza scurta
    await new Promise(done => setTimeout(done, 2500));
    res = await send(body);
  }
  if(!res.ok && body.temperature !== undefined && res.status === 400 && /temperature/i.test(res.msg)){
    const { temperature, ...withoutTemp } = body;
    res = await send(withoutTemp);
  }
  if(!res.ok) throw new Error(claudeErrorText(res.status, res.msg));
  return res.data;
}
// Textul complet al raspunsului (primul bloc poate fi de gandire, nu text).
// Un raspuns gol sau taiat la limita nu trece drept reusit.
function claudeText(data, allowTruncated){
  const text = (data?.content || []).map(b => b.type === 'text' ? b.text : '').join('');
  if(!text.trim()) throw new Error(CFG.claude.empty);
  if(data.stop_reason === 'max_tokens' && !allowTruncated)
    throw new Error(CFG.claude.cut);
  return fixRomanianArtifacts(text);
}
function onClickBusy(id, fn){
  const btn = document.getElementById(id);
  btn.addEventListener('click', async (e)=>{
    if(btn.disabled) return;
    btn.disabled = true;
    try{ await fn(e); } finally { btn.disabled = false; }
  });
}
async function callClaudeConversation(systemPrompt, messages, maxTokens, temperature, allowTruncated){
  const body = { model: CLAUDE_FAST_MODEL, max_tokens: maxTokens, system: systemPrompt, messages };
  if(temperature !== undefined) body.temperature = temperature;
  return claudeText(await postClaudeMessages(body), allowTruncated);
}

/* ---------- tema (deschisa/intunecata) ---------- */
function applyTheme(theme){
  if(theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if(metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#10243A' : '#FFF4E3');
  document.querySelectorAll('.theme-chip').forEach(chip=>{
    chip.classList.toggle('active', chip.dataset.theme === theme);
    chip.setAttribute('aria-pressed', chip.dataset.theme === theme);
  });
  try{ localStorage.setItem('boitedefiches_theme', theme); }catch(e){}
}
document.querySelectorAll('.theme-chip').forEach(chip=>{
  chip.addEventListener('click', ()=> applyTheme(chip.dataset.theme));
});
// tema in sine a fost deja aplicata cat mai devreme (script inline, in <head>) - aici doar
// sincronizam starea vizuala a chip-urilor cu ce s-a incarcat deja
try{
  const savedTheme = localStorage.getItem('boitedefiches_theme') === 'dark' ? 'dark' : 'light';
  document.querySelectorAll('.theme-chip').forEach(chip=>{
    chip.classList.toggle('active', chip.dataset.theme === savedTheme);
    chip.setAttribute('aria-pressed', chip.dataset.theme === savedTheme);
  });
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if(metaTheme && savedTheme === 'dark') metaTheme.setAttribute('content', '#10243A');
}catch(e){}

/* ---------- zoom / marire font (accesibilitate) ---------- */
const ZOOM_MIN = 0.85, ZOOM_MAX = 1.7, ZOOM_STEP = 0.1, ZOOM_DEFAULT = 1;
let fontZoom = 1;
function loadZoom(){
  try{
    const raw = localStorage.getItem('boitedefiches_fontZoom');
    fontZoom = raw ? parseFloat(raw) : ZOOM_DEFAULT;
    if(!fontZoom || isNaN(fontZoom)) fontZoom = ZOOM_DEFAULT;
  }catch(e){ fontZoom = ZOOM_DEFAULT; }
}
function applyZoom(){
  document.documentElement.style.fontSize = (16 * fontZoom) + 'px';
  try{ localStorage.setItem('boitedefiches_fontZoom', String(fontZoom)); }catch(e){}
  document.querySelectorAll('.zoom-percent').forEach(el => el.textContent = Math.round(fontZoom * 100) + CFG.pct);
  // titlul barei de sus ramane mereu vizibil: bara are acum marime fixa, nu mai creste cu zoom-ul
}
document.querySelectorAll('.zoom-in-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    fontZoom = Math.min(ZOOM_MAX, Math.round((fontZoom + ZOOM_STEP) * 100) / 100);
    applyZoom();
  });
});
document.querySelectorAll('.zoom-out-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    fontZoom = Math.max(ZOOM_MIN, Math.round((fontZoom - ZOOM_STEP) * 100) / 100);
    applyZoom();
  });
});
document.querySelectorAll('.zoom-reset-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    fontZoom = ZOOM_DEFAULT;
    applyZoom();
  });
});

const aaSheet = document.getElementById('aaSheet'), aaOverlay = document.getElementById('aaOverlay');
function toggleAa(show){ aaSheet.classList.toggle('show', show); aaOverlay.classList.toggle('show', show); }
document.querySelectorAll('.aa-open').forEach(b => b.addEventListener('click', ()=> toggleAa(true)));
document.getElementById('aaCloseBtn').addEventListener('click', ()=> toggleAa(false));
aaOverlay.addEventListener('click', ()=> toggleAa(false));

/* ---------- service worker: offline, instalare, bannerul de versiune noua ---------- */
function registerServiceWorker(){
  if ('serviceWorker' in navigator) {
    let swRefreshing = false;
    // la PRIMA vizita pagina nu e inca controlata de niciun service worker; preluarea controlului
    // (clients.claim) declanseaza controllerchange, dar NU e o actualizare - fara acest test,
    // un utilizator nou vedea "O versiune noua e gata" chiar la prima deschidere (bug din v122)
    const swHadController = !!navigator.serviceWorker.controller;
    function showUpdateBanner(){
      document.getElementById('updateBanner').style.display = 'flex';
      const inst = document.getElementById('installBanner');
      if(inst) inst.style.display = 'none'; // actualizarea are prioritate
    }
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg=>{
        // daca exista deja un worker instalat, care asteapta sa preia controlul, aratam
        // bannerul direct (poate s-a intamplat intre incarcari, inainte sa apucam sa ascultam)
        if(reg.waiting) showUpdateBanner();
        reg.addEventListener('updatefound', ()=>{
          const newWorker = reg.installing;
          if(!newWorker) return;
          newWorker.addEventListener('statechange', ()=>{
            // 'installed' + exista deja un controller activ = e o ACTUALIZARE, nu prima
            // instalare (la prima instalare, navigator.serviceWorker.controller e inca null)
            if(newWorker.state === 'installed' && navigator.serviceWorker.controller){
              showUpdateBanner();
            }
          });
        });
      }).catch(() => { /* offline install still works without SW */ });
    });
    // se declanseaza cand un service worker NOU chiar a preluat controlul (sw-ul nostru
    // foloseste deja skipWaiting+clients.claim, deci asta se-ntampla curand, automat) -
    // nu reincarcam fortat, doar confirmam prin acelasi banner, ca sa nu intrerupem un
    // exercitiu in curs fara voia utilizatorului
    navigator.serviceWorker.addEventListener('controllerchange', ()=>{
      if(swRefreshing || !swHadController) return;
      swRefreshing = true;
      showUpdateBanner();
    });
    document.getElementById('updateBannerBtn').addEventListener('click', ()=> window.location.reload());
    document.getElementById('updateBannerClose').addEventListener('click', ()=>{
      document.getElementById('updateBanner').style.display = 'none';
    });
  }
}

/* ---------- butonul Inapoi: pagina da navDepth() si navCloseTop() ---------- */
let navPushed = 0, navSkipPop = false, navSyncTimer = null;
function navSync(){
  const depth = navDepth();
  if(depth > navPushed){ while(navPushed < depth) history.pushState({ bfNav: ++navPushed }, ''); }
  else if(depth < navPushed){ const back = navPushed - depth; navPushed = depth; navSkipPop = true; history.go(-back); }
}
// asteptam 350 ms: trecerea dintre doua panouri le inchide o clipa pe amandoua
function navScheduleSync(){ clearTimeout(navSyncTimer); navSyncTimer = setTimeout(navSync, 350); }
window.addEventListener('popstate', (e)=>{
  if(navSkipPop){ navSkipPop = false; return; }
  navPushed = (e.state && e.state.bfNav) || 0;
  navCloseTop();
  navScheduleSync();
});
// Trecerea la cealalta limba inlocuieste pagina: Inapoi nu se mai intoarce la ea.
document.addEventListener('click', (e)=>{
  const a = e.target.closest('a[href^="index.html?mode="], a[href^="roumain.html"]');
  if(!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(navSyncTimer);
  const go = ()=> location.replace(a.href);
  if(!navPushed) return go();
  navSkipPop = true; window.addEventListener('popstate', go, { once:true });
  history.go(-navPushed); navPushed = 0;
});
window.addEventListener('pageshow', (e)=>{ // pagina readusa din memorie: limba tinuta minte e cea de pe ecran
  if(e.persisted) try{ localStorage.setItem('boitedefiches_mode', CFG.prefix.endsWith('ro_') ? 'ro' : 'fr'); }catch(err){}
});
document.addEventListener('click', navScheduleSync);
document.addEventListener('keydown', (e)=>{
  // Enter tinut apasat nu trece peste corectura
  if(e.repeat && e.key === 'Enter' && !/^(TEXTAREA|INPUT)$/.test(e.target.tagName)){ e.preventDefault(); e.stopPropagation(); return; }
  // Tab ramane in panoul deschis
  if(e.key !== 'Tab') return;
  const s = [...document.querySelectorAll('.sheet.show')].pop();
  if(!s) return;
  const f = [...s.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter(x => !x.disabled && x.getClientRects().length);
  if(!f.length) return;
  const i = f.indexOf(document.activeElement);
  if(e.shiftKey ? i <= 0 : i === -1 || i === f.length - 1){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
}, true);
if(history.state && history.state.bfNav) history.replaceState(null, ''); // pagina reincarcata cu un panou deschis
