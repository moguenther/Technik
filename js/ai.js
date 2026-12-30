// Klara – Ladekreis und KI-Anbindung (Rezepte erfinden und anpassen)

/* =========================================================
   5a. Ladekreis
   KI-Antworten melden keinen echten Fortschritt. Der Kreis läuft deshalb
   nach der erwarteten Dauer und nähert sich langsam 95 % an. Er springt auf
   100 %, sobald die Antwort da ist. Die tatsächliche Dauer wird gespeichert,
   damit die nächste Schätzung genauer wird.
   ========================================================= */
const progress = {};  // id → { start, expected, steps, done }
const DURATIONS_KEY = 'klara_durations';
let progressTimer = null;

function readDurations() { try { return JSON.parse(localStorage.getItem(DURATIONS_KEY)) || {}; } catch { return {}; } }

function startProgress(id, fallbackSec, steps) {
  const learned = readDurations()[id];
  progress[id] = { start: Date.now(), expected: learned || fallbackSec, steps };
  if (!progressTimer) progressTimer = setInterval(updateProgress, 200);
}

function progressValue(p) {
  if (p.done) return 100;
  const t = (Date.now() - p.start) / 1000;
  return 95 * (1 - Math.exp(-2.2 * t / p.expected)); // nach der erwarteten Zeit ≈ 84 %
}

const stepText = (p, v) => p.steps[Math.min(p.steps.length - 1, Math.floor(v / 100 * p.steps.length))];

function progressBox(id, title) {
  const p = progress[id], v = p ? progressValue(p) : 0;
  return `
    <div class="progress-box" data-progress="${id}" role="progressbar" aria-label="${esc(title)}">
      <div class="ring">
        <svg viewBox="0 0 44 44"><circle class="track" cx="22" cy="22" r="19"/>
          <circle class="bar" cx="22" cy="22" r="19" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - v}"/></svg>
        <span class="pct">${Math.round(v)} %</span>
      </div>
      <div class="grow"><div class="t">${esc(title)}</div><div class="s step">${p ? stepText(p, v) : ''}</div></div>
    </div>`;
}

function updateProgress() {
  document.querySelectorAll('[data-progress]').forEach(el => {
    const p = progress[el.dataset.progress];
    if (!p) return;
    const v = progressValue(p);
    el.querySelector('.bar').setAttribute('stroke-dashoffset', 100 - v);
    el.querySelector('.pct').textContent = `${Math.round(v)} %`;
    el.querySelector('.step').textContent = stepText(p, v);
    el.setAttribute('aria-valuenow', Math.round(v));
  });
  if (!Object.keys(progress).length) { clearInterval(progressTimer); progressTimer = null; }
}

async function finishProgress(id, success = true) {
  const p = progress[id];
  if (!p) return;
  if (success) {
    const durations = readDurations();
    const actual = (Date.now() - p.start) / 1000;
    durations[id] = Math.round(durations[id] ? (durations[id] + actual) / 2 : actual);
    try { localStorage.setItem(DURATIONS_KEY, JSON.stringify(durations)); } catch {}
    p.done = true; updateProgress();
    await new Promise(r => setTimeout(r, 450)); // 100 % kurz zeigen
  }
  delete progress[id];
}

/* =========================================================
   5. KI-Anbindung
   ========================================================= */
// Reihenfolge = Priorität. Gemessen 29.12.2026: 3.5-flash ca. 5 s, 3-flash-preview ca. 10 s, 3.5-flash-lite ca. 3 s (etwas schwächer),
// 3.8-flash ist oft überlastet und lässt lange warten – deshalb nur als letzte Reserve.
const AI_MODELS = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const AI_ENDPOINT_CACHE = 'klara_ai_endpoint';
const AI_TIMEOUT = 60, AI_DEADLINE = 180;          // Sekunden: pro Versuch bzw. insgesamt
const AI_PATIENCE = 15;                            // Sekunden, bis zusätzlich das nächste Modell gefragt wird
const proxyUrl = () => (state.ai.proxy || '').trim().replace(/\/+$/, '');
const ownKey = () => (state.ai.key || '').trim();

