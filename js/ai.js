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

function startProgress(id, fallbackSec, steps) {
  const learned = JSON.parse(localStorage.getItem(DURATIONS_KEY) || '{}')[id];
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
    const durations = JSON.parse(localStorage.getItem(DURATIONS_KEY) || '{}');
    const actual = (Date.now() - p.start) / 1000;
    durations[id] = Math.round(durations[id] ? (durations[id] + actual) / 2 : actual);
    localStorage.setItem(DURATIONS_KEY, JSON.stringify(durations));
    p.done = true; updateProgress();
    await new Promise(r => setTimeout(r, 450)); // 100 % kurz zeigen
  }
  delete progress[id];
}

/* =========================================================
   5. KI-Anbindung
   ========================================================= */
// Reihenfolge = Priorität. Getestet 16.12.2026: 3.5-flash und 3-flash-preview antworten, 3.8-flash ist oft überlastet.
const AI_MODELS = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const AI_ENDPOINT_CACHE = 'klara_ai_endpoint';
const proxyUrl = () => (state.ai.proxy || '').trim().replace(/\/+$/, '');

function aiUrl(ep, key) {
  if (proxyUrl()) return `${proxyUrl()}/${ep.vertex ? 'vertex' : 'gemini'}/${ep.model}`; // Schlüssel liegt auf dem Server
  return (ep.vertex
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${ep.model}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${ep.model}:generateContent`) + `?key=${encodeURIComponent(key)}`;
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

async function tryEndpoint(ep, key, parts, temperature) {
  for (const json of [true, false]) {
    const res = await fetch(aiUrl(ep, key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature, ...(json && { responseMimeType: 'application/json' }) } })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 400 && json) continue; // ohne JSON-Modus erneut versuchen
      throw Object.assign(new Error(data?.error?.message || `HTTP ${res.status}`), { status: res.status });
    }
    const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!text) throw new Error('Leere Antwort der KI.');
    return parseJSON(text);
  }
}

async function discoverModels(key, tried) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    const data = await res.json();
    return (data.models || [])
      .filter(m => m.supportedGenerationMethods?.includes('generateContent') && /gemini/.test(m.name) && !/embedding|tts|image/.test(m.name))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(model => !tried.some(e => !e.vertex && e.model === model))
      .sort((a, b) => (b.includes('flash') - a.includes('flash')) || b.localeCompare(a))
      .slice(0, 4).map(model => ({ model }));
  } catch { return []; }
}

async function askAI(parts, temperature = 0.7) {
  const key = (state.ai.key || '').trim(), proxy = proxyUrl();
  if (!key && !proxy) throw new Error('Keine KI-Verbindung eingerichtet (Profil → KI-Verbindung).');
  let eps = AI_MODELS.map(model => ({ model }));
  if (proxy || key.startsWith('AQ.')) eps.push(...AI_MODELS.map(model => ({ model, vertex: true })));
  const cached = JSON.parse(localStorage.getItem(AI_ENDPOINT_CACHE) || 'null');
  if (cached) eps = [cached, ...eps.filter(e => e.model !== cached.model || !!e.vertex !== !!cached.vertex)];

  const errors = [];
  const attempt = async list => {
    for (const ep of list) {
      try {
        const out = await tryEndpoint(ep, key, parts, temperature);
        localStorage.setItem(AI_ENDPOINT_CACHE, JSON.stringify(ep));
        return { out };
      } catch (e) { errors.push(e); }
    }
  };
  const hit = await attempt(eps) || (!proxy && await attempt(await discoverModels(key, eps)));
  if (hit) return hit.out;
  const err = errors.find(e => e.status !== 404) || errors[0];
  throw new Error(err?.message || 'KI nicht erreichbar.');
}

const RECIPE_FORMAT = `{"title":"","desc":"","time":20,"mood":"leicht|herzhaft|suess","diet":"vegan|vegetarisch|pescetarisch|omnivor","servings":2,"calories":400,"price":"2,00 €","ingredients":[{"name":"","amount":""}],"steps":[""],"why":"","allergens":["laktose|gluten|nuesse|soja|fruktose|histamin"]}`;

function profileRules() {
  const p = state.profile;
  return `Ernährung (strikt): ${DIET_LABEL[p.diet]}
Unverträglichkeiten (strikt vermeiden): ${p.allergies.map(a => ALLERGIES[a].label).join(', ') || 'keine'}`;
}

// Macht aus einer KI-Antwort ein Rezept im App-Format
function toRecipe(x, i = 0) {
  const f = state.focus;
  return {
    id: `ai-${Date.now()}-${i}-${uid().slice(0, 3)}`, ai: true,
    title: String(x.title || 'Rezeptidee'), desc: String(x.desc || ''), why: String(x.why || ''),
    time: parseInt(x.time, 10) || f.time, mood: MOODS[x.mood] ? x.mood : f.mood,
    diet: DIETS.includes(x.diet) ? x.diet : 'omnivor', allergens: Array.isArray(x.allergens) ? x.allergens : [],
    servings: parseInt(x.servings, 10) || state.profile.servings,
    kcal: parseInt(x.calories, 10) || null, price: x.price ? String(x.price) : '',
    ing: (x.ingredients || []).map(g => typeof g === 'string' ? [g, ''] : [String(g.name || ''), String(g.amount || '')]).filter(g => g[0]),
    steps: (x.steps || []).map(String)
  };
}

async function generate(wish) {
  if (ui.loading) return;
  if (wish) state.ai.wish = wish;
  const f = state.focus, p = state.profile;
  const offers = OFFERS.filter(o => p.markets.includes(o.market)).map(o => `${o.name} (${o.discount} bei ${o.market})`).join(', ');
  const prompt = `Du bist Klara, eine Kochassistentin. Erstelle genau 3 unterschiedliche Rezepte auf Deutsch.
Wunsch: ${state.ai.wish || 'frisch und abwechslungsreich'}
Vorrat: ${state.fridge.map(i => `${i.amount ? i.amount + ' ' : ''}${i.name} (noch ${daysLeft(i)} Tage)`).join(', ') || 'leer'}
Grundvorrat (immer da): Salz, Pfeffer, Öl, Essig, Zucker, Gewürze, Brühe, Zwiebeln, Knoblauch, Nudeln
${f.shop === 'home' ? 'Nutze ausschließlich Vorrat und Grundvorrat – es wird nicht eingekauft.' : `Einkaufen ist möglich. Aktuelle Angebote: ${offers}`}
${profileRules()}
Portionen: Mengen für ${p.servings} ${p.servings === 1 ? 'Person' : 'Personen'} angeben (servings = ${p.servings}).
Maximale Zeit: ${f.time} Minuten. Geschmack: ${MOODS[f.mood]}. Verwende bevorzugt Zutaten, die bald ablaufen.
Diese Rezepte gibt es schon, erfinde andere: ${pool().map(r => r.title).join('; ')}
Antworte nur mit einem JSON-Array aus 3 Objekten in diesem Format (why = ein Satz, warum es heute passt):
[${RECIPE_FORMAT}]`;

  ui.loading = true;
  startProgress('gen', 25, ['Vorrat wird gelesen …', 'Passende Kombinationen werden gesucht …', 'Rezepte werden geschrieben …', 'Fast fertig …']);
  render();
  let ok = false;
  try {
    const out = await askAI([{ text: prompt }], 0.8);
    const list = Array.isArray(out) ? out : out?.recipes;
    if (!Array.isArray(list) || !list.length) throw new Error('Keine Rezepte erhalten.');
    const recipes = list.slice(0, 3).map(toRecipe);
    const fitting = recipes.filter(allowed);
    makeImages(fitting);
    state.ai.recipes = [...fitting, ...state.ai.recipes].slice(0, 6);
    const hidden = recipes.length - fitting.length;
    ok = true;
    await finishProgress('gen');
    toast(hidden ? `${fitting.length} Vorschläge · ${hidden} wegen deines Profils ausgeblendet` : `${recipes.length} neue Vorschläge`);
  } catch (e) {
    toast(`KI nicht erreichbar: ${e.message.slice(0, 80)}`);
  } finally {
    if (!ok) await finishProgress('gen', false);
    ui.loading = false; save(); render();
  }
}

async function adaptRecipe(id, request) {
  request = request.trim();
  const r = findRecipe(id);
  if (!request || !r || ui.adapting) return;
  const btn = $('adapt-btn');
  ui.adapting = true;
  if (btn) btn.disabled = true;
  startProgress('adapt', 15, ['Rezept wird gelesen …', 'Zutaten werden ausgetauscht …', 'Schritte werden angepasst …', 'Fast fertig …']);
  if ($('adapt-progress')) $('adapt-progress').innerHTML = progressBox('adapt', 'Rezept wird angepasst');
  const base = { title: r.title, desc: r.desc, time: r.time, mood: r.mood, servings: servingsOf(r), ingredients: r.ing.map(([name, amount]) => ({ name, amount })), steps: r.steps };
  const prompt = `Passe dieses Rezept an. Wunsch: "${request}"
${profileRules()}
Rezept: ${JSON.stringify(base)}
Antworte nur mit einem JSON-Objekt in diesem Format (why = ein Satz, was du geändert hast):
${RECIPE_FORMAT}`;
  try {
    const out = await askAI([{ text: prompt }], 0.4);
    const nr = toRecipe(Array.isArray(out) ? out[0] : out);
    nr.img = r.img;
    makeImages([nr]); // angepasstes Gericht bekommt ein eigenes Bild
    state.ai.recipes = [nr, ...state.ai.recipes].slice(0, 6);
    await finishProgress('adapt');
    save(); render(); openRecipe(nr.id);
    toast(allowed(nr) ? 'Rezept angepasst' : 'Angepasst – passt aber nicht zu deinem Profil');
  } catch (e) {
    await finishProgress('adapt', false);
    toast(`KI nicht erreichbar: ${e.message.slice(0, 80)}`);
    if (btn) btn.disabled = false;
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
  render();
}

// Passendes Foto aus den eigenen Rezepten: meiste gemeinsame Wörter in Titel und Zutaten.
// Schon gezeigte Fotos (taken) werden übersprungen, damit nicht alle Karten gleich aussehen.
function pickPhoto(r, taken = new Set()) {
  const words = t => new Set(lc(t).split(/[^a-zäöüß]+/).filter(w => w.length > 3));
  const mine = words([r.title, ...r.ing.map(i => i[0])].join(' '));
  let best = null, bestScore = 0;
  RECIPES.forEach(x => {
    const theirs = words([x.title, ...x.ing.map(i => i[0])].join(' '));
    let score = 0;
    mine.forEach(w => theirs.forEach(t => { if (t.includes(w) || w.includes(t)) score += x.title.toLowerCase().includes(t) ? 2 : 1; }));
    if (x.mood === r.mood) score += 0.5;
    if (taken.has(x.img)) score -= 100;
    if (score > bestScore) { best = x; bestScore = score; }
  });
  return best?.img || '';
}

const imagesBlocked = () => state.ai.imgBlocked === todayISO();

function imageStatus() {
  if (!state.ai.images) return 'Aus – KI-Rezepte zeigen ein passendes Foto.';
  if (imagesBlocked()) return 'Dein Schlüssel hat kein Bild-Kontingent (kostenlose Stufe). Klara zeigt solange passende Fotos und versucht es morgen wieder.';
  return 'Neue KI-Rezepte bekommen ein eigenes, von der KI gemaltes Bild. Bis es fertig ist, steht dort ein passendes Foto.';
}

function setImages(on) {
  state.ai.images = !!on;
  if (on) state.ai.imgBlocked = ''; // neuer Versuch
  save(); render();
  if (on) makeImages([...state.ai.recipes, ...state.saved.filter(r => r.ai)]);
}

async function requestImage(model, prompt) {
  const key = (state.ai.key || '').trim();
  const url = proxyUrl() ? `${proxyUrl()}/gemini/${model}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } } })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `HTTP ${res.status}`), { status: res.status });
  const part = (data?.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
  if (!part) throw new Error('Kein Bild erhalten.');
  return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
}

