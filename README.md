# La Boîte de Fiches — Flashcards Français ⇄ Română

PWA (Progressive Web App) de exersat vocabular francez-român, fără build step — HTML/CSS/JS simplu, deschis direct din browser sau instalat pe telefon. Aplicație-soră a Karteikarten (DE-RO) și a variantei grecești, aceeași arhitectură de bază, găzduite separat pe GitHub Pages.

**Documentul ăsta e pentru dezvoltatori** — arhitectură, structuri de date, decizii tehnice. Pentru explicații de utilizare, vezi ajutorul din aplicație (Setări și „Cheia Claude și ajutor”).

## Arhitectură

Două pagini, fără framework, fără build/bundler, fără dependențe npm la runtime: `index.html` (românii învață franceza, interfață în română) și `roumain.html` (francofonii învață româna, interfață în franceză). Stilul și codul comun stau în `style.css` și `commun.js`; vocabularele, în fișiere separate.

- `index.html` — „Învăț franceza”: markup și JS inline
- `roumain.html` + `roumain.js` — „J'apprends le roumain”
- `roumain-data.js` — cuvinte, expresii, verbe, prieteni falși și fapte pentru `roumain.html`. ID-urile (`RO-0001`, `RP-table-01`, `RV-001`, `RF-001`) nu se schimbă și nu se refolosesc; cuvintele noi se adaugă la sfârșit
- `commun.js` — stocare și validare, planul zilei (FSRS), serie, jurnal, backup pentru ambele limbi, vocea română, temă, mărimea textului, butonul Înapoi, service worker. Pagina poate defini înainte `COMMUN = {prefix, ...texte}`
- `style.css` — stilul comun
- `vocab-data.js` — `const VOCAB_DATA = [...]`, array de rânduri `[id, francez, română, articol('le'|'la'|''), nivel, categorie(nefolosit)]`
- `phrases-data.js` — expresii pe situații pentru `index.html`
- `france-data.js` — peisajele zilei și faptele „Știai că…” pentru `index.html`
- `manifest.json` — config PWA (nume, iconițe `any`+`maskable`, `display:standalone`)
- `sw.js` — service worker: fiecare versiune își salvează propria copie completă (`boite-de-fiches-vNN`), care nu se mai schimbă; pagina și vocabularul rămân mereu din aceeași versiune. Șterge numai cache-urile cu prefixul propriu (pe domeniu stau și alte aplicații). La fiecare livrare se schimbă **împreună** `CACHE_NAME` (`sw.js`) și `APP_VERSION` (`index.html` și `roumain.js`); un test verifică
- `lib/xlsx.full.min.js` — SheetJS 0.20.3 (copia npm `@e965/xlsx`), încărcat doar la importul Excel; SHA-256 `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41`
- `fonts/` — Jost (titluri, cuvinte) și Figtree (text), variabile, latin + latin-ext, găzduite local
- `teste/` — testele automate (`./teste/ruleaza.sh`)
- `icoana-*.png`, `favicon-48.png` — iconițele aplicației (desenul sursă: `icoana.svg`): cutia cu fișe, cu litera „â”, comună francezei și românei.
- `imagine-franceza.png`, `imagine-roumain.png` — imaginile care apar când trimiți linkul (1200×630).

## Structuri de date cheie

**Cuvânt normal** (din `BUILTIN`, derivat din `VOCAB_DATA`, sau din `myWords`): `{id, fr, ro, artikel, level, category}`.

**`wordStats[id]`** — progresul per cuvânt: `{attempts, correct, streak, mistakeFlag, lastSeenAt, fs, fd, f0}` (`fs` = stabilitate în zile, `fd` = dificultate 1–10, `f0` = prima întâlnire; vezi planul zilei). `streak` = răspunsuri corecte consecutive (resetat la orice greșeală); stelutele afișate = `streak+1`. `mistakeFlag` marchează o greșeală „activă" — se șterge automat după 3 răspunsuri corecte la rând de la ultima greșeală (mecanismul de „iertare").

**Niveluri „virtuale"**, structuri de date diferite de un cuvânt normal, generate din funcții dedicate, nu din `VOCAB_DATA`:
- `ANTSYN_ENTRIES` (din `ANTONYM_PAIRS`/`SYNONYM_PAIRS`) — `{id, level:'ANTSYN', qtype, word, answer}`
- `VERB_ENTRIES` (din `VERB_DATA`) — `{id, level:'VERBS', verbIdx, tense, person}`

**Atenție**: aceste intrări NU au `.fr`/`.ro` — orice cod care iterează peste `activeWords()` (pool combinat) și presupune implicit forma unui cuvânt normal trebuie să excludă explicit `level==='ANTSYN'`/`'VERBS'`. Exact aici a fost bug-ul critic de la v24 (`classifyWord()` crăpa pe aceste intrări la calculul distractorilor) — vezi changelog.

**`localStorage`** — toate cheile prefixate cu `boitedefiches_` (izolare între aplicațiile-soră, găzduite pe același domeniu GitHub Pages — `localStorage` e izolat per *domeniu*, nu per aplicație). Chei: progres — `phrStats`, `numStats`, `artStats`, `wordStats`, `mistakeIds`, `streak`, `myWords`, `customList`; setări — `prefs`, `voiceURI`, `voiceURIRo`, `theme`, `fontZoom`, `speechRate`, `ttsVolume`, `vpRole`; AI — `claudeApiKey`, `aiHistory`; diverse — `days` (răspunsuri pe zile, pentru graficul de 7 zile; intră în backup), `installed`, `installBannerDismissed`, `installSnoozeUntil`, `engaged`, `lastBackupAt`, `backupReminderSnooze`. Datele care nu se pot citi se păstrează în `<cheie>_corupt`. Backup-ul conține progresul și setările, istoricul AI doar la cerere, cheia API niciodată.

**Două limbi** — `boitedefiches_mode` (`fr` implicit sau `ro`) ține minte alegerea; `index.html` trimite la `roumain.html` când e `ro`; `?mode=fr` și `?mode=ro` o schimbă. Progresul e separat: româna folosește `boitedefiches_ro_wordStats`, `_mistakeIds`, `_streak`, `_days`, `_skills` (exercițiile), `_prefs`. Comune: tema, mărimea textului, vocea, cheia AI. Backup-ul din oricare pagină conține și combină ambele limbi.

## Algoritmi cheie

- **Prioritate ponderată** (`priorityWeight`): 5 pentru streak 0-1, 3 pentru 2-3, 0.5 pentru 4, 0.3 pentru 5+ — selecție fără repetiție (Efraimidis-Spirakis, `Math.pow(Math.random(), 1/weight)`).
- **Benzi de frecvență** (doar A1-B2): cuvintele ordonate global după rangul lor real (ID-ul reflectă poziția în `fr_50k.txt`), grupate în benzi de 200; o bandă se deblochează abia după ce toate cuvintele din banda anterioară au fost încercate măcar o dată. C1/C2 nu au benzi (frecvența brută e un indiciu mai slab la rang mare).
- **Elidare franceză** (`needsElision`): `le`/`la`→`l'` înaintea unei vocale/h — folosită atât la afișarea cuvintelor cât și la construcția formelor reflexive compuse (`m'étais`, nu `me étais`), calculată dinamic după prima literă a formei reale, nu dintr-un tabel static (bug reparat la v22, vezi changelog).
- **Conjugare verbe**: `VERB_DATA` stochează prezent/imperfect/viitor ca forme literale (verificate manual, nu derivate la runtime); passé composé și plus-que-parfait sunt calculate (`composedForm()`) din auxiliar (prezent/imperfect) + participiu + regulă de acord (`pastParticipleAgreed`), reutilizând aceeași logică pentru ambele timpuri compuse.

## Modulul AI (opțional, cu cheie API proprie a utilizatorului)

Panou organizat ca hub (`aiSheet` → `showAiView(view)`, comută vizibilitatea între sub-view-uri, fără reload). 5 destinații: Traducere/Corectură/Simplifică (trei moduri într-un singur view, `aiMode`), Exersează ce ai învățat, Cuvinte noi în context, Descrie o poză, Istoric.