// Zwei Wege zu Google: mit eigenem Schlüssel direkt (via 'key') oder über den Klara-Server (via 'proxy').
// Der eigene Schlüssel geht vor: Er funktioniert auch auf localhost und als Datei, wo der Server Anfragen ablehnt.
function aiUrl(ep) {
  if (ep.via === 'proxy') return `${proxyUrl()}/gemini/${ep.model}`; // Schlüssel liegt auf dem Server
  return (ep.vertex
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${ep.model}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${ep.model}:generateContent`) + `?key=${encodeURIComponent(ownKey())}`;
}

// Fehler in verständliches Deutsch übersetzen. kind steuert, wie es weitergeht:
// auth/network → dieser Weg ist zu, busy/timeout → später nochmal, quota/other → nächstes Modell
const AI_ERRORS = {
  setup: 'Es ist keine KI-Verbindung eingerichtet (Profil → KI-Verbindung).',
  offline: 'Es besteht keine Internetverbindung.',
  auth: 'Der API-Schlüssel wurde nicht akzeptiert (Profil → KI-Verbindung).',
  network: 'Der KI-Dienst ist nicht erreichbar.',
  busy: 'Der KI-Dienst ist derzeit überlastet. Bitte versuche es in einigen Minuten erneut.',
  timeout: 'Die Anfrage an die KI hat zu lange gedauert. Bitte versuche es erneut.',
  quota: 'Das kostenlose KI-Kontingent ist derzeit ausgeschöpft. Bitte versuche es später erneut.',
  answer: 'Die KI hat keine verwertbare Antwort geliefert. Bitte versuche es erneut.',
  other: 'Die KI ist derzeit nicht erreichbar.'
};
const aiError = (kind, detail = '') => Object.assign(new Error(AI_ERRORS[kind]), { kind, detail });
function httpError(status, message = '') {
  const kind = status === 401 || status === 403 || (status === 400 && /api.?key/i.test(message)) ? 'auth'
    : status === 429 ? 'quota' : status >= 500 ? 'busy' : 'other';
  return Object.assign(aiError(kind, message || `HTTP ${status}`), { status });
}

// Eine Anfrage an ein Modell, mit Zeitlimit – sonst würde der Ladekreis bei einem hängenden Server ewig laufen
async function callModel(ep, body, seconds = AI_TIMEOUT, cancel = null) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), seconds * 1000);
  cancel?.addEventListener('abort', () => ctrl.abort());
  try {
    const res = await fetch(aiUrl(ep), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    const data = await res.json().catch(e => { if (ctrl.signal.aborted) throw e; return {}; });
    if (!res.ok) throw httpError(res.status, data?.error?.message);
    return data;
  } catch (e) {
    if (e.kind) throw e;
    throw aiError(ctrl.signal.aborted ? 'timeout' : navigator.onLine === false ? 'offline' : 'network', e.message);
  } finally { clearTimeout(timer); }
}

function parseJSON(text) {
  const t = text.replace(/```json|```/gi, '').trim();
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('['), o = t.indexOf('{');
  const start = a !== -1 && (o === -1 || a < o) ? a : o;
  const end = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
  if (start === -1 || end <= start) throw new Error('Antwort der KI war kein gültiges JSON.');
  return JSON.parse(t.slice(start, end + 1));
}

async function tryEndpoint(ep, parts, temperature, cancel) {
  // Erst mit JSON-Modus und wenig "Nachdenken" (halbiert die Wartezeit); ältere Modelle kennen das nicht → dann ohne
  for (const extra of [{ responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } }, {}]) {
    let data;
    try { data = await callModel(ep, { contents: [{ role: 'user', parts }], generationConfig: { temperature, ...extra } }, AI_TIMEOUT, cancel); }
    catch (e) { if (e.status === 400 && e.kind !== 'auth' && extra.thinkingConfig) continue; throw e; }
    const text = (data?.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    try { return parseJSON(text); } catch { throw aiError('answer', text.slice(0, 200) || 'leer'); }
  }
}

// Kennt Google unsere Modelle nicht mehr, fragt Klara mit dem eigenen Schlüssel nach, welche es gibt
async function discoverModels(tried) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(ownKey())}`);
    const data = await res.json();
    return (data.models || [])
      .filter(m => m.supportedGenerationMethods?.includes('generateContent') && /gemini/.test(m.name) && !/embedding|tts|image|audio|live/.test(m.name))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(model => !tried.some(e => e.via === 'key' && !e.vertex && e.model === model))
      .sort((a, b) => (b.includes('flash') - a.includes('flash')) || b.localeCompare(a))
      .slice(0, 4).map(model => ({ model, via: 'key' }));
  } catch { return []; }
}