async function makeImage(r) {
  const prompt = `Appetizing, realistic food photography of the German dish "${r.title}" (${r.desc}).
Main ingredients: ${r.ing.map(i => i[0]).join(', ')}.
Served on a simple plate, 45 degree angle, soft natural daylight, shallow depth of field, clean light background. No text, no people, no hands.`;
  for (const model of IMAGE_MODELS) {
    try {
      const raw = await requestImage(model, prompt);
      return 'data:image/jpeg;base64,' + await compressImage(raw, 960, 0.8); // klein halten für den Speicher
    } catch (e) {
      if (e.status === 429 || e.status === 403) { state.ai.imgBlocked = todayISO(); save(); return null; } // kein Kontingent
    }
  }
  return null;
}

// Nacheinander, damit das Kontingent nicht auf einmal verbraucht wird
let imageQueue = Promise.resolve();
function makeImages(recipes) {
  const taken = new Set(state.ai.recipes.map(x => x.img));
  recipes.forEach(r => { if (!r.img) { r.img = pickPhoto(r, taken); taken.add(r.img); } });
  if (!state.ai.images || (!state.ai.key && !proxyUrl())) return;
  recipes.filter(r => !imgCache[r.id]).forEach(r => {
    imageQueue = imageQueue.then(async () => {
      if (imagesBlocked() || !state.ai.images) return;
      const url = await makeImage(r);
      if (!url) return;
      imgCache[r.id] = url;
      await imgStore('readwrite', store => store.put(url, r.id));
      // nur die Bilder austauschen – ein Neuaufbau würde Eingabefelder zurücksetzen
      document.querySelectorAll(`[data-thumb="${r.id}"]`).forEach(el => { el.innerHTML = thumbHTML(r); });
    });
  });
}

async function testAI(key, proxy) {
  state.ai.key = key.trim(); state.ai.proxy = proxy.trim(); save();
  localStorage.removeItem(AI_ENDPOINT_CACHE);
  ui.aiStatus = 'Verbindung wird geprüft …'; render();
  try { await askAI([{ text: 'Antworte nur mit {"ok":true}' }], 0); ui.aiStatus = 'Verbunden ✓'; }
  catch (e) { ui.aiStatus = `Fehler: ${e.message}`; }
  render();
}