**Pipeline de fidelitate în mai mulți pași** pentru Traducere/Simplifică (Corectură rămâne un singur agent, format de etichete diferit oricum), toate în `translateWithReview()` — helper reutilizat de toate modulele cu format `[FR]`/`[RO]`:
1. **Generare** — `buildAiSystemPrompt()`/`buildSimplifySystemPrompt()`, ieșire `[FR]`/`[RO]` pe perechi.
2. **Revizuire de FORMĂ** (Agent 2a, `buildGrammarReviewSystemPrompt()`) — strict acorduri/punctuație/„dont"/naturalețe, NU sens (vezi mai jos, de ce separat). Plasă de siguranță: acceptat DOAR dacă numărul de perechi `[FR]/[RO]` se păstrează identic (`countTaggedPairs()`).
3. **Verificare de FIDELITATE prin retraducere independentă** (Agent 2b, `verifyFidelityViaBackTranslation()`) — decizie arhitecturală centrală: în loc să ceară Agentului 2a să-și recunoască propriile greșeli de sens (regulă `[UNCERTAIN]`, care depinde de auto-conștientizare — ineficientă pe erori care „sună" corect), textul românesc e retradus înapoi în franceză **orb**, într-un apel separat care nu vede deloc franceza originală (`buildBackTranslatePrompt()`), apoi cele două variante franceze sunt comparate obiectiv de un al treilea apel (`buildFidelityComparePrompt()`) — o divergență devine un semnal măsurabil, nu unul introspectiv.
4. **Escaladare țintită** — DOAR liniile cu divergență confirmată (`[DIVERGENT]`) sunt trimise, STRICT pe acea bucată, către `claude-sonnet-5` (`buildFidelityFixPrompt()`). Cost: 4 apeluri Haiku per traducere (generare+formă+retraducere+comparare) + Sonnet doar la divergență reală, nu la orice ezitare — nu la fiecare traducere. `callClaude()` are parametru opțional de model (implicit `claude-haiku-4-5-20251001`).

**Lecție de prompt engineering, repetată constant în changelog**: regulile abstracte ("ai grijă la acorduri", "adaptează la orice formă gramaticală") nu sunt suficiente pentru Haiku — au nevoie de exemplu concret, negativ+pozitiv, cu cazul exact greșit (ex. „o ajutoare"→„un ajutor"; „par" nu devine „parler"; „Dieu merci"≠„Dumnezeu ferește"). Fiecare regulă adăugată ulterior în prompturi urmează acest tipar — dar la v31 s-a dovedit că unele categorii de erori (sens inversat, idiom-cu-sentiment-opus) nu se pot preveni doar prin liste tot mai lungi de reguli, fiindcă depind de auto-conștientizare — de-aici mecanismul de retraducere independentă, care detectează obiectiv, nu doar previne.

**Module „Exersează ce ai învățat"/„Descrie o poză"** — folosesc `getKnownWordsForLevelGroup(levelGroup)`, prag fix: cuvânt "cunoscut" = `correct >= 2` (cumulat, nu neapărat consecutiv).

**Modulul „Cuvinte noi în context"** — 2 texte (redus de la 3 la v31, pentru mai puțină diluare de atenție), generate într-un apel (`buildContextTextPrompt()`, `splitIntoTexts(raw, n)` generalizată), procesate SEPARAT, în PARALEL (`Promise.all`) — fiecare text trece prin `translateWithReview()` complet (formă + fidelitate), apoi marcare `{{...}}` cu verificare de siguranță PE LINIE (dacă eliminarea marcajelor nu reproduce exact linia originală, rămâne nemarcată). `parseTaggedAiResult()` e „marker-aware" central — orice linie cu `{{` se randează cu `renderWithMarkers()` (span roșu), deci Istoricul/exportul beneficiază automat.

**Navigare** — patru file (`showTab('azi'|'cuvinte'|'vorbeste'|'progres')`), ecranul de exercițiu (`openExercise('normal'|'mistakes'|'mywords'|'verbe'|'antsyn')`, `closeExercise()`) și panouri (Setări, Ce exersezi, lista de cuvinte, Perechi, AI), care sunt `.sheet.sheet-fullscreen`, cu antet fix (`.sheet-header-sticky`) și corp derulabil (`.sheet-body-scroll`). Întoarcerea contextuală: `wordListReturnTo`, `AI_VIEW_INFO` (titlu + destinația lui ← pentru fiecare ecran AI); `closeAllSheets()` pentru click pe fundal, fără logica de întoarcere.

**Lista „Cuvintele mele exersate"** (`wordListSheet`, mod `'browse'`/`'select'`) — orice cuvânt cu `attempts>0`, căutare liberă RO/FR, sortare (stelute ↓/↑, alfabetic, doar greșite). În mod selecție, butonul de confirmare (`floatingConfirmButtonHtml()`) e generat dinamic și inserat direct în fluxul DOM, imediat după rândul pe care s-a dat ultimul click (`wordListLastClickedId`) — nu `position:fixed` (variantă abandonată la v32, se putea suprapune vizual cu alte elemente, independent de contextul interacțiunii). Tranziții între `aiSheet`↔`wordListSheet` fără suprapunere: se elimină `.show` doar de pe panoul curent (overlay-ul rămâne), se așteaptă 250ms (durata reală a tranziției CSS, `.sheet{transition:transform 0.25s...}`) înainte de a adăuga `.show` pe următorul.

## Metodologia vocabularului

Sursă: [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (`fr_50k.txt`, conținut CC BY-SA 4.0, corpus OpenSubtitles). Lematizare cu spaCy (`fr_core_news_sm`), verificare manuală cuvânt-cu-cuvânt (eliminare nume proprii/zgomot din subtitrări), niveluri A1-C2 atribuite strict după rangul de frecvență (independent de orice curriculum instituțional). Ordinea din interiorul fiecărui nivel reflectă rangul real (esențială pentru sistemul de benzi) — a necesitat resortare completă la v20, după ce corecții manuale ulterioare (cuvinte banale mutate la nivelul corect) rupseseră ordinea inițială.

## Testare

`./teste/ruleaza.sh` pornește aplicația local și rulează toate testele într-un Chromium real (are nevoie de node cu playwright și de python3). Acoperă: greșeli, niveluri, variante greșite, serie, import CSV/XLSX, backup, date corupte, erori AI (simulate), microfon și voce (simulate), navigare cu Înapoi/tastatură, toate ecranele la 4 mărimi în ambele teme (derulare laterală, text ieșit, contrast), elidare și conjugare, un profil v42, trecerea v42/v43 → versiunea curentă, offline.

Nu acoperă: telefoane reale, Safari/iPhone, Firefox, cititoare de ecran, voci și microfon reale, AI real. Regulile de limbă din teste nu sunt confirmate de un vorbitor nativ.

## Testare locală / instalare

Fără server necesar — deschide `index.html` direct în browser (unele funcții, ca service worker-ul, cer `https://` sau `localhost`, nu `file://`; un `python3 -m http.server` rapid rezolvă asta local). Pe telefon: deschide link-ul GitHub Pages în Chrome/Safari, „Adaugă la ecranul principal" din meniul browserului.

## Livrare

Fișierele modificate se încarcă direct în acest repository (Add file → Upload files → Commit); GitHub Pages redeploy-ează automat în 1-2 minute. `CACHE_NAME` din `sw.js` se incrementează la fiecare livrare, ca service worker-ul să invalideze cache-ul vechi pe dispozitivele cu aplicația deja instalată.

## Changelog

**v55** — Conversația și pentru francezi.
- **În „J’apprends le roumain”**, fila Phrases: vorbești în franceză, telefonul spune în română și traduce răspunsul. Cu aceeași cheie Claude ca în pagina românească; ecranul „Clé Claude et aide” explică pas cu pas cum se obține.
- **Altfel decât invers:** alegi „un homme / une femme”, fiindcă *je suis fatigué(e)* sună la fel în franceză, dar în română e *obosit* sau *obosită*; *vous* devine „dumneavoastră”; subiectul omis în română e dedus din verb.
- **Fără voce românească** pe telefon, textul rămâne mare pe ecran, ca să-l arăți.
- **Scurtătura „Conversație”** de pe icoană deschide traducătorul în limba aleasă.
- **Tehnic:** motorul e într-un singur fișier, `conversation.js`, comun celor două pagini; apelul către Claude a trecut în `commun.js`.
- Testat cu microfon, voce și AI simulate. Textele noi, franceze și românești, așteaptă vorbitori nativi.

**v54** — Icoană nouă și imagine nouă pentru link.
- **Icoana:** o cutie cu fișe, în culorile aplicației. Pe fișă e litera **â**, care există și în *château*, și în „română”; fișele din spate au albastrul de la *le* și rozul de la *la*. Se citește și la 32 de pixeli.
- **iPhone:** icoană separată, fără colțuri transparente (înainte puteau apărea negre).
- **Conversația** are icoana ei în meniul de la apăsare lungă.
- **Linkul trimis** arată un afiș cu Turnul Eiffel pentru franceză; pagina pentru francezi are afișul ei, în franceză.
- Fișierele au nume noi, ca telefoanele și aplicațiile de mesaje să nu mai folosească imaginile vechi. Aplicațiile deja instalate pot păstra o vreme icoana veche.

**v53** — Conversație: traducător română ⇄ franceză, față în față.
- **„Conversație”** în fila Vorbește, cu cheia ta Claude. Vorbești sau scrii în română, telefonul spune în franceză și ascultă singur răspunsul, apoi îl arată tradus. Un singur buton mare comută sensul. Preluat din Karteikarten v142–v145.
- **Pentru franceză:** *vous* sau *tu*, reținut; genul celui care vorbește, luat din text (*sunt obosită → je suis fatiguée*), fără forme cu „(e)”, care nu se pot citi cu voce tare; atenție la numerele care sună asemănător (*deux heures / douze heures*).
- **„Deschidere”**: o frază fixă, fără cost, care îi spune interlocutorului că traduci cu telefonul și îl roagă să vorbească rar.
- **Nimic nu se pierde:** ce s-a auzit și nu s-a tradus rămâne pe ecran, cu „Tradu din nou”. Ecranul rămâne aprins cât durează conversația, unde browserul permite.
- **Acces rapid:** apăsare lungă pe iconița aplicației instalate → „Conversație”.
- Testat cu microfon, voce și AI simulate. Calitatea traducerii și microfonul pe telefon nu sunt verificate; fraza de deschidere așteaptă un vorbitor nativ.

**v52** — vocabularul: 3.677 de intrări (3.542 vechi + 135 noi).
- **135 de cuvinte de bază** care lipseau (*dire, écouter, passer, été, jupe, métro, quelqu'un…*), cu ID-uri noi `FR-xxxx`. Neverificate încă de un vorbitor nativ.
- **131 de cuvinte mutate de nivel**: 117 de bază coborâte, aproape toate la A1 sau A2 (zilele, lunile, *fourchette, janvier*), 14 urcate la B1 (*capitaine, meurtre*). ID-ul nu se schimbă, deci nici progresul.
- **27 de forme feminine** (*jolie, haute*) nu mai intră în runde. Rămân la căutare și în progres, iar femininul apare pe fișa masculinului, după răspuns.
- **Cuvintele vulgare** sunt marcate după răspuns și la căutare. Din Setări alegi dacă apar în exerciții (`boitedefiches_vulgar`, inclus în backup; implicit, da).
- Nicio traducere veche nu s-a schimbat; cele care par greșite așteaptă un vorbitor nativ.

**v51** — peisajul zilei și „Știai că…”.
- **Opt peisaje** pe Azi, câte unul pe zi: Mont-Saint-Michel, Paris, Provence, Pont du Gard, Chambord, Alpii, un far în Bretania, un orășel. Desenate ca SVG în `france-data.js`, cu variantă de noapte, fără fișiere sau drepturi externe.
- **„Știai că…”**: 36 de fapte despre Franța și despre cuvinte franceze, fiecare cu link la sursă și un cuvânt de ascultat. „Alt fapt” și „Toate” le arată pe celelalte.
- **Setări → Aspect**: peisajul și faptele se pot ascunde (`boitedefiches_scene`, inclus în backup).
- Fiecare fapt a fost comparat cu pagina citată. Cuvintele franceze și traducerile lor nu sunt verificate de un vorbitor nativ.

**v50** — expresii pe situații.
- **„Expresii pe situații”** pe Azi: 156 de expresii în 13 situații (salut, când nu înțelegi, restaurant, cumpărături, drum, locuință, medic, telefon, muncă, școală, acte, urgențe, prieteni). Fiecare are „spui tu” sau „auzi”, tu / vous unde contează și o notă scurtă.
- **Listă, căutare și exercițiu**, pe o situație (12) sau amestecat (15). La „spui tu” alegi franceza, la „auzi” alegi sensul.
- **Date**: `phrases-data.js`. ID-urile (`PHR-sante-3`) nu se schimbă și nu se refolosesc; expresiile noi se adaugă la sfârșitul situației. Istoric separat, `boitedefiches_phrStats`, inclus în backup.
- **Recitite de un al doilea recenzor (AI)**; corecturile sunt aplicate. **Neverificat de un vorbitor nativ**: `PHRASES_VERIFIED = false` ține nota la vedere.

**v49** — numere, ore și prețuri.
- **„Numere, ore și prețuri”** pe Azi: runde de 15, după auz și în scris. Miezul e 70–99; mai sunt sute, ore în vorbire (*huit heures moins le quart*), ore de tren, prețuri, ani, date și finaluri de numere de telefon (numai ultimele șase cifre, ca să nu se formeze numărul unui om real).
- **Variantele** au aceeași cifră la coadă (62, 72, 82, 92), deci trebuie auzită zecea. După răspuns apar textul și regula; *septante* și *nonante* apar numai ca explicație.
- **„Mai rar”** și **„Arată textul”**; fără voce franceză apare textul scris.
- **Scriere**: ortografia tradițională (*soixante et onze*, *deux cent un*). Numerele 0–1.999 au fost comparate cu biblioteca `num2words`: nicio diferență.
- **Istoric separat**: `boitedefiches_numStats` (ca `artStats`; `n75` pentru numerele 60–99, felul întrebării pentru rest), inclus în backup. Numerele greșite revin mai des.
- **Neverificat de un vorbitor nativ**: regulile, formulările orelor și ale prețurilor.

**v48** — faptele „Le savais-tu ?” verificate la sursă.
- **Corectate patru texte**: Moș Nicolae, Dragobete, Transfăgărășan (aveau detalii care nu apar în sursă) și Delta Dunării (sursele se contrazic dacă e cea mai mare din Europa, deci „una dintre cele mai mari”).
- **Surse citite direct**: 11 din 21. Pentru celelalte 10, site-ul refuză accesul automat sau e închis temporar: 9 sunt confirmate numai din rezultatele căutării, iar pentru regula articolului („lup”, „lupul”) sursa nu a putut fi deschisă.

**v47** — „J'apprends le roumain”, pentru partenerii francofoni ai românilor.
- **Pagină nouă, în franceză**: planul zilei, 644 de cuvinte pe 12 teme, 155 de expresii pe 10 situații (cu „tu dis / tu entends” și tu / vous), căutare, progres, un fapt și un peisaj pe zi.
- **Exerciții**: articolul la sfârșit, *un / o / două* (cele trei genuri), plural, verbe la prezent și cu *să*, numere, prețuri cu *de* și ore, citirea sunetelor, ascultare, prieteni falși, tu sau *dumneavoastră*. După răspuns apare regula, pe scurt.
- **Vocea** e numai românească; dacă lipsește de pe telefon, aplicația spune cum se instalează.
- **Alegerea limbii** apare la prima deschidere și în Setări. Cine învață franceza nu vede nicio schimbare.
- **Codul comun** a ieșit din `index.html` în `commun.js` și `style.css`.
- **Fără AI** în partea română, deocamdată.
- **Doi auditori** (folosire și tehnic): observațiile lor sunt reparate.
- **Reparat și la franceză**: la stocare plină, backup-ul conține și ce nu s-a putut salva; Tab rămâne în panoul deschis; Enter ținut apăsat nu mai trece peste corectură; la import, setările unei limbi care are deja progres nu se mai schimbă.
- **Neverificat de vorbitori nativi**: toate textele românești și franceze ale modulului. Sursele faptelor au fost văzute numai în extrase de căutare.
- Ordinea și alegerea cuvintelor sunt făcute pentru familie, masă, drum și sănătate; lista de frecvență `ro_50k` (hermitdave/FrequencyWords, CC BY-SA 4.0) a servit numai la verificare.

**v46** — antrenorul le/la.
- **„le sau la”** pe Azi: substantivele din nivelurile alese, cu traducerea la vedere. După răspuns apar articolul în culoarea genului, sunetul și regula terminației, excepția sau mențiunea că terminația nu ajută.
- **În fața vocalei** articolul e *l'* și ascunde genul, deci alegi între *un* și *une*. La cuvintele cu h aspirat rămân *le* și *la*.
- **Scoase din antrenor** (`ART_SKIP`): persoanele care pot avea ambele genuri (*élève*, *journaliste*), cuvintele cu două genuri (*livre*, *tour*, *après-midi*), lunile, țările și câteva cuvinte folosite fără articol.
- **Regulile** sunt verificate pe vocabularul aplicației: „aproape mereu” = cel puțin 90% din cuvinte, „de obicei” = cel puțin 75% (testul `25-lela.js`).
- **Reparat**: la text mărit, fișa nu mai taie și nu mai suprapune rândurile lungi.
- **Istoric separat**: cheia nouă `boitedefiches_artStats` (`{a, c, s, t}` = încercări, corecte, la rând, ultima dată) intră în backup. Greșelile de gen nu schimbă planul zilei și nici lista de greșeli.
- **Neverificat de un vorbitor nativ**: regulile, lista cuvintelor scoase și textele noi.

**v45** — planul zilei.
- **Pe Azi**: câte cuvinte sunt de repetat, câte noi și câte ai exersat azi. Când planul e gata, aplicația o spune și arată ce urmează mâine; se pot face oricâte runde în plus.
- **Când revine un cuvânt**: algoritmul FSRS-6, cu parametrii impliciți și ținta de reținere 90%, același ca în Karteikarten. Cel mult 60 de repetări pe zi, ca o pauză lungă să nu lase un munte de restanțe.
- **Cuvinte noi pe zi**: 0, 5, 10 (implicit) sau 20, în „Ce exersezi”. La A1–B2 rămâne ordinea după frecvență, pe benzi de 200.
- **Progresul vechi rămâne**: cuvintele exersate înainte pornesc de la o estimare din istoricul lor. Nicio cheie nouă în `localStorage`; câmpurile noi `fs`, `fd`, `f0` stau în `wordStats`, deci intră în backup.
- „Ordinea cuvintelor”: „Inteligent” se numește acum „Pe plan”; „La întâmplare” e neschimbat. Verbele și antonimele nu intră în plan.
- **Limite**: planul cuprinde doar nivelurile alese; ambele direcții (FR → RO și RO → FR) împart aceeași memorie a cuvântului; un răspuns ghicit din patru variante contează ca știut.
- **Neverificat de un vorbitor nativ**: textele noi din interfață.

**v44** — aspect și navigare noi, direcția „Afișul”, pe structura Karteikarten v150 cu datele și regulile franceze.
- **Patru file**: Azi, Cuvinte, Vorbește, Progres. Pe Azi: peisajul (Mont-Saint-Michel, desenat ca SVG, cu variantă de noapte), butonul mare de rundă, greșelile și zilele la rând.
- **Runda** se poate întrerupe și continua; greșelile revin în aceeași rundă; la final apar cuvintele de reținut și „Repetă greșelile”.
- **Verbe, Antonime și sinonime, Perechi** pornesc direct de pe Azi, fără să schimbe nivelurile alese. Nivelurile, direcția și ordinea stau în „Ce exersezi”.
- **Primul ecran** întreabă nivelul, doar la cine nu are încă progres.
- **Progres**: răspunsuri pe ultimele 7 zile (se numără de la v44 încolo), progres pe niveluri.
- **Fonturi**: Jost și Figtree în loc de Literata, IBM Plex Mono și Special Elite. Teme de zi și de noapte noi; `le` albastru, `la` roz.
- **Neverificat de un vorbitor nativ**: textele noi din interfață.
- Cheile din `localStorage` și ID-urile cuvintelor sunt neschimbate; singura cheie nouă e `boitedefiches_days`.

**v43** — reparații, aproape fără schimbări de aspect.
- **Offline și actualizări**: aplicația nu mai șterge cache-urile altor aplicații de pe domeniu; pagina nouă nu se mai combină cu vocabularul vechi; merge offline și de la adresa fără `index.html`.
- **Progres**: avertisment când nu se poate salva; datele stricate se păstrează separat; două ferestre nu-și mai suprascriu progresul; seria folosește ora locală și crește la primul răspuns, nu la deschidere; benzile de frecvență țin cont numai de nivelurile alese.
- **Backup**: același fișier importat de două ori nu mai umflă cifrele; greșelile rezolvate nu reapar; seriile care se ating se unesc; setările sunt incluse; istoricul AI e opțional; cheia API nu intră niciodată.
- **„Doar greșeli"** merge și cu 1–3 cuvinte, include verbele și antonimele; 📖/⚡/🔄 ies din acest mod.
- **Lista proprie** rămâne după repornire. ID-urile fără coloană `id` vin acum din cuvânt, deci două liste nu mai împart progresul (progresul vechi de la `C-001`... rămâne salvat, dar nu se mai leagă de cuvinte). Import: `;`, tab, `sep=`, Windows-1250, UTF-16, antete în franceză.
- **Franceză**: *oignon* e masculin, *odeur* e feminin; „J'" înaintea vocalei; la timpurile compuse, „Il"/„Ils"; la verbele cu doi auxiliari (passer, sortir, rentrer, descendre, retourner) celălalt auxiliar nu mai apare ca greșeală; noir, autre, premier nu mai primesc variante la infinitiv; h aspirat și la cuvintele adăugate (*neverificat de un vorbitor nativ*).
- **Căutare** fără accente, cu articol („la maison", „l'école"), potrivirea exactă prima.
- **Navigare**: butonul Înapoi și Esc închid panourile; totul merge din tastatură; franceza e marcată pentru cititoarele de ecran.
- **AI**: erori în română, limită de timp, apăsarea dublă nu mai trimite de două ori, răspunsurile tăiate sunt semnalate, pozele pleacă micșorate și fără metadate.
- **Securitate**: textul din fișiere importate nu mai poate rula cod; SheetJS 0.18.5 → 0.20.3; CSV-urile exportate nu pornesc formule.
- Teste automate în `teste/`; versiunea se vede în Setări, jos.


**v42** — corecturi și lotul 7 (vocabularul).
- **Importul de liste .xlsx reparat**: biblioteca Excel era împachetată din v37 sub un nume greșit (`lib/xlsx_full_min.js` în loc de `lib/xlsx.full.min.js`), deci importul din Excel dădea eroare; CSV-urile nu erau afectate. În plus (ca în Karteikarten v142), service worker-ul o salvează la instalare, deci importul merge offline chiar de la prima folosire.
- **Auditul vocabularului** (3.541 → 3.542 intrări): 148 de intrări corectate, 6 șterse, 7 adăugate. Lista completă, cu motivul fiecărei modificări, e în `audit-vocabular-FR-v42.xlsx` (livrat separat).
  - **Gen greșit** (ex. la chaleur, la couleur, la tempête, la formule, l'horreur, le costume, le magazine, le pyjama).
  - **Substantive folosite doar la plural**, acum cu „les" (les gens, les vacances, les cheveux, les lunettes, les félicitations, les toilettes...).
  - **Articol pus greșit** pe adjective, adverbe, numerale și formule de adresare (fier, étrange, volontiers, mille, cent, madame...); și articol lipsă pe substantive (le canon, le marin, le baiser...).
  - **Verbe reflexive** scrise cu „se"/„s'" (se souvenir, se moquer, se dépêcher, s'évader...).
  - **Traduceri corectate** (ex. quelque = vreun, nu „ceva"; la foi = credință; la campagne = la țară; heurter = a lovi; „le élu" conținea un cuvânt englezesc).
  - **Șterse**: forme conjugate ajunse în listă din subtitrări (veuille, ramasse, comptais, brille, reparle, survit).
  - **Adăugate**: substantivele omografe care lipseau (le dîner, le souvenir, le devoir, le pouvoir, le rire, le savoir, l'être).
  - Parantezele și sensurile multiple („/") au rămas, cum s-a decis: ele deosebesc pronumele cu aceeași traducere (je/moi, tu/toi).
- **Nicio întrebare cu două răspunsuri corecte**: variantele greșite nu mai pot avea un sens românesc comun cu răspunsul (ex. la „pas" nu mai apare „non" = „nu"); verificat pe 2.250 de întrebări A1–C2.
- **Elidarea înaintea lui „œ"**: l'œil, l'œuf, l'œuvre (înainte: „le œil").
- **Clasificarea gramaticală** (pentru variante din aceeași categorie) recunoaște verbele reflexive și substantivele la plural.
- **ș și ț în titluri**: Special Elite nu are aceste litere; acum le ia din IBM Plex Mono (fontul aplicației), nu dintr-un font de sistem.
- Testat: suita nouă de vocabular (9 verificări), importul Excel offline (3), plus toate suitele anterioare și auditul de contrast — toate trecute.

**v41** — bara de sus pe telefon, reglată după testul pe dispozitiv.
- **Navigarea pe telefon coboară la 100%** (ca în Karteikarten v140): la 110%, pe telefonul real, bara se întindea pe trei rânduri și ocupa prea mult din ecran.
- **Două rânduri garantat**: bara de pe telefon e acum o grilă (titlul și 📖/⚡/🔄↔️ în stânga; Module/AI/Setări, apoi A−/A+ și scorul în dreapta), care nu poate crea un al treilea rând, oricât de mare ar fi textul — spre deosebire de v40, unde elementele se puteau rupe pe încă un rând. Spații mai strânse; procentul de zoom și ↺ rămân în antetele panourilor.
- Testat la lățimi de 320–599px (inclusiv 384 și 412px, Galaxy Ultra): două rânduri, 94px (sub 12% din ecran la 384px), fără suprapuneri; și cu textul mărit simulat la ~130% (setarea de mărire a textului din Android/Chrome): tot două rânduri, fără suprapuneri. Suitele anterioare rerulate, toate trecute.

**v40** — navigare cu mărime fixă și bara de sus pe două rânduri pe telefon (după modelul din Karteikarten v139).
- **Zoom-ul (A−/A+) mărește doar conținutul de citit**: cardurile, modulele, Ajutorul și toate textele. Navigarea (bara de sus, linia de sub ea și antetele tuturor panourilor: ←, titlul, A−/A+, comutatoarele FR/RO și Învățate/Aleator) are mărime fixă: pe telefon cea de la nivelul 1 de zoom (110%), pe calculator cea de la 100%. Elementele se inventariază automat din pagină (inclusiv în panourile închise); pentru fiecare se fixează, în px, doar proprietățile care depind de fontul de bază (font, spațieri, colțuri), iar valorile inline originale se păstrează. Măsurătoarea se reface la rotire/redimensionare. Titlul aplicației rămâne mereu vizibil (înainte dispărea peste 150%).
- **Telefon (sub 600px): bara de sus pe exact două rânduri** — titlul cu Module / AI / Setări, apoi 📖 ⚡ 🔄↔️ cu A−/A+ și scorul (`display:contents` pe containere + reordonare + separator invizibil). Sub 340px, titlul e puțin mai mic, ca să încapă întreg.
- Ajutorul explică noul comportament al zoom-ului.
- Testat: cele 72 de elemente de navigare identice la 85/100/130/170%, pe calculator și pe telefoane de 360 și 412px; bara pe două rânduri, fără suprapuneri, la lățimi de 320–599px (inclusiv 384px, Galaxy S24/S25 Ultra); calculatorul la 100% identic pixel cu pixel cu v39 (bara de sus și antetele Setări, Module, AI); suitele anterioare și auditul de contrast rerulate, toate trecute.

**v39** — lotul 6 („Exersează vorbitul") și instalarea / recomandarea aplicației.
- **🗣️ Exersează vorbitul** (portat din Karteikarten v103–v131): partener de conversație la nivel A2–B1, implicit 100% local, prin AI-ul integrat în Chrome (Gemini Nano), fără cheie și fără cost; alternativ prin Claude (cheia utilizatorului), cu aceeași interfață. Microfon (fr-FR) sau text, răspunsuri scurte cu o întrebare, rostite cu vocea franceză aleasă; rol opțional (aplicat automat înainte de prima replică, „↺ Nouă" la mijlocul conversației); mut; salvare în fișier text; mesaje separate pentru „nedisponibil", „se pregătește" și „se descarcă" (cu procent).
  - Specifice FR: Gemini Nano acceptă doar en/ja/es/de/fr, nu și româna — de aceea limbile se declară explicit (`expectedInputs` en+fr, `expectedOutputs` fr) atât la verificare, cât și la creare; instrucțiunile către model sunt în engleză, iar corectura e în franceză în modul local (cea românească o dă traducerea de dedesubt) și în română prin Claude. Rolul scris în română se traduce în franceză pentru modelul local.
  - Traducerea FR↔RO 1-la-1 (Translator + LanguageDetector) pornește chiar din click-ul de deschidere, cele trei componente deodată: la prima folosire Chrome descarcă pachetele de limbă și cere un gest recent al utilizatorului. Dacă totuși nu pornește, apare butonul „🌐 Activează traducerea română", care reîncearcă dintr-un click nou. Diacriticele din traducere trec prin aceeași corecție ş/ţ → ș/ț.
  - Părăsirea ecranului (←, alt modul, închiderea panoului, click pe fundal) oprește microfonul și rostirea.
  - 🤖 e acum mereu vizibil (înainte doar cu o cheie salvată), ca modulul local să fie accesibil fără cheie; în hub, „Exersează vorbitul" rămâne activ și fără cheie.
- **Instalare și recomandare** (după modelul din „Știri în neștire"):
  - Bannerul de instalare apare abia după prima rundă terminată (sau imediat, la utilizatorii care au deja cel puțin 15 cuvinte exersate); ✕ îl amână 14 zile, nu pentru totdeauna (vechiul marcaj permanent se transformă automat într-o amânare); bannerul „Versiune nouă" are prioritate.
  - Mod separat pentru Android/PC (butonul nativ „Instalează"), iPhone și iPad (pași cu iconița de Partajare; iPad-urile care se prezintă ca Mac sunt recunoscute după ecranul tactil) și browserele fără instalare (doar indicație în Setări).
  - Browserele interne (Facebook, Instagram, Messenger etc.): după ~2,5 s, „Deschide în Chrome" pe Android (adresă `intent://`, cu rezervă către site) sau „Copiază linkul" pentru Safari.
  - Secțiune permanentă „Instalare și recomandare" în Setări și în Ajutor, cu „📤 Recomandă aplicația" (Web Share, cu rezervă prin copiere în clipboard).
  - Previzualizarea linkului: etichete Open Graph și Twitter, imaginea `og-image.png` (1200×630, în culorile aplicației; textul românesc în Literata, pentru că Special Elite nu are ș/ț). `apple-mobile-web-app-title` aliniat cu `short_name` din manifest („Boîte de Fiches").
- Testat în browser real (Chromium, Playwright): 33 de verificări pentru „Exersează vorbitul" (cu AI local, traducere, microfon și Claude simulate), 34 pentru instalare și recomandare pe 7 tipuri de browser; suitele loturilor anterioare și auditul de contrast rerulate, toate trecute.

**v38** — două ajustări după v37.
- **Cuvântul de tradus, centrat pe calculator** (preluat din Karteikarten): pe ecrane cu mouse, de la 600px lățime, eticheta și cuvântul formează un bloc centrat orizontal și vertical deasupra variantelor, iar golul de la fonturi mici se împarte egal sus și jos (la 85%: 90/94px, față de 16/178px înainte). Cuvântul poate crește peste limita de telefon, dar la zoom mare rămâne exact cât era, ca variantele să nu coboare. Telefoanele și tabletele nu sunt atinse: capturi identice pixel cu pixel la 85%, 100% și 170%, în modul normal și pe verbe.
- **Ștampila „CORRECT !" pe tema întunecată**: fundalul ei semitransparent lăsa să treacă cardul închis, iar contrastul cobora la 3,8:1. Acum fundalul e opac pe tema întunecată (4,6:1).
- Suitele de teste ale versiunii v37 rerulate integral, toate trecute.

**v37** — alinierea cu Karteikarten (DE v134), loturile 3, 4 și 5: interfața și navigarea, tema întunecată, vocea și modulul „Cuvinte în pereche".
- **Interfață și navigare** (lotul 3):
  - **Setări pe tot ecranul**, cu antet fix (← Înapoi, titlu, zoom), redenumite din „Setări listă"; secțiunea „Mărime font" (dublura zoom-ului) eliminată.
  - **Panou nou „Module"** (butonul cu grila de pătrate din bara de sus, înlocuiește 🎤): „Cuvintele mele exersate", „Cuvinte în pereche" și „Caută un cuvânt", mutate din Setări. Se deschide neutru, fără focus automat pe căutare.
  - **Navigare unificată**: fiecare panou are ← Înapoi, care duce exact de unde ai venit (lista de cuvinte → Module sau „Cuvinte noi în context"; „Cuvinte în pereche" → Module). În AI, un singur antet cu titlu dinamic și un singur ← (modul → hub, „Detaliu istoric" → „Istoric", hub → închide); cele 7 butoane vechi eliminate. Click pe fundal = ieșire completă, fără redeschideri.
  - **Butoane rapide 📖 / ⚡ / 🔄↔️** sub titlu, în locul subtitlului static. Starea se deduce din nivelurile reale (inclusiv la pornire), „📖" ține minte ultima selecție normală și după reîncărcare, iar în Setări se memorează doar selecția finală, la închidere (nu stările intermediare de la debifări succesive).
  - **Bara de sus la zoom extrem**: se împarte pe două rânduri, titlul dispare peste 150%. **Relief** discret pe butoane. Lățime maximă 760px pe ecrane mari.
- **Tema întunecată** (lotul 4): comutabilă din Setări → „Aspect", aplicată din `<head>` (fără „clipici"), cu bara de sistem sincronizată. `--le`/`--la`, roșul și verdele luminate păstrând nuanța; culorile fixe din CSS trecute în variabile; „Următoarea"/„Rundă nouă" rămân întunecate; „Sari" și ✕ lizibile; culoare explicită a textului pe butoane. Specifice FR: ștampila păstrează culorile închise (fundalul ei rămâne deschis), iar butoanele aurii primesc text închis pe tema întunecată. Audit automat de contrast pe toate ecranele: zero texte sub pragul WCAG pe tema întunecată.
- **Voce** (lotul 5): **voce română** selectabilă separat de cea franceză, **viteza vorbirii** (0.5x–1.5x, implicit 1.0, înainte fix 0.9) și **volumul rostirii** (0–100%), valabile la ambele voci. Corectat în trecere: preferințele de voce se citesc acum înainte de popularea listelor, altfel vocea salvată putea fi înlocuită la pornire cu prima voce de rețea, iar cursoarele arătau valorile implicite.
- **„Cuvinte în pereche"** (lotul 5): 10 cuvinte ascunse (doar rostite) și traducerile lor amestecate; tap = ascultare + selecție, ținut apăsat = indiciu temporar, derularea peste un buton nu-l activează; FR/RO ascuns, Învățate/Aleator; cuvintele ratate revin cu prioritate; nu modifică stelele. Specifice FR: cuvintele franceze apar și se aud cu articol (cu elidare), iar o rundă nu conține niciodată două cuvinte cu aceeași traducere (je/moi = „eu") — verificat pe 300 de runde aleatoare A1–C2, zero ambiguități.
- **Ajutor** actualizat pentru toate cele de mai sus.
- Testat în browser real (Chromium, Playwright): 44 de verificări pentru lotul 3, 12 pentru tema întunecată plus auditul de contrast, 32 pentru voce și „Cuvinte în pereche" (cu motor de sinteză simulat, inclusiv fără voci românești). Toate trecute.

**v36** — alinierea cu Karteikarten (DE v134), loturile 1 și 2: fundația (date, stocare, resurse locale, securitate) și partea AI.
- **Importul de backup combină progresul** (până acum îl suprascria complet): încercările și răspunsurile corecte se adună, seria și marcajul de greșeală se iau de pe cea mai recentă folosire, cuvintele proprii se combină după ID, greșelile active se reunesc (max. 200). Setările rămân cele locale. Logica e cea testată în aplicația germană, cu structura de date verificată identică.
- **Protecția datelor** — aplicația cere browserului să nu șteargă automat progresul (doar dacă există deja cuvinte exersate); memento discret de backup (min. 20 de cuvinte, fără backup în ultimele 30 de zile; amânabil 30 de zile).
- **Banner „O versiune nouă e gata"**, doar la o actualizare reală, nu la prima vizită.
- **Fonturi găzduite local** (folderul `fonts/`, identic cu cel din Karteikarten) și **biblioteca Excel încărcată doar la nevoie** (folderul `lib/`): aplicația nu mai încarcă nimic din exterior la pornire. Fonturile se salvează pentru offline fără să poată bloca actualizarea.
- **Fonturi centralizate** în 3 variabile (63 de declarații), **Literata 600**, ultimele mărimi de font din pixeli trecute în `rem`.
- **CSP**: aplicația poate comunica doar cu propriul site și cu API-ul Anthropic; escapare adăugată la numele vocilor și la textul recunoscut din microfon.
- **Partea AI, adusă la nivelul Karteikarten v134** (lotul 2):
  - **Temperatura pe tip de sarcină** — verificările (revizuire, retraducere de control, comparare, marcare) pe 0,2; traducerea pe valoarea implicită (testele din aplicația germană au arătat că temperatura mică inventa expresii idiomatice); generarea de exerciții și texte pe 0,8, simplificarea pe 0,4. Plasă de siguranță: dacă un model refuză parametrul, cererea se repetă fără el.
  - **Revizuirea întoarce doar corecturile** (perechi numerotate sau „OK"), nu tot textul rescris: mai puțini tokeni de ieșire și niciun risc de „îmbunătățire" a perechilor corecte. Răspunsurile în formatul vechi sunt acceptate în continuare.
  - **Două reguli noi de formă în revizuire**: mai-mult-ca-perfectul românesc („înțelesese", nu „înțeleguse") și colocațiile fixe („faire attention" = „a fi atent"). Regula germană despre expresiile idiomatice nu a fost preluată intenționat: aici sensul e verificat separat, de retraducerea de control.
  - **Corectura reală a textului tău** (gramatică, acorduri, conjugare, topică), fără reformularea a ce e deja corect; **evidențierea corecturilor** și butonul **„💬 Explică corecturile"**.
  - **Textul utilizatorului între etichete XML**, în locul ghilimelelor triple; **corecții automate** pe textul românesc („quando" → „când", ş/ţ → ș/ț); liniile franceze nu sunt atinse.
  - Testat: 8 teste de logică pe funcțiile franceze și 12 verificări în browser real, pe lanțul complet de traducere, plus suita lotului 1 rerulată integral.
- Testat în browser real: 22 de verificări (prima vizită, fonturi, instalare offline, importuri CSV/Excel, export și **import cu combinare**, CSP, cele 5 ecrane AI, bannerul de actualizare), plus memento-ul și protecția în 3 scenarii. Toate trecute.

**v35** — separarea generării de traducere, în cele 4 module care generau conținut nou (nu Traducere/Corectură, care sunt deja traduceri de la sursă). Descoperire prin comparație cu aplicația-soră germană, verificată riguros înainte de implementare (nu totul din propunerea inițială s-a confirmat corect).
1. **Arhitectură nouă, per modul**: un **Agent 1** dedicat generează conținutul STRICT într-o singură limbă (fără traducere inclusă, format numerotat pe propoziții), apoi un **Agent 1.5** nou, separat, traduce — cu prompt dedicat exclusiv acurateței și consecvenței (nu doar fluenței). Motiv: un singur apel care generează ȘI traduce simultan tinde spre traduceri inconsecvente (același concept tradus diferit de două ori în text) sau adaugă/omite nuanțe.
2. **Aplicat la Simplifică, Exersează ce ai învățat (bidirecțional FR↔RO), Descrie o poză, și Cuvinte noi în context** (regulile 2bis/3bis despre cuvinte invariabile, păstrate EXACT neschimbate). Traducerea liberă (mod „Traducere") rămâne neschimbată — nu e o sarcină de generare, e deja o traducere de la sursă, separarea nu i se aplică.
3. **Păstrat, nu înlocuit**: pipeline-ul de revizuire de formă + verificare de fidelitate prin retraducere independentă (`translateWithReview`), aplicat DUPĂ recombinarea în perechi `[FR]`/`[RO]` — rezultatul combină acum ambele îmbunătățiri, nu una în locul celeilalte.
4. **Bug real evitat, găsit la implementare**: mecanismul de fidelitate presupune mereu franceza ca limbă-sursă autoritară (verifică dacă traducerea română corespunde francezei) — la Exersare, când textul se generează în română (direcție RO→FR), aplicarea neschimbată ar fi verificat greșit direcția, riscând să „corecteze" greșit română deja corectă. Restricționat să ruleze doar când sursa generată chiar e franceza.
5. **Verificare riguroasă a recomandărilor primite**, înainte de implementare — nu toate s-au confirmat: „textul de Ajutor zice 3 texte" era parțial greșit (doar un comentariu de cod, nu textul vizibil utilizatorului); „backup-ul suprascrie fără avertisment, e un bug" s-a dovedit fals — mesajul din aplicație spune deja explicit „Progresul curent va fi suprascris" înainte de acțiune, comportament deliberat, nu bug.
6. **Testat programatic, exhaustiv**: 12 verificări pe piesele comune noi (`parseNumberedLinesAny`, `translateNumberedLines`, `generateThenTranslate`, toate cele 4 prompturi noi, regulile 2bis/3bis confirmate păstrate exact), plus 5 verificări end-to-end pe pipeline-ul complet de 4 agenți al modulului de Context — toate trecute, plus regresie confirmată (50 de runde, 0 erori).

**v34** — mini-player de ascultare (Play/Pauză/Stop), la toate cele 6 secțiuni cu conținut mai lung — Traducere & Corectură & Simplifică, Exersează ce ai învățat, Cuvinte noi în context (ambele texte, separat), Descrie o poză, Istoric detaliu. Rezolvă o problemă reală: până acum, odată pornită ascultarea, nu exista nicio cale s-o oprești înainte de final. Butoane mari, aerisite (52px înălțime, spațiate), două: Redă/Pauză (comută) și Oprește. Derularea cu ±secunde a fost analizată și abandonată deliberat — Web Speech API nu expune deloc o poziție de timp în vorbirea sintetizată (spre deosebire de `<audio>`), orice aproximare ar fi fost inconsecventă; păstrat simplu, doar ce e nativ și sigur. Nu s-a atins deloc ascultarea de pe carduri/rezultate de căutare (cuvinte singure, unde un singur tap-ascultare rămâne suficient). Testat programatic — 21 de verificări (ciclul complet Redă→Pauză→Reia→Oprește, izolare corectă între playere diferite — pornirea unuia oprește vizual celălalt, integrare cu regula de „ascultare blocată până la dezvăluire" la Exersează, comportament sigur pe text gol) — toate trecute, plus regresie confirmată.

**v33** — buton de ascultare adăugat la modulul „Cuvinte noi în context" — verificat, era singurul dintre cele 4 secțiuni de rezultat AI (Traducere, Exersează, Descrie, Context) care nu avea deloc buton „🔊 Ascultă", nu doar pe telefon — lipsea din construcție, în toate contextele, nu „a dispărut" la o modificare recentă. Adăugate 2 butoane separate (câte unul per text), fiecare ascultă strict textul lui, cu marcajele `{{...}}` curățate automat (deja gestionat de `parseTaggedAiResult`, doar nefolosit până acum aici). Testat programatic — 9 verificări (existența butoanelor, separarea corectă text1/text2, curățarea marcajelor, resetare la redeschidere, fără eroare pe text gol) — toate trecute, plus regresie confirmată.

**v32** — bug real reparat: butonul „flotant" de confirmare selecție (lista „Cuvintele mele exersate", mod selecție) folosea `position:fixed`, ancorat undeva pe ecran, independent de contextul cu care interacționai — se putea suprapune cu butonul static din secțiunea „Alese". Rescris complet: acum e generat dinamic, inserat **imediat sub rândul pe care s-a dat ultimul click** (nu neapărat ultimul din ordinea de sortare curentă) — se mută la fiecare click, mereu vizibil chiar lângă ultima alegere, indiferent de scroll. Testat programatic — 12 verificări (poziție exactă în DOM relativ la rândul clicked, mutarea corectă la un click nou, dispariția completă la deselectare totală, funcționarea confirmării) — toate trecute, plus regresie confirmată.

**v31** — regândire completă a mecanismului de verificare a traducerii AI, nu doar reguli adăugate.
1. **Cauza reală identificată**: toate erorile mai grave găsite la testare (sens inversat, idiomuri cu sentiment opus, fragmente incoerente nesemnalate) aveau un numitor comun — Agentul 2 (revizorul) depindea de **auto-conștientizare** (regula `[UNCERTAIN]`) ca să detecteze o problemă, dar tocmai greșelile periculoase sunt cele care „sună" corect, fluent, convingător — Haiku nu-și „simte" greșeala, deci nu o marchează niciodată.
2. **Mecanism nou, Agentul 2b**: verificare de fidelitate prin **retraducere independentă**, nu prin auto-recitire. Textul românesc e retradus înapoi în franceză, „orb" (într-un apel separat, care NU vede franceza originală deloc), apoi cele două variante franceze sunt comparate obiectiv de un al treilea apel — o divergență de sens devine un semnal MĂSURABIL, nu unul care depinde de introspecție. Doar liniile cu divergență confirmată sunt trimise, STRICT pe acea bucată, către `claude-sonnet-5`.
3. **Agentul 2a (revizuire), restrâns strict la FORMĂ** — acorduri, punctuație, „dont", naturalețe posesive; regulile de sens/idiom/fragmente eliminate de-acolo (deveniseră responsabilitatea noului mecanism), prompt mai concis, mai concentrat.
4. **Strat de prevenție** adăugat direct în promptul traducătorului (Agentul 1) — aceleași capcane cunoscute (timp verbal, cauzalitate, idiom-cu-sentiment-opus) menționate condensat, ca să fie evitate din start, nu doar detectate ulterior.
5. **Modulul „Cuvinte noi în context" redus la 2 texte** (de la 3) — revizuire acum **per text**, nu concatenată pe toate deodată (reduce diluarea atenției pe volum mare, un factor identificat ca posibilă cauză a erorilor scăpate anterior); cele 2 texte procesate în **paralel** (`Promise.all`), reducând timpul de așteptare.
6. **Cost**: rămâne pe Haiku pentru toți pașii de bază (traducere + formă + retraducere + comparare — 4 apeluri Haiku per traducere, față de 2 înainte), Sonnet intervine DOAR la divergență confirmată obiectiv, nu la orice ezitare — țintă păstrată: cost redus, calitate maximă unde chiar contează.
7. **2 bug-uri reale de regex găsite și reparate în timpul construcției** (nu la testare externă) — `\s*` la parsarea liniilor numerotate includea `\n`, „mânca" involuntar linia următoare; corectat cu spațiu orizontal explicit (`[ \t]*`), verificat pe cazuri care expuneau exact problema.
8. **Testat exhaustiv, programatic**: 28 de verificări noi, toate trecute — inclusiv cazul exact raportat de utilizator (`Dieu merci`→`Dumnezeu ferește`, corectat corect prin escaladare la Sonnet), confirmarea că Sonnet NU se declanșează la traduceri corecte (cost zero suplimentar în cazul normal), toate căile de eșec (parsare eșuată, rețea căzută, structură neașteptată — fiecare cu fallback sigur la varianta anterioară), plus regresie completă pe bug-ul critic de la v24 (50 de runde, 0 erori).

**v30** — bug de elidare franceză reparat, plus 8 corecții de date în vocabular, găsite prin testare reală.
1. **Elidare (l') lipsă în 4 locuri din cod**: `formatSide()` (cardul principal) avea logica corectă, dar 4 alte locuri — lista „Cuvintele mele exersate", rezultatele de căutare, mesajele de confirmare la adăugare/suprascriere de cuvinte — concatenau articolul + cuvântul direct, fără verificare (`la affaire`, `le ami`, `le argent` în loc de `l'affaire`, `l'ami`, `l'argent`). Unificat într-un helper comun (`formatArticleWord()`), ca bug-ul să nu se mai poată repeta la un al 5-lea loc viitor.
2. **Excepția „h aspirat", lipsă complet** — `needsElision()` trata orice cuvânt care începe cu „h" ca elidabil, dar franceza are două tipuri: h mut (elidiază: `l'homme`, `l'heure`) și h aspirat (NU elidiază: `la haine`, `le hall`, `le hasard`). Verificate manual toate cele 61 de cuvinte cu H din vocabular — 8 sunt aspirate (`haine`, `hall`, `hanche`, `haricot`, `hasard`, `hauteur`, `honte`, `héros`), adăugate ca excepții explicite.
3. **8 corecții de date în `vocab-data.js`**: `dieu`→`Dieu` (majusculă, fără articol — uzul curent, monoteist, care se potrivește traducerii „Dumnezeu"; „un dieu"/cu articol e pentru o divinitate generică, alt sens), plus 7 adjective/adverbe care aveau articol `le` rămas din greșeală, deși nu au uz de substantiv (`odieux`, `marrant`, `terriblement`, `crucial`, `vital`, `global`, `chaleureux`). Verificate și ~150 de alte cazuri suspecte (sufixe tipice de adjectiv) — restul erau substantive legitime; ~5 cazuri ambigue (`collectif`, `dynamique`, `créatif`, `cynique`, `lointain`, care au uz real de substantiv în anumite contexte) lăsate neatinse.
4. **Testat end-to-end, cu DOM real**, exact pe cazurile raportate — inclusiv lista de selecție cuvinte pentru modulul AI „Cuvinte noi în context" (aceeași listă ca „Cuvintele mele exersate") — toate cele 3 liste afectate confirmate corecte, plus regresie pe selecția multiplă de niveluri.

**v29** — completări mari, uniformizare cu aplicația-soră germană, plus reorganizare documentație.
1. **Lista „Cuvintele mele exersate" refăcută complet**, după modelul german — căutare liberă RO/FR, sortare cu direcție (Stelute ↓/↑, Alfabetic, Doar greșite), rânduri verticale scrolabile (nu chip-uri pe orizontală, care produceau un „perete" de etichete greu de parcurs), buton de confirmare flotant, nivel-pentru-text ales explicit de utilizator (nu mai dedus automat din cuvintele alese). Corectat pe drum: sortarea după stelute folosea `.correct` brut, nu formula `streak+1` folosită peste tot în restul aplicației.
2. **Modul nou „📷 Descrie o poză"** — încarci o imagine (galerie/clipboard), Claude o descrie strict din vocabularul tău exersat cu succes la nivelul ales (același prag ca la „Exersează ce ai învățat"), cu traducere română și ascultare.
3. **Modul nou „📖 Simplifică"** — al treilea mod în toggle-ul Traducere/Corectură, lipești un text francez greu, primești o versiune simplificată la nivelul țintă ales (vocabular/structuri tipice CEFR general, nu neapărat cuvintele tale personale — diferă intenționat de „Exersează ce ai învățat"). A necesitat și o refactorizare utilă: handler-ul principal de traducere avea logica de revizuire+escaladare duplicată inline, separat de helper-ul `translateWithReview()` deja construit pentru modulul Descriere — unificate, Traducere și Simplificare folosesc acum exact același cod, ca în germană.
4. **Regulă lipsă, adăugată la „Exersează ce ai învățat"**: fidelitate față de temă (regula 4b din promptul german) — dacă tema are mai multe părți (ex. „vacanță la munte"), textul trebuie să rămână recognoscibil legat de ambele, nu doar de partea mai ușor de scris cu vocabularul disponibil; cu exemple concrete.
5. **Secțiunea ❓ Ajutor, reorganizată complet** — grupată explicit pe 5 părți (Bazele aplicației, Module de exersare speciale, Modulul AI, Cuvintele mele exersate, Alte funcții), cu subsecțiune nouă, dedicată, pentru lista de cuvinte (căutare/sortare/selecție), strict din perspectiva utilizatorului.
6. **README rescris complet** — mutat strict pe conținut de dezvoltator (arhitectură, structuri de date, algoritmi, metodologie de testare), fără narațiune de funcționalități (asta trăiește acum doar în Ajutor, ca să nu existe două surse de adevăr divergente).
7. **Testat programatic, exhaustiv, la fiecare pas**: mecanismul de listă (streak+1, filtrare, sortare, selecție cu plafon, tranziții), promptul de simplificare, regula 4b, plus regresie confirmată pe bug-ul critic de la v24 (selecție multiplă de niveluri) — 50/50 runde fără erori după toate schimbările.

**v28** — 4 corecții la modulul „Cuvinte noi în context" (nou în v27), găsite la testare reală:
1. **Listă fără scroll propriu** — „Cuvintele mele exersate" afișa toate cuvintele ca un perete de etichete, fără zonă limitată; acum are propria zonă scrolabilă (max 38% din înălțimea ecranului), independentă de restul panoului.
2. **Cuvinte invariabile confundate cu cuvinte diferite ce încep la fel** — cuvântul țintă „par" (prepoziție) genera/marca greșit „parler", „partir", „parce que" în loc să folosească „par" însuși — modelul interpreta „adaptează la orice formă gramaticală" ca „găsește un cuvânt înrudit care poate fi conjugat", chiar și pentru cuvinte invariabile care n-au deloc forme flexionate. Reparat în **ambele** prompturi (generare + marcare), cu distincție explicită variabil/invariabil și exemplul exact raportat, ca exemplu concret negativ.
3. **Filtrul de nivel din listă nu acoperea C1/C2 deloc** — avea doar gruparea grosieră A1-A2/B1-B2; extins la toate cele 6 niveluri CEFR individuale, plus „Cuvintele mele" separat. Reparată și o legătură ruptă rezultată din asta (generarea manuală deducea acum corect nivelul din cuvintele alese, nu din vechiul filtru pe grupuri).
4. **Sortare după nivel, lipsă** — exista doar stelute/alfabetic; adăugată, cu ordinea CEFR corectă (A1→C2).
5. **Bonus, neraportat dar găsit pe drum**: butonul de confirmare a selecției nu era vizibil constant la liste lungi — acum „flotant" (`position:sticky`), rămâne la baza zonei vizibile indiferent cât ai scrollat prin cuvinte.

Toate testate programatic (16 verificări suplimentare) și verificate cu regresie pe bug-urile critice anterioare (selecția multiplă de niveluri, v24) — 0 erori.

**v27** — modul nou, mare: **🆕 Cuvinte noi în context**. Diferit de „Exersează ce ai învățat" — aici nu te testezi, ci vezi cuvinte abia întâlnite (văzute o dată sau de două ori) folosite natural, de mai multe ori, în situații diferite, cu traducerea română vizibilă direct (nu ascunsă).
- **Selecție cuvinte** — automată, direct din progres (fără AI, gratuit, instant), sau manuală, dintr-o listă nouă și separată, „📋 Cuvintele mele exersate" (accesibilă și din ⚙ Setări pentru răsfoit liber, cu filtre de nivel și sortare), plafon 5 cuvinte.
- **Pipeline în 3 agenți**: (1) generare — 3 texte scurte, independente, fiecare folosind TOATE cuvintele țintă cel puțin o dată, la orice formă gramaticală naturală cere contextul; (2) revizuire — reutilizează agentul de gramatică/ortografie + escaladarea existente, aplicat pe liniile extrase din toate cele 3 texte, recombinate apoi pe baza numărului de linii reținut înainte de revizuire; (3) marcare — un agent nou, dedicat, încadrează cu `{{...}}` fiecare apariție a cuvintelor țintă în liniile franceze finale, cu **verificare de siguranță pe linie** (dacă eliminarea marcajelor nu reproduce exact linia originală, acea linie rămâne simplă, fără evidențiere).
- **Randare marker-aware, centralizată** — `parseTaggedAiResult()` transformă acum `{{cuvânt}}` în evidențiere roșie oriunde apare, deci Istoricul și exportul beneficiază automat, fără cod duplicat; citirea cu voce și exportul text/PDF curăță marcajele automat.
- **Plasă de siguranță pentru format lipsă** — dacă `[TEXT1]`/`[TEXT2]`/`[TEXT3]` lipsesc complet din răspuns, conținutul `[FR]`/`[RO]` existent e recuperat și împărțit în 3, în loc de casete goale.
- Istoric — sursă nouă, `[nou]`, cu evidențierea păstrată la redeschidere (se salvează textul final, marcat și revizuit, nu ciorna dinaintea marcării).
- **Testat programatic, exhaustiv**: 26 de verificări (5 obligatorii + bonus) — extragere/recombinare cu revizuire simulată, `splitIntoThreeTexts` pe format normal ȘI complet absent, `extractCoreWord` pe cazul real din vocabular, `deriveLevelGroupFromWords` pe toate cazurile (majoritate/egalitate/fără nivel clar), confirmare că promptul conține explicit nivelul țintă, randare marker-aware, și plasa de siguranță pe linie — toate trecute.
- **Bug real găsit pe drum**: `mistakeIds` e `Array`, nu `Set` — codul nou folosea `.has()`, care ar fi aruncat eroare la filtrul „doar cu greșeală activă"; corectat la `.includes()`.
- Regresie verificată: selecția multiplă de niveluri (A1+Conjugare verbe+C1+C2+Antonime, bug reparat la v24) — 50 de runde, 0 erori.

**v26** — bug vizual reparat: chip-ul de direcție de pe carduri (deasupra întrebării) afișa „DE → RO"/„RO → DE" în loc de „FR → RO"/„RO → FR" — text rămas hardcodat dintr-o versiune veche, într-un loc pe care scanările automate de „reziduuri germane" nu-l prinseseră (nu conținea cuvinte căutate ca „german"/„Karteikarten", doar litera „DE" izolată). Restul logicii (ce parte a cardului arată franceza vs. română) era deja corectă — doar eticheta afișată era greșită. Verificat funcțional pe toate cele 3 opțiuni de direcție (FR→RO, RO→FR, mixt).

**v25** — pipeline de traducere extins de la 2 la 3 pași, plus 4 categorii noi de verificare la revizuire.
- **Promptul de revizuire (pasul 2)** acoperea deja topică și acord gen/număr articol-substantiv, dar îi lipseau: **acordul participiilor** (cu „a fi"/pasiv, separat de acordul articol-substantiv), **fidelitate de sens** (o propoziție poate fi corectă gramatical dar să spună altceva decât originalul), **expresii idiomatice** (traduse mecanic, cuvânt-cu-cuvânt, în loc de echivalentul natural din limba țintă), și **interzicerea cuvintelor inventate** (compuse fabricate, plauzibile dar inexistente). Toate patru adăugate, fiecare cu exemplu concret negativ+pozitiv (regulile abstracte nu sunt suficiente pentru un model mic — aceeași lecție aplicată deja la cratime/acord).
- **Pas nou, al treilea, rar și țintit**: dacă la revizuire modelul întâlnește o bucată de care chiar nu e sigur (nu ezitare minoră de stil), o marchează explicit (`[UNCERTAIN]...[/UNCERTAIN]`) în loc să ghicească — doar acea bucată exactă (nu tot textul) e trimisă mai departe către un model mai capabil (`claude-sonnet-5`), pentru o a doua opinie. Cost suplimentar doar când chiar e nevoie, nu la fiecare traducere.
- **`callClaude`** primește acum parametru opțional de model (implicit tot Haiku pentru restul aplicației — neschimbat).
- **Testat programatic, exhaustiv**: extragere segmente marcate (fără marcaje / un marcaj / mai multe, cu ordinea păstrată), recombinare corectă după „rezolvare", fallback sigur la nepotrivire de număr de răspunsuri sau la eroare de rețea, și confirmare că mecanismul NU se declanșează deloc (fără apel API suplimentar) când nu există nimic marcat — 15 verificări, toate trecute.

**v24** — bug critic reparat: pagină aproape goală / rundă nouă blocată la selecții multiple de niveluri.
- **Cauza exactă**: la construirea unei runde, pentru fiecare cuvânt normal (A1-C2) se calculau distractori parcurgând TOATE cuvintele active — dar dacă erau selectate simultan și nivelurile „Conjugare verbe" și/sau „Antonime & Sinonime" (structuri de date complet diferite, fără câmpul `.fr`), funcția de clasificare gramaticală (`classifyWord`) crăpa pe ele (`Cannot read properties of undefined (reading 'trim')`), oprind tăcut toată construcția rundei.
- **De-aici veneau exact simptomele descrise**: pagină goală (eroare neafișată, doar conținut vechi rămas), intermitent (depindea de ce combinație de cuvinte extrăgea aleatoriu eșantionul rundei — uneori pica pe combinația care crăpa, uneori nu, explicând de ce „după câteva refresh-uri apar"), și butonul „Rundă nouă" blocat (apela aceeași funcție afectată).
- **Fix**: distractorii unui cuvânt normal se aleg acum strict din alte cuvinte normale, excluzând explicit intrările „Conjugare verbe"/„Antonime & Sinonime" din calcul (oricum n-ar fi avut sens ca distractori pentru o întrebare de traducere obișnuită).
- **Verificat riguros**: reprodus bug-ul cu certitudine (eroare exactă confirmată pe codul vechi), apoi testat fix-ul pe 13 combinații diferite de niveluri × 30 de runde fiecare (390 runde total, inclusiv toate nivelurile + Verbe + Antonime simultan) — 0 erori.

**v23** — corecție de calitate a traducerii, găsită prin testare pe text real (articol Le Monde): „une aide" era tradus greșit „o ajutoare" (formă de plural, articulată greșit la singular — corect: „un ajutor"). Nu era doar o greșeală izolată, ci un gol real în pipeline-ul de doi agenți:
1. **Promptul de traducere** (agentul 1) — adăugată o regulă explicită despre acordul gen/număr al substantivelor românești alese, cu exemplul concret „o ajutoare"→„un ajutor" (regulile abstracte nu sunt suficiente pentru un model mic ca Haiku — are nevoie de exemplu concret, negativ+pozitiv, aceeași lecție aplicată deja la cratime).
2. **Promptul de revizuire gramaticală** (agentul 2) — menționa doar acorduri adjectiv-substantiv/participiu-subiect, dar **omitea explicit acordul articol-substantiv** (exact cazul „o ajutoare"); plus, formularea „NU înlocuiești cuvinte" risca să fie interpretată prea larg, tratând o formă greșită ca pe o alegere deliberată de netins. Clarificat explicit: corectarea formei (gen/număr) unui cuvânt deja ales nu e „înlocuire de cuvânt".
3. **Plasă de siguranță întărită** — verificarea că rezultatul revizuit e valid controla doar dacă mai are etichete `[FR]/[RO]`, nu și dacă numărul de perechi s-a păstrat; la texte lungi, multi-paragraf, o pierdere/contopire silențioasă de conținut la pasul 2 ar fi trecut neobservată. Acum se compară explicit numărul de perechi înainte/după revizuire — dacă nu se potrivește, se păstrează traducerea nerevizuită (mai sigură decât una scurtată).
4. Notă onestă adăugată în textul de ajutor despre limitele reale ale modelului Haiku (cel mai ieftin) pe texte lungi/complexe.

**v22** — 3 timpuri noi la modulul „Conjugare verbe": imparfait, plus-que-parfait, futur simple (pe lângă présent și passé composé, existente deja). Lista de verbe redusă de la 136 la **100, cele mai frecvente** (după rangul real din `fr_50k.txt`), ca extinderea la 5 timpuri să nu se piardă în cazuri rare.
- **Imparfait** — derivat algoritmic (rădăcina de la „nous" prezent minus „-ons"), cu excepția reală unică din toată limba (être) și 3 excepții tehnice de ortografie (manger/changer/commencer, unde nous/vous pierd „e"/„ç"-ul suplimentar).
- **Futur simple** — regulă generală (infinitiv, cu -re care pierde „e" final) + tabel de rădăcini neregulate pentru ~15 verbe frecvente (être→ser-, aller→ir-, faire→fer-, venir→viendr- etc.), inclusiv dublarea de consoană la appeler (appellerai) și mourir (mourrai).
- **Plus-que-parfait** — auxiliarul la imperfect + același participiu/acord de la passé composé, fără date noi, doar reutilizare de cod.
- **Bug real găsit la testare**: elidarea reflexivă (m'/t'/s' vs. me/te/se) era calculată static, presupunând doar formele de prezent ale lui être (unde doar „es"/„est" încep cu vocală) — la plus-que-parfait, auxiliarul e la imperfect, unde TOATE cele 6 forme (étais/était/étions...) încep cu vocală, deci toate persoanele reflexive au nevoie de elidare, nu doar 2. Corectat: elidarea se calculează acum dinamic, după prima literă a formei reale de auxiliar folosite, nu dintr-un tabel fix.
- **Testat exhaustiv**: toate cele 3000 de întrebări posibile (100 verbe × 6 persoane × 5 timpuri) au exact 4 opțiuni unice; verificare suplimentară, automată, că nu mai există nicio formă reflexivă neelidată greșit, nicăieri.

**v21** — verificare de audit după v20 (fără funcționalitate nouă, doar corecții de precizie):
1. **0 reziduuri germane găsite** — scanare exhaustivă (text, cod, ID-uri HTML, clase CSS, funcții) — nimic rămas din Karteikarten.
2. **Paritate completă cu germana confirmată programatic** — comparație funcție-cu-funcție, ID-cu-ID, clasă-cu-clasă între cele două `index.html`; singurele diferențe sunt cele franceze specifice, așteptate (Corectură franceză, elidare, passé composé etc.) — nimic lipsă (în afara modulului „Îngrijire"/PFLEGE, exclus intenționat, nefiind relevant pentru franceză).
3. **Corecții text de Ajutor** — descrierea modulului AI încă spunea „două funcții separate", frazare rămasă de dinainte de restructurarea în hub (v20); actualizată să reflecte cele 3 destinații. O altă frază („redirecționează spre exercițiu") era ambiguă după apariția modulului nou „Exersează ce ai învățat" cu acest nume exact — clarificată.
4. Secțiunea de Confidențialitate menționează acum explicit istoricul AI ca dată stocată local.
5. **15 teste funcționale suplimentare** (DOM real, jsdom) — navigare hub completă, prag „cunoscut", salvare/randare istoric cu tag-uri corecte, verificare de regresie pe Verbe/Antonime — toate trecute.

**v20** — replicat din Karteikarten (aplicația-soră germană): două module noi mari, plus restructurare a panoului AI.
- **🤖 Panoul AI restructurat ca hub** — 3 destinații: Traducere & Corectură (ce exista deja), 📝 Exersează ce ai învățat (nou), 📜 Istoric (nou).
- **📝 Exersează ce ai învățat** — Claude generează un text scurt, pe o temă la alegere, folosind STRICT vocabularul deja exersat cu succes (prag exact: cel puțin 2 răspunsuri corecte, cumulat, per cuvânt) — nu tot vocabularul din aplicație. Grupare pe 2 niveluri (A1-A2 → max 60 cuvinte; B1-B2 → max 100, cu A1-A2 permis liber ca bază gramaticală). Plafon strict de 15% cuvinte din afara listei cunoscute. Direcție aleasă manual (FR sau RO). Traducerea rămâne ascunsă până apeși „Arată traducerea", cu loc pentru propria încercare înainte — comparație directă, salvată automat în Istoric.
- **📜 Istoric** — toate traducerile/corecturile/exercițiile AI, cu filtrare an/lună, sortare, selecție și ștergere în masă, view de detaliu (inclusiv „Exersarea ta" vs. traducerea corectă, la exerciții), export JSON (pentru combinat între dispozitive)/CSV/PDF, import cu deduplicare automată, și analiză de „cuvinte frecvente, neadăugate" (scanează istoricul, sugerează cuvinte franceze repetate de 2+ ori, absente din vocabular — adăugare cu un tap).
- **Bug real găsit pe drum**: fișierul avea două implementări duplicate ale pipeline-ului de revizuire gramaticală (de la o versiune anterioară), care rulau de două ori la fiecare traducere — consolidat la o singură trecere.

**v19** — corecție de gramatică română: eticheta implicită de pe cardurile modului obișnuit de traducere era „Traduce" (fără sens gramatical clar ca instrucțiune) — corectată la „Tradu" (imperativ informal singular), consecvent cu tonul „tu" folosit peste tot în restul aplicației (texte de ajutor, mesaje). Etichetele proprii de la Antonime/Sinonime/Conjugare rămân neschimbate.

**v18** — completare la fix-ul de la v17 (separarea `localStorage`): restaurarea unui backup **vechi** (exportat înainte de prefixare) nu mai afișează fals „Backup restaurat" fără să restaureze de fapt nimic (fiindcă niciuna dintre cheile vechi nu se mai potrivea cu `BACKUP_KEYS`, actualizat la cele prefixate) — acum verifică explicit dacă există cel puțin o cheie compatibilă în fișier înainte de a cere confirmare; dacă nu găsește niciuna, oprește procesul cu un mesaj clar, fără să reîncarce aplicația.

**v17** — trei corecții găsite în timp ce lucram la aplicația soră de greacă (arhitectură identică):
1. **Amestec de date între aplicații** — toate cele 9 chei `localStorage` folosite (`wordStats`, `prefs`, `mistakeIds`, `myWords`, `voiceURI`, `installBannerDismissed`, `streak`, `fontZoom`, `claudeApiKey`) au fost prefixate cu `boitedefiches_`, inclusiv în `BACKUP_KEYS` — altfel, fiindcă toate aplicațiile-soră (germană, franceză, greacă) sunt găzduite pe același domeniu GitHub Pages, `localStorage` fiind izolat per domeniu (nu per aplicație), își suprascriau reciproc progresul. Notă: progresul salvat anterior rămâne sub cheile vechi, necitit după acest update — aplicația pornește curat.
2. **Zoom-ul de bază (A−/A+) rămâne mereu vizibil** pe ecrane înguste — doar procentul și butonul de resetare se ascund sub ~420px lățime.
3. **Layout topbar mobil** — numele aplicației se trunchiază cu „..." dacă nu încape, în loc să împingă butonul de Setări pe un rând nou; grupul din dreapta (căutare vocală/AI/setări) rămâne compact, pe același rând.

## Surse și atribuiri

- **Selecția și nivelizarea cuvintelor** sunt construite **integral și independent** din rangul de frecvență reală de utilizare a limbii franceze, pe baza listei [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (`content/2018/fr/fr_50k.txt`, derivată din corpus OpenSubtitles); conținutul listei e sub **CC BY-SA 4.0** (codul acelui proiect e MIT). Cuvintele sunt lematizate (formă de bază + tip gramatical) cu spaCy (`fr_core_news_sm`), verificate manual pentru a elimina nume proprii, forme flexionate duplicate și zgomot din subtitrări, apoi împărțite pe niveluri A1–C2 după poziția lor în clasamentul de frecvență. Nicio parte din selecție nu depinde de curriculumul vreunei instituții de examinare.
- Etichetele CEFR (A1, A2, B1, B2, C1, C2) sunt un standard public, deschis, al Consiliului Europei — nu proprietatea vreunei organizații.
- Toate cele 6 niveluri sunt complete: A1 (652), A2 (580), B1 (718), B2 (511), C1 (328), C2 (888) — **3.677 de intrări în total**, dintre care 27 de forme feminine nu intră în runde. La rang mare (C1/C2), frecvența e un indiciu mai slab pentru dificultate reală, iar corpusul conține un procent mult mai mare de nume proprii/personaje din subtitrări (sute excluse manual) și cuvinte vulgare. Ordinea din interiorul fiecărui nivel reflectă rangul real de frecvență (esențial pentru sistemul de benzi/priorități) — verificată și resortată integral.
- **Corecție manuală suplimentară de nivel**: cuvinte foarte banale (numerele de bază 1-90, culori de bază, animale/mâncare/corp comune) au fost mutate la nivelul CEFR corespunzător chiar și acolo unde frecvența lor brută în corpus le-ar fi plasat mai sus — subtitrările nu numără sau colorează la fel de des cum vorbesc despre alte teme. Exemplu concret: numerele de bază (`un`, `deux`, `trois`...) lipseau aproape complet din selecția inițială, pentru că extragerea automată exclude categoria gramaticală „numeral" alături de cifre/simboluri — corectat manual.
- Traducerile în limba română sunt muncă originală.
- Acest proiect e o resursă personală de studiu, nu revendică nicio afiliere cu hermitdave, Reverso, Anthropic sau alte instituții/persoane menționate.

## Confidențialitate

Aplicația nu are server, conturi sau statistici de utilizare. Progresul, setările și istoricul AI rămân în browserul dispozitivului. Site-ul e găzduit de GitHub Pages, care vede adresa IP a vizitatorilor. Fonturile sunt locale.

Datele ies de pe dispozitiv numai când folosești: funcțiile Claude (textul, imaginea sau conversația merg la Anthropic, cu cheia ta), dictarea și căutarea vocală (sunetul poate ajunge la furnizorul browserului), vocile marcate „rețea" (textul rostit), linkul Reverso. Pozele se micșorează și pierd metadatele (inclusiv locația) înainte de trimitere. Cheia API e salvată necriptat în browser, nu intră în backup și se poate șterge din Setări.

## Licență

Vezi [LICENSE](LICENSE): codul e MIT; vocabularul (`vocab-data.js`) e CC BY-SA 4.0, fiindcă pornește de la FrequencyWords; biblioteca Excel și fonturile au licențele lor.

## Disclaimer

Vocabularul și traducerile pot conține ocazional imprecizii; verifică independent (ex. Reverso, linkul din aplicație) orice cuvânt de care nu ești sigur. Aplicația nu oferă consultanță de niciun fel — e strict un instrument de exersare, oferit "ca atare", fără nicio garanție.

## Donații / susținere

Aplicația **nu are** (deocamdată) niciun buton de donații (Ko-fi, Buy Me a Coffee etc.) și nu e monetizată în niciun fel. E un proiect personal, făcut pentru uz propriu și distribuit liber.