const sameEndpoint = (a, b) => a.model === b.model && a.via === b.via && !!a.vertex === !!b.vertex;

// check = wirft einen Fehler, wenn die Antwort inhaltlich nicht passt → dann versucht es das nächste Modell
async function askAI(parts, temperature = 0.7, check = x => x) {
  if (isEn) parts = parts.map(p => p.text ? { ...p, text: aiLang(p.text) } : p);
  if (!ownKey() && !proxyUrl()) throw aiError('setup');
  if (navigator.onLine === false) throw aiError('offline');
  let eps = [];
  if (ownKey()) eps.push(...AI_MODELS.map(model => ({ model, via: 'key' })));
  if (proxyUrl()) eps.push(...AI_MODELS.map(model => ({ model, via: 'proxy' })));
  if (ownKey().startsWith('AQ.')) eps.push(...AI_MODELS.slice(0, 2).map(model => ({ model, via: 'key', vertex: true })));
  // Was zuletzt geklappt hat, zuerst – aber nur 15 Minuten, danach wieder das beste Modell
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(AI_ENDPOINT_CACHE)); } catch {}
  const hit = cached && Date.now() - cached.time < 9e5 && eps.find(e => sameEndpoint(e, cached));
  if (hit) eps = [hit, ...eps.filter(e => e !== hit)];

  const start = Date.now(), errors = [], closed = new Set();
  const route = ep => ep.via + (ep.vertex ? '-vertex' : '');
  // Ein Modell nach dem anderen. Antwortet eins nach AI_PATIENCE Sekunden nicht, startet das nächste parallel dazu –
  // die erste brauchbare Antwort gewinnt, der Rest wird abgebrochen.
  const attempt = list => new Promise(resolve => {
    const queue = [...list], cancel = new AbortController();
    let running = 0, finished = false;
    const finish = result => { finished = true; cancel.abort(); resolve(result); };
    const next = async () => {
      if (finished) return;
      let ep = queue.shift();
      while (ep && (closed.has(route(ep)) || Date.now() - start > AI_DEADLINE * 1000)) ep = queue.shift();
      if (!ep) { if (!running) finish(null); return; }
      running++;
      let advanced = false;
      const advance = () => { if (!advanced) { advanced = true; next(); } };
      const timer = setTimeout(advance, AI_PATIENCE * 1000);
      try {
        const out = check(await tryEndpoint(ep, parts, temperature, cancel.signal));
        running--;
        if (finished) return;
        try { localStorage.setItem(AI_ENDPOINT_CACHE, JSON.stringify({ ...ep, time: Date.now() })); } catch {}
        finish({ out });
      } catch (e) {
        running--;
        if (finished) return;
        if (!e.kind) e = aiError('answer', e.message);
        console.warn(`KI-Versuch ${route(ep)}/${ep.model}: ${e.detail || e.message}`);
        errors.push({ kind: e.kind, status: e.status, detail: e.detail, ep });
        if (e.kind === 'auth' || e.kind === 'network' || e.kind === 'offline') closed.add(route(ep));
        if (advanced && !running) next(); else advance();
      } finally { clearTimeout(timer); }
    };
    next();
  });
  let done = await attempt(eps);
  if (!done && ownKey() && errors.some(e => e.status === 404)) done = await attempt(await discoverModels(eps));
  // Überlastung ist meist nach Sekunden vorbei: kurz warten und noch einmal versuchen
  if (!done && errors.some(e => ['busy', 'timeout', 'answer'].includes(e.kind))) {
    await new Promise(r => setTimeout(r, 6000));
    done = await attempt(eps.filter(ep => errors.some(e => sameEndpoint(e.ep, ep) && ['busy', 'timeout', 'answer'].includes(e.kind))));
  }
  if (done) return done.out;
  // Den aussagekräftigsten Grund melden (Vertex ist nur ein Zusatzversuch und zählt nicht)
  const main = errors.filter(e => !e.ep.vertex);
  const kind = ['quota', 'busy', 'timeout', 'answer', 'auth', 'offline', 'network', 'other'].find(k => main.some(e => e.kind === k)) || 'other';
  throw aiError(kind, main.map(e => e.detail).join(' | '));
}

const RECIPE_FORMAT = `{"title":"","desc":"","time":20,"mood":"leicht|herzhaft|suess","diet":"vegan|vegetarisch|pescetarisch|omnivor","servings":2,"calories":400,"price":"2,00 €","ingredients":[{"name":"","amount":""}],"steps":[""],"why":"","allergens":[],"photo":""}`;
const FORMAT_RULES = `mood, diet: genau einer der Werte. allergens: nur was das Rezept wirklich enthält, Werte: ${Object.keys(ALLERGIES).join(', ')}.
amount: Zahl und Einheit, z. B. "200 g", "2 Stück", "1 EL" (keine Bereiche). Pflanzlichen Ersatz eindeutig benennen, z. B. "vegane Butter".
Jede Zutat ist ein eigener Eintrag. time = Minuten als Zahl. calories = pro Person. price = geschätzt pro Person. Schritte ohne Nummern, im Infinitiv (z. B. "Zwiebeln würfeln.").
Stil von title, desc, why und steps: sachlich, klar und einheitlich, Anrede du, keine Umgangssprache, keine Ausrufezeichen, keine Emojis, korrekte deutsche Rechtschreibung mit ß und Umlauten (anschwitzen, angießen). desc = ein kurzer Satz ohne Werbesprache.
photo: das Bild, das dem fertigen Gericht am ähnlichsten sieht, genau ein Wert aus: ${Object.keys(PHOTOS).join(', ')}.`;
const fridgeText = () => [...state.fridge].sort(byDays).map(i => { const d = daysLeft(i); return `${i.amount ? i.amount + ' ' : ''}${i.name} (${d < 0 ? 'abgelaufen' : `noch ${d} Tage`})`; }).join(', ') || 'leer';

const PANTRY_TEXT = 'Salz, Pfeffer, Öl, Essig, Zucker, Gewürze, Brühe, Zwiebeln, Knoblauch, Nudeln';

function profileRules() {
  const p = state.profile;
  return `Ernährung (strikt): ${DIET_LABEL[p.diet]}
Allergien und Unverträglichkeiten (strikt vermeiden, auch versteckt in Fertigprodukten): ${p.allergies.map(a => ALLERGIES[a].label).join(', ') || 'keine'}${p.allergies.length ? `
Enthält eine Zutat das normalerweise, ersetze sie oder nimm ein freies Produkt und schreib das wörtlich in den Zutatennamen, z. B. „glutenfreie Nudeln“, „Gemüsebrühe (selleriefrei)“, „Currypulver (senffrei)“, „vegane Butter“.` : ''}${p.allergies.includes('gluten') ? '\nAuch Hafer, Nudeln, Mehl, Brot und Sojasauce nur glutenfrei.' : ''}${p.allergies.includes('milch') ? '\nLaktosefreie Milchprodukte enthalten Milcheiweiß und sind nicht erlaubt – nur pflanzlicher Ersatz.' : ''}`;
}

// Macht aus einer KI-Antwort ein Rezept im App-Format – tolerant, weil die KI das Format nicht immer genau trifft
function toRecipe(x, i = 0) {
  const f = state.focus, arr = v => Array.isArray(v) ? v : [];
  const number = v => { const m = String(v ?? '').match(/\d+/); return m ? +m[0] : 0; };
  const pick = v => lc(v).replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const r = {
    id: `ai-${Date.now()}-${i}-${uid().slice(0, 3)}`, ai: true,
    title: String(x?.title || '').trim(), desc: String(x?.desc || ''), why: String(x?.why || ''),
    time: number(x?.time) || f.time, mood: MOODS[pick(x?.mood)] ? pick(x.mood) : f.mood,
    diet: DIETS.includes(lc(x?.diet)) ? lc(x.diet) : '',   // leer = wird aus den Zutaten abgeleitet
    photo: lc(x?.photo),
    allergens: arr(x?.allergens).map(pick).filter(a => ALLERGIES[a]),
    servings: Math.min(12, number(x?.servings)) || state.profile.servings,
    kcal: number(x?.calories) || null, price: x?.price ? String(x.price).slice(0, 20) : '',
    ing: arr(x?.ingredients).map(g => {
      if (typeof g !== 'string') return [String(g?.name || '').trim(), [g?.amount, g?.unit].filter(Boolean).join(' ')];
      const p = parseAmount(g); return [p.name, p.amount];
    }).filter(g => g[0]),
    steps: arr(x?.steps).map(s => (typeof s === 'object' ? String(s?.text || s?.step || s?.description || '') : String(s)).replace(/^\s*(?:schritt\s*)?\d+[.):]\s*/i, '')).filter(Boolean)
  };
  if (!r.title || !r.ing.length || !r.steps.length) throw aiError('answer', 'Rezept unvollständig');
  return r;
}
// Liste von Rezepten; einzelne unvollständige werden übersprungen
function toRecipes(out) {
  const list = Array.isArray(out) ? out : out?.recipes || out?.rezepte || [out];
  const recipes = list.slice(0, 3).map((x, i) => { try { return toRecipe(x, i); } catch { return null; } }).filter(Boolean);
  if (!recipes.length) throw aiError('answer', 'Keine Rezepte erhalten');
  return recipes;
}

// Was die Auswahl aus „Was kochst du heute?“ für die KI bedeutet
const MOOD_RULES = {
  suess: 'süß – nur Süßspeisen, Desserts, Gebäck oder süßes Frühstück, nichts Herzhaftes (mood = suess)',
  leicht: 'leicht – frisch, viel Gemüse, wenig Fett, höchstens etwa 500 kcal pro Person, nicht süß (mood = leicht)',
  herzhaft: 'herzhaft – kräftig gewürzt und sättigend, nichts Süßes (mood = herzhaft)'
};
const effortRule = t => t >= 45 ? 'ab 45 Minuten, das Gericht darf aufwendiger sein (z. B. Ofen, Schmoren, mehrere Schritte)'
  : t >= 30 ? 'höchstens 30 Minuten insgesamt, mittlerer Aufwand'
  : 'höchstens 15 Minuten insgesamt, sehr wenig Aufwand: höchstens 8 Zutaten und 5 kurze Schritte, keine langen Garzeiten';

// Vorschläge nur nach der Auswahl, ohne Wunsch
function generateForFocus() {
  state.ai.wish = '';
  generate();
  $('wish-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function generate(wish) {
  if (ui.loading) return;
  if (wish) state.ai.wish = wish;
  const f = { ...state.focus }, p = state.profile, wished = state.ai.wish.trim(); // Kopie: die Auswahl kann sich während des Wartens ändern
  const prompt = `Du bist Klara, eine Kochassistentin. Erstelle genau 3 unterschiedliche Rezepte auf Deutsch.
Wunsch: ${wished || 'kein bestimmter, abwechslungsreich'}
Vorrat: ${fridgeText()}
Grundvorrat (immer da): ${PANTRY_TEXT}
${f.shop === 'home' ? 'Nutze ausschließlich Vorrat und Grundvorrat – es wird nicht eingekauft.' : 'Einkaufen ist möglich: Nimm ruhig frische Zutaten dazu, die nicht im Vorrat stehen, wenn das Gericht dadurch besser wird.'}
Nur Gerichte, die es so oder ähnlich wirklich gibt und die gut schmecken. Vorrat und Grundvorrat sind ein Angebot, keine Pflicht: Nimm nur, was geschmacklich passt (z. B. nie Zwiebeln oder Knoblauch in Süßem).
${profileRules()}
Portionen: Mengen für ${p.servings} ${p.servings === 1 ? 'Person' : 'Personen'} angeben (servings = ${p.servings}).
Zeit und Aufwand (Pflicht): ${effortRule(f.time)}.
Geschmack (Pflicht): ${MOOD_RULES[f.mood]}.${wished ? ' Der Wunsch geht aber vor: Ist das gewünschte Gericht normalerweise anders (z. B. Curry bei süß), koche es klassisch und setze mood passend zum Gericht – keine erzwungenen Mischungen.' : ''}
Verwende bevorzugt Zutaten, die bald ablaufen, aber nichts Abgelaufenes.
Diese Rezepte gibt es schon, erfinde andere: ${[...state.ai.recipes, ...pool()].map(r => r.title).join('; ')}
Antworte nur mit einem JSON-Array aus 3 Objekten in diesem Format (why = ein Satz, warum es heute passt):
[${RECIPE_FORMAT}]
${FORMAT_RULES}`;

  ui.loading = true;
  startProgress('gen', 25, ['Vorrat wird gelesen …', 'Passende Kombinationen werden gesucht …', 'Rezepte werden geschrieben …', 'Fast fertig …']);
  render();
  let ok = false;
  try {
    const recipes = await askAI([{ text: prompt }], 0.8, toRecipes);
    const safe = recipes.filter(allowed);
    // Hält sich die KI bei einzelnen Rezepten nicht an die Auswahl, fallen sie weg – außer es bliebe keins übrig
    const chosen = safe.filter(r => (f.time >= 45 || r.time <= f.time + 5) && (wished || r.mood === f.mood));
    const fitting = chosen.length ? chosen : safe;
    fitting.forEach(r => { r.focus = focusKey(f); });
    makeImages(fitting);
    state.ai.recipes = [...fitting, ...state.ai.recipes].slice(0, 12);
    const hidden = recipes.length - safe.length;
    ok = true;
    await finishProgress('gen');
    toast(!fitting.length ? 'Die Vorschläge passten nicht zu deinem Profil. Bitte versuche es erneut.' :
      `${fitting.length} ${fitting.length === 1 ? 'neuer Vorschlag' : 'neue Vorschläge'}${hidden ? ` · ${hidden} wegen deines Profils ausgeblendet` : ''}`, hidden ? 5000 : undefined);
  } catch (e) {
    toast(e.message, 6000);
  } finally {
    if (!ok) await finishProgress('gen', false);
    ui.loading = false; save(); render();
  }
}

async function adaptRecipe(id, request) {
  request = request.trim();
  const r = findRecipe(id);
  if (!request || !r || ui.adapting) return;
  ui.adapting = id;
  if ($('adapt-btn')) $('adapt-btn').disabled = true;
  startProgress('adapt', 15, ['Rezept wird gelesen …', 'Zutaten werden ausgetauscht …', 'Schritte werden angepasst …', 'Fast fertig …']);
  if ($('adapt-progress')) $('adapt-progress').innerHTML = progressBox('adapt', 'Rezept wird angepasst');
  const base = { title: r.title, desc: r.desc, time: r.time, mood: r.mood, servings: servingsOf(r), ingredients: r.ing.map(([name, amount]) => ({ name, amount })), steps: r.steps };
  const prompt = `Passe dieses Rezept an. Wunsch: "${request}"
${profileRules()}
Vorrat zu Hause: ${fridgeText()}
Grundvorrat (immer da): ${PANTRY_TEXT}
${conflictsOf(r).length ? `WICHTIG – Allergie: Das Rezept enthält ${conflictsOf(r).join(', ')}. Ersetze jede Zutat davon, auch Hauptzutaten, auch wenn der Wunsch das nicht erwähnt (z. B. Eier → Tofu oder Kichererbsen).\n` : ''}Ändere sonst nur, was für den Wunsch nötig ist. Behalte die Portionen (servings = ${base.servings}), außer der Wunsch nennt eine andere Personenzahl.
Passe Titel, Mengen, Zeit, Kalorien und Schritte passend zur Änderung an.
Rezept: ${JSON.stringify(base)}
Antworte nur mit einem JSON-Objekt in diesem Format (why = ein Satz, was du geändert hast):
${RECIPE_FORMAT}
${FORMAT_RULES}`;
  try {
    let nr = await askAI([{ text: prompt }], 0.4, out => toRecipes(out)[0]);
    if (!allowed(nr)) { // Allergie oder Ernährung übersehen: genau benennen und einmal nachbessern lassen
      const why = conflictsOf(nr).length ? `enthält noch ${conflictsOf(nr).join(', ')}` : `ist nicht ${DIET_LABEL[state.profile.diet].toLowerCase()}`;
      const fix = `${prompt}\n\nDein letzter Vorschlag ${why} und ist deshalb nicht erlaubt: ${JSON.stringify(nr.ing.map(i => i.join(' ')))}\nErsetze diese Zutaten vollständig, auch im Titel und in den Schritten.`;
      nr = await askAI([{ text: fix }], 0.4, out => toRecipes(out)[0]).catch(() => nr);
    }
    if (photoKey(nr) === photoKey(r)) nr.img = r.img; // gleiche Art Gericht: Foto bleibt, sonst sucht makeImages ein neues
    makeImages([nr]);
    nr.focus = focusKey(); // selbst angepasst: gleich bei den Vorschlägen zeigen
    state.ai.recipes = [nr, ...state.ai.recipes].slice(0, 12);
    await finishProgress('adapt');
    ui.adapting = false;
    save(); render();
    // Neues Rezept nur zeigen, wenn das alte noch offen ist – sonst nicht dazwischenfunken
    const showing = sheet.open && ui.recipe?.id === id && $('adapt-progress');
    if (showing) openRecipe(nr.id, nr.servings !== base.servings ? nr.servings : ui.servings);
    toast(!allowed(nr) ? 'Rezept angepasst, passt jedoch nicht zu deinem Profil' : showing ? 'Rezept angepasst' : 'Rezept angepasst und unter „Heute“ gespeichert', 4000);
  } catch (e) {
    await finishProgress('adapt', false);
    toast(e.message, 6000);
    if ($('adapt-btn')) $('adapt-btn').disabled = false;
    if ($('adapt-progress')) $('adapt-progress').innerHTML = '';
  } finally {
    ui.adapting = false;
  }
}

/* ---------- KI-Bilder ----------
   Jedes KI-Rezept bekommt sofort ein passendes Foto aus der eigenen Sammlung.
   Danach versucht Klara, ein eigenes Bild zu erzeugen. Das braucht einen Schlüssel
   mit Bild-Kontingent – in der kostenlosen Stufe ist es gesperrt, dann bleibt das Foto. */
const IMAGE_MODELS = ['gemini-3.1-flash-image', 'gemini-3-pro-image'];
const imgCache = {}; // Rezept-ID → Bild (data-URL), dauerhaft in IndexedDB

const imgDB = new Promise(resolve => {
  try {
    const req = indexedDB.open('klara', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('images');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  } catch { resolve(null); }
});

async function imgStore(mode, fn) {
  const db = await imgDB;
  if (!db) return;
  return new Promise(resolve => {
    const tx = db.transaction('images', mode);
    fn(tx.objectStore('images'));
    tx.oncomplete = () => resolve(); tx.onerror = () => resolve();
  });
}

// Beim Start: gespeicherte Bilder laden, Bilder nicht mehr genutzter Rezepte löschen
async function loadImages() {
  const keep = new Set([...state.ai.recipes, ...state.saved].map(r => r.id));
  await imgStore('readwrite', store => {
    store.openCursor().onsuccess = e => {
      const cur = e.target.result;
      if (!cur) return;
      if (keep.has(cur.key)) imgCache[cur.key] = cur.value; else cur.delete();
      cur.continue();
    };
  });
  softRender();
}

// Foto-Kategorie eines Rezepts: die von der KI gewählte bzw. die des Fotos, sonst das wichtigste passende Wort im Titel, sonst eine Oberkategorie
function photoKey(r) {
  const diet = DIETS.indexOf(recipeDiet(r));
  const fits = k => Object.prototype.hasOwnProperty.call(PHOTOS, k) && DIETS.indexOf(PHOTOS[k][1]) <= diet;
  const given = [r.photo, (r.img || '').replace(/-\d+$/, '')].find(fits);
  if (given) return given;
  const title = lc(r.title);
  let best = '', top = 0;
  for (const k in PHOTOS) for (const entry of PHOTOS[k][2].split(' ')) {
    const w = entry.replace(/^[+~]/, ''), score = w.length + ({ '+': 50, '~': 0 }[entry[0]] ?? 100);
    if (score > top && title.includes(w) && fits(k)) { best = k; top = score; }
  }
  return best || { suess: 'dessert', leicht: 'salat' }[r.mood] || 'gemuesepfanne';
}
// Ein Foto der Kategorie, möglichst eines, das gerade nicht schon zu sehen ist (taken)
function pickPhoto(r, taken = new Set()) {
  const key = photoKey(r);
  const all = Array.from({ length: PHOTOS[key][0] }, (_, i) => `${key}-${i + 1}`);
  const free = all.filter(p => !taken.has(p)), from = free.length ? free : all;
  return from[Math.floor(Math.random() * from.length)];
}

const imagesBlocked = () => state.ai.imgBlocked === todayISO();

function imageStatus() {
  if (!state.ai.images) return 'Ausgeschaltet. KI-Rezepte zeigen ein passendes Beispielfoto.';
  if (imagesBlocked()) return 'Der kostenlose KI-Zugang enthält kein Kontingent für KI-Bilder. Klara zeigt stattdessen passende Beispielfotos und versucht es morgen erneut.';
  return 'Neue KI-Rezepte erhalten ein eigenes, von der KI erstelltes Bild. Bis dahin wird ein passendes Beispielfoto angezeigt.';
}

function setImages(on) {
  state.ai.images = !!on;
  if (on) state.ai.imgBlocked = ''; // neuer Versuch
  save(); render();
  if (on) makeImages([...new Map([...state.ai.recipes, ...state.saved.filter(r => r.ai)].map(r => [r.id, r])).values()]);
}

async function requestImage(ep, prompt) {
  const data = await callModel(ep, { contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } } }, 90);
  const part = (data?.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
  if (!part) throw aiError('answer', 'Kein Bild erhalten');
  return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
}

async function makeImage(r) {
  const prompt = `Appetizing, realistic food photography of the ${isEn ? '' : 'German '}dish "${r.title}" (${r.desc}).
Main ingredients: ${r.ing.map(i => i[0]).join(', ')}.
Served on a simple plate, 45 degree angle, soft natural daylight, shallow depth of field, clean light background. No text, no people, no hands.`;
  for (const model of IMAGE_MODELS) {
    try {
      const raw = await requestImage({ model, via: ownKey() ? 'key' : 'proxy' }, prompt);
      return 'data:image/jpeg;base64,' + (await compressImage(raw, 960, 0.8)).data; // klein halten für den Speicher
    } catch (e) {
      if (e.kind === 'network' || e.kind === 'offline') return null; // nur ein Verbindungsproblem: beim nächsten Rezept neu versuchen
      if (e.kind === 'quota' || e.kind === 'auth') { state.ai.imgBlocked = todayISO(); save(); return null; } // kein Kontingent bzw. kein Zugang
    }
  }
  return null;
}

// Nacheinander, damit das Kontingent nicht auf einmal verbraucht wird
let imageQueue = Promise.resolve();
function makeImages(recipes) {
  const taken = new Set(state.ai.recipes.map(x => x.img));
  recipes.forEach(r => { if (!r.img) { r.img = pickPhoto(r, taken); taken.add(r.img); } });
  if (!state.ai.images || (!ownKey() && !proxyUrl())) return;
  recipes.filter(r => !imgCache[r.id]).forEach(r => {
    imageQueue = imageQueue.then(async () => {
      if (imagesBlocked() || !state.ai.images || !findRecipe(r.id)) return;
      const url = await makeImage(r);
      if (!url) return;
      imgCache[r.id] = url;
      await imgStore('readwrite', store => store.put(url, r.id));
      // nur die Bilder austauschen – ein Neuaufbau würde Eingabefelder zurücksetzen
      document.querySelectorAll(`[data-thumb="${r.id}"]`).forEach(el => { el.innerHTML = thumbHTML(r); });
    }).catch(() => {}); // ein Fehler darf die Warteschlange nicht stoppen
  });
}

async function testAI(key, proxy) {
  state.ai.key = key.trim(); state.ai.proxy = proxy.trim(); save();
  localStorage.removeItem(AI_ENDPOINT_CACHE);
  ui.aiStatus = 'Verbindung wird geprüft …'; render();
  try {
    await askAI([{ text: 'Antworte nur mit {"ok":true}' }], 0);
    let via = ''; try { via = JSON.parse(localStorage.getItem(AI_ENDPOINT_CACHE)).via; } catch {}
    ui.aiStatus = via === 'proxy' ? (ownKey() ? 'Verbunden über den Klara-Server. Dein API-Schlüssel wurde nicht akzeptiert.' : 'Verbunden über den Klara-Server.') : 'Verbunden mit deinem API-Schlüssel.';
  } catch (e) { ui.aiStatus = `Fehler: ${e.message}`; }
  render();
}
