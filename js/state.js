// Klara – Hilfsfunktionen, Zustand und Speicherung

/* =========================================================
   2. Hilfsfunktionen
   ========================================================= */
const $ = id => document.getElementById(id);
const lc = s => String(s ?? '').toLowerCase().trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Datum: Ablaufdatum wird gespeichert, Resttage werden täglich neu berechnet
const midnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const isoIn = days => { const d = midnight(); d.setDate(d.getDate() + days); return toISO(d); };
const todayISO = () => toISO(midnight());
const daysLeft = item => Math.round((fromISO(item.expires) - midnight()) / 864e5);
const byDays = (a, b) => daysLeft(a) - daysLeft(b);
const dotColor = d => d <= 1 ? 'var(--red)' : d <= 3 ? 'var(--orange)' : 'var(--green)';
// est = Datum ist nur geschätzt → "ca."
const dayText = (d, est = false) => d < 0 ? 'Abgelaufen' : d === 0 ? 'Läuft heute ab' : d === 1 ? 'Läuft morgen ab' : `Noch ${est ? 'ca. ' : ''}${d} Tage`;

/* ---------- Lebensmittel vergleichen ----------
   "Hähnchenbrust" ist Hähnchen, "Cherrytomaten" sind Tomaten – aber Kokosmilch ist keine Milch,
   Tomatenmark keine Tomate, und "Ei" steckt nicht in "Reis". Deshalb wird wortweise verglichen. */
const SAME_WORD = { ei: 'eier', eiern: 'eier', eigelb: 'eier', eiweiß: 'eier', apfel: 'äpfel', möhre: 'karotten', möhren: 'karotten', karotte: 'karotten', mohrrüben: 'karotten',
  hühnchen: 'hähnchen', huhn: 'hähnchen', champignon: 'champignons', jogurt: 'joghurt', nuss: 'nüsse', frischmilch: 'milch', salzbutter: 'butter' };
const PLANT = 'kokos|hafer|soja|mandel|reis|cashew|erdnuss|haselnuss|erbsen|dinkel|lupinen|hanf|quinoa';
const PLANT_DAIRY = new RegExp(`(${PLANT})(?:nuss)?[- ]?(milch|drink|sahne|cuisine|joghurt|jogurt|yogh?urt|butter|käse|quark|creme|cream|feta|schmand)`, 'g');
const FILLER = /^(mit|und|oder|in|aus|der|die|das|vom|von|zum|bio|dosen?|gläser|glas|packung|stück|große?|große[rsn]|kleine?|kleine[rsn]|frische?|frische[rsn]|reife?|reife[rsn]|nach|geschmack|etwas)$/;
const SPECIAL = /^(vegan|pflanzlich|passiert|getrocknet|laktosefrei|glutenfrei|kondensiert)/;  // muss auf beiden Seiten stehen
// Zusammengesetzte Wörter, bei denen etwas anderes herauskommt
const OTHER_START = new RegExp(`^(${PLANT}|kondens|butter|kicher|süß|frühlings|kaffee|gewürz|essig|salz|frisch|glas|granat)`);
const OTHER_END = /^(e|n|en|s)?(pulver|mark|sau[cß]|soß|brüh|essig|öl|past|chip|mehl|milch|nudel|kuch|brot|salat|supp|saft|senf|reis|kern|keks|waffel|schokolad|kraut|schot|melon|gurk|stang|erbs|mais|bohn|creme|butter)/;
const wordCache = new Map();
function foodWords(text) {
  const t = lc(text);
  if (!wordCache.has(t)) {
    const raw = t.replace(PLANT_DAIRY, '$1$2').split(/[^a-zà-öø-ÿß]+/).filter(w => w.length > 1);
    const words = raw.filter(w => !FILLER.test(w)).map(w => SAME_WORD[w] || w);
    wordCache.set(t, { words: words.filter(w => !SPECIAL.test(w)).map(w => w.length > 4 ? w.replace(/(en|n|e|s)$/, '') : w), special: words.filter(w => SPECIAL.test(w)).map(w => w.slice(0, 5)).sort().join() });
  }
  return wordCache.get(t);
}
function sameFood(a, b) {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (long.endsWith(short) && (short.length > 3 || short === 'öl' || short === 'tee')) return !OTHER_START.test(long.slice(0, -short.length));
  return short.length > 3 && long.startsWith(short) && !OTHER_END.test(long.slice(short.length));
}
function matches(a, b) {
  const x = foodWords(a), y = foodWords(b);
  if (!x.words.length || !y.words.length || x.special !== y.special) return !!lc(a) && lc(a) === lc(b);
  const [few, many] = x.words.length <= y.words.length ? [x.words, y.words] : [y.words, x.words];
  return few.every(w => many.some(m => sameFood(w, m)));
}
// Passendster Eintrag einer Tabelle (der genaueste Name gewinnt: "Thunfisch" vor "Fisch")
function lookup(table, name) {
  const key = Object.keys(table).filter(k => matches(name, k)).sort((a, b) => (lc(name) === b) - (lc(name) === a) || b.length - a.length)[0];
  return key ? table[key] : null;
}

const SHELF_BY_CAT = { 'Vorrat': [180, '🥫'], 'Gewürze & Öle': [365, '🧂'], 'Getränke': [90, '🧃'], 'Brot & Snacks': [14, '🍪'], 'Kühlregal': [7, '🥣'], 'Fleisch & Fisch': [2, '🥩'] };
function lookupShelf(name) {
  const [days, icon] = lookup(SHELF, name) || SHELF_BY_CAT[shopCat(name)] || [6, '🥬'];
  return { days, icon };
}

/* ---------- Zahlen lesen ---------- "200", "1,5", "1.000", "½", "1/2", "1 1/2", "1½" */
const FRACTIONS = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
const NUM = '(?:\\d+\\s+\\d+\\s*/\\s*\\d+|\\d+\\s*/\\s*\\d+|\\d*\\s*[½¼¾⅓⅔⅛]|[1-9]\\d{0,2}(?:\\.\\d{3})+(?!\\d)|\\d+(?:[.,]\\d+)?)';
// [Zusatz wie "ca.", Zahl, bis-Zahl, Rest]
const QTY_RE = new RegExp(`^((?:(?:je|ca\\.?|circa|etwa|ungefähr|rund)\\s*)*)(${NUM})(?:\\s*(?:-|–|bis)\\s*(${NUM}))?\\s*(.*)$`, 'i');
function toNumber(s) {
  s = s.trim();
  let m = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (m) return +(m[1] || 0) + (+m[3] ? m[2] / m[3] : 0);
  m = s.match(/^(\d*)\s*([½¼¾⅓⅔⅛])$/);
  if (m) return +(m[1] || 0) + FRACTIONS[m[2]];
  return parseFloat(/^\d{1,3}(\.\d{3})+$/.test(s) && s[0] !== '0' ? s.replace(/\./g, '') : s.replace(',', '.'));
}

// "200 g Feta" oder "Feta 200 g" → { amount: "200 g", name: "Feta" }
const UNIT_WORDS = 'gramm|gr?|kilo|kg|ml|cl|liter|l|stk\\.?|stück|x|pck\\.?|pkg\\.?|packung(?:en)?|dosen?|bund|bünde|becher|gläser|glas|flaschen?|esslöffel|teelöffel|el|tl|zehen?|scheiben?|tassen?|beutel|tüten?|netze?|tafeln?|köpfe|kopf|prisen?';
const AMOUNT_FIRST = new RegExp(`^(${NUM}(?:\\s*[-–]\\s*${NUM})?)\\s*(${UNIT_WORDS})?\\s+(.+)$`, 'i');
const AMOUNT_LAST = new RegExp(`^(\\D+?)[\\s,]+(${NUM})\\s*(${UNIT_WORDS})?$`, 'i');
function parseAmount(text) {
  text = text.trim();
  const a = text.match(AMOUNT_FIRST), b = !a && text.match(AMOUNT_LAST);
  const [n, unit, name] = a ? [a[1], a[2], a[3]] : b ? [b[2], b[3], b[1]] : [];
  if (!n) return { amount: '', name: text };
  return { amount: `${n.trim()} ${!unit || /^x$/i.test(unit) ? 'Stück' : unit}`, name };
}

/* ---------- Mengen ----------
   Mengen werden in Gramm umgerechnet (ml zählt wie g), damit sich z. B.
   "200 g Feta" minus "80 g" oder "2 Stück Zucchini" minus "300 g" rechnen lässt. */
const UNITS = [ // [Muster, Einheit, Faktor in Gramm (null = Stückgewicht des Lebensmittels)]
  [/^(kg|kilo)$/, 'g', 1000], [/^g(r|ramm)?$/, 'g', 1], [/^l(iter)?$/, 'ml', 1000], [/^cl$/, 'ml', 10], [/^ml$/, 'ml', 1],
  [/^(stk\.?|stück|x|mittelgroße?|große?r?|kleine?r?|reife?|köpfe|kopf|stangen?)$/, 'Stück', null], [/^dosen?$/, 'Dose', 400], [/^(glas|gläser)$/, 'Glas', 300],
  [/^flaschen?$/, 'Flasche', 750], [/^(pck\.?|pkg\.?|packungen|packung|becher|beutel|tüten?|netze?)$/, 'Packung', null], [/^tafeln?$/, 'Tafel', 100],
  [/^(bund|bünde)$/, 'Bund', 100], [/^zehen?$/, 'Zehe', 5], [/^scheiben?$/, 'Scheibe', 40], [/^tassen?$/, 'Tasse', 200], [/^handvoll$/, 'Handvoll', 30],
  [/^(el|esslöffel)$/, 'EL', 15], [/^(tl|teelöffel)$/, 'TL', 5], [/^(prisen?|msp\.?|messerspitzen?)$/, 'Prise', 0.5]
];

const pieceGrams = name => (lookup(PRICES, name) || PRICE_DEFAULT)[1];
const pricePerKg = name => (lookup(PRICES, name) || PRICE_DEFAULT)[0];

// "200 g" → { value: 200, unit: 'g' } · "½ Stück" → { value: .5, unit: 'Stück' } · "etwas" → null
function parseQty(text) {
  const m = lc(text).match(QTY_RE);
  if (!m) return null;
  const from = toNumber(m[2]), value = m[3] ? (from + toNumber(m[3])) / 2 : from;
  const found = m[4].replace(/\(.*?\)/g, ' ').split(/[\s,]+/).map(w => UNITS.find(([re]) => re.test(w))).filter(Boolean);
  const unit = found.find(u => u[1] !== 'Stück') || found[0]; // "1 kleine Dose" → Dose
  return { value, unit: unit ? unit[1] : 'Stück', factor: unit ? unit[2] : null };
}

function toGrams(qty, name) {
  if (!qty) return null;
  return qty.value * (qty.factor ?? pieceGrams(name));
}

// Gramm zurück in die Einheit, in der das Lebensmittel im Vorrat steht
const num = n => String(+n.toFixed(2)).replace('.', ',');
function formatQty(grams, like, name) {
  const unit = like?.unit || 'g';
  if (unit === 'g' || unit === 'ml') {
    return grams >= 1000 ? `${num(grams / 1000)} ${unit === 'ml' ? 'l' : 'kg'}` : `${Math.round(grams / 5) * 5} ${unit}`;
  }
  const per = like.factor || pieceGrams(name);
  const n = Math.max(.5, Math.round(grams / per * 2) / 2);
  return `${num(n)} ${n > 1 ? PLURAL[unit] || unit : unit}`;
}

// Was bleibt übrig, wenn ein Rezept "need" von einem Vorrats-Artikel verbraucht?
// → { used: Gramm, rest: "120 g" | '' (aufgebraucht) } oder null, wenn es sich nicht rechnen lässt
function consume(item, need) {
  const haveQ = parseQty(item.amount || ''), needQ = parseQty(need || '');
  const have = toGrams(haveQ, item.name), want = toGrams(needQ, item.name);
  if (!have || want == null) return null;
  const used = Math.min(have, want), rest = have - used;
  return { used, rest: rest > Math.max(5, have * 0.05) ? formatQty(rest, haveQ, item.name) : '' };
}

// Zwei Mengen zusammenzählen (z. B. beim Nachkaufen), sonst die neue übernehmen
function addQty(a, b, name) {
  const qa = parseQty(a || ''), qb = parseQty(b || '');
  if (!qa || !qb) return b || a;
  return formatQty(toGrams(qa, name) + toGrams(qb, name), qa, name);
}

/* ---------- Portionen ----------
   Mengen in Rezepten gelten für r.servings Personen (eigene Rezepte: 2).
   scaleAmount rechnet z. B. "150 g" für 2 → "300 g" für 4 Personen um. */
const BASE_SERVINGS = 2;
const servingsOf = r => r.servings || BASE_SERVINGS;
const PLURAL = { Zehe: 'Zehen', Prise: 'Prisen', Dose: 'Dosen', Scheibe: 'Scheiben', Packung: 'Packungen', Tasse: 'Tassen', Flasche: 'Flaschen', Glas: 'Gläser', Stange: 'Stangen' };
const SINGULAR = Object.fromEntries(Object.entries(PLURAL).map(([s, p]) => [p, s]));

// Halbe gibt es bei Löffeln, Dosen usw. oder wenn das Rezept selbst mit ½ rechnet – 7½ Eier gibt es nicht
function niceNumber(v, unit, halves) {
  if (/^(g|ml|gramm)$/i.test(unit)) return String(v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v / 5) * 5 : Math.max(1, Math.round(v)));
  if (/^(kg|l|liter|cl)$/i.test(unit)) return num(v);
  if (!halves && !/^(el|tl|esslöffel|teelöffel|tassen?|dosen?|bund|packung(en)?|becher|glas|gläser|flaschen?)$/i.test(unit)) return String(Math.max(1, Math.round(v)));
  const r = Math.round(v * 2) / 2;                 // auf halbe Stücke runden
  if (r === 0) return '¼';
  const whole = Math.floor(r);
  return r % 1 ? `${whole || ''}½` : String(whole);
}

function scaleAmount(text, factor) {
  if (!text || Math.abs(factor - 1) < 0.01) return text;
  const m = String(text).trim().match(QTY_RE);
  if (!m) return text;                             // "etwas", "nach Geschmack" bleiben
  const unit = m[4].split(/[\s,(]+/)[0] || '';
  const [from, to] = [m[2], m[3]].map(n => { if (!n) return ''; const v = toNumber(n); return niceNumber(v * factor, unit, v % 1 !== 0); });
  const amount = to && to !== from ? `${from}–${to}` : from;
  // Einzahl/Mehrzahl anpassen: 1 Zehe, 2 Zehen
  const rest = m[4].replace(/^(\S+)/, w => /^(1|½|¼)$/.test(amount) ? (SINGULAR[w] || w) : (PLURAL[w] || w));
  return `${m[1]}${amount} ${rest}`.trim();
}

// Wert in Euro für eine Menge in Gramm
const valueOf = (name, grams) => grams / 1000 * pricePerKg(name);
const euro = v => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

function shopCat(name) {
  const n = lc(name);
  if (/^(ei|eigelb)$/.test(n)) return 'Kühlregal';
  if (/pulver|gewürz(?!gurk)|kümmel|muskat/.test(n)) return 'Gewürze & Öle';
  if (/passiert|dose|kokosmilch|erdnussbutter/.test(n)) return 'Vorrat';
  return (SHOP_CATS.find(([, words]) => words.some(w => n.includes(w))) || ['Sonstiges'])[0];
}

// Ein offenes Fenster (Dialog) liegt immer ganz oben – die Meldung muss deshalb hinein, sonst wäre sie verdeckt
function placeToast(inSheet = $('sheet').open) {
  const home = inSheet ? $('sheet') : document.body;
  if ($('toast').parentNode !== home) home.append($('toast'));
}

let toastTimer;
function toast(msg, ms = 2800) {
  const el = $('toast');
  placeToast();
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* =========================================================
   3. Zustand & Speicherung
   ========================================================= */
const STORAGE_KEY = 'klara_v8';
// Schlüssel & Server kommen aus config.local.js (nicht in Git) – siehe config.example.js und README.
const CONFIG = window.KLARA_CONFIG || {};
const DEFAULT_API_KEY = CONFIG.apiKey || '';
const DEFAULT_PROXY = CONFIG.proxy || '';

function defaults() {
  const item = (name, days, amount = '') => ({ id: uid(), name, amount, icon: lookupShelf(name).icon, expires: isoIn(days) });
  return {
    onboarded: false,
    profile: { diet: 'vegetarisch', allergies: [], servings: 2, theme: 'auto', favorites: ['Shakshuka', 'Kürbis-Risotto'], markets: ['REWE', 'EDEKA', 'ALDI', 'LIDL'] },
    fridge: [item('Feta', 1, '200 g'), item('Cherrytomaten', 2, '250 g'), item('Zucchini', 4, '2 Stück'), item('Eier', 14, '6 Stück'),
      item('Zwiebeln', 20), item('Knoblauch', 27)],
    shopping: [
      { id: uid(), name: 'Haferdrink', amount: '1 l', done: false, source: '' },
      { id: uid(), name: 'Hokkaido-Kürbis', amount: '1 Stück', done: false, source: '' }
    ],
    focus: { shop: 'home', time: 15, mood: 'herzhaft', date: '' },
    memory: { effort: 1, flavor: { leicht: 1, herzhaft: 1, suess: 1 } },
    history: [],
    saved: [],
    // Statistik: jedes verwertete oder weggeworfene Lebensmittel
    // { date, name, grams, value, kind: 'gerettet' | 'verwertet' | 'weggeworfen' }
    stats: [],
    ai: { key: DEFAULT_API_KEY, proxy: DEFAULT_PROXY, wish: '', recipes: [], images: true, imgBlocked: '' }
  };
}

// Übernimmt Daten aus V1 (klara_assistant_state_v7)
function migrateV7() {
  try {
    const o = JSON.parse(localStorage.getItem('klara_assistant_state_v7'));
    if (!o) return null;
    const s = defaults();
    if (o.profile) Object.assign(s.profile, {
      diet: o.profile.diet || s.profile.diet, allergies: o.profile.allergies || [],
      favorites: o.profile.favorites || s.profile.favorites, markets: o.profile.supermarkets || s.profile.markets
    });
    if (Array.isArray(o.fridgeItems)) s.fridge = o.fridgeItems.map(i => ({ id: uid(), name: i.name, amount: '', icon: i.icon || lookupShelf(i.name).icon, expires: isoIn(i.daysRemaining ?? 6) }));
    if (Array.isArray(o.shoppingList)) s.shopping = o.shoppingList.map(i => ({ id: uid(), name: i.name, amount: i.amount || '', done: !!i.checked, source: '' }));
    if (o.aiMemory) s.memory = { effort: o.aiMemory.effortBias || 1, flavor: { ...s.memory.flavor, ...o.aiMemory.flavorWeights } };
    if (Array.isArray(o.feedbackHistory)) s.history = o.feedbackHistory.map(h => ({ title: h.recipeTitle, rating: h.rating, date: h.date }));
    if (o.geminiApiKey) s.ai.key = o.geminiApiKey;
    return s;
  } catch { return null; }
}

// Räumt beschädigte oder fremde Daten auf (alter Stand, Backup, anderes Gerät): Ein einziger kaputter Eintrag
// soll nicht die ganze App lahmlegen, und IDs landen im HTML – deshalb nur harmlose Zeichen zulassen.
function cleanUp(saved, d) {
  const list = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
  const id = v => /^[\w-]{1,60}$/.test(v || '') ? v : uid();
  const s = { ...saved }, p = { ...saved.profile }, ai = { ...saved.ai };
  if (saved.fridge) s.fridge = list(s.fridge).filter(i => lc(i.name)).map(i => ({ ...i, id: id(i.id), name: String(i.name), amount: String(i.amount ?? ''),
    icon: String(i.icon || lookupShelf(i.name).icon).slice(0, 12), expires: /^\d{4}-\d{2}-\d{2}$/.test(i.expires || '') ? i.expires : isoIn(lookupShelf(i.name).days) }));
  if (saved.shopping) s.shopping = list(s.shopping).filter(i => lc(i.name)).map(i => ({ ...i, id: id(i.id), name: String(i.name), amount: String(i.amount ?? ''), done: !!i.done }));
  const recipes = v => list(v).filter(r => r.title && Array.isArray(r.ing) && Array.isArray(r.steps)).map(r => ({ ...r, id: id(r.id), title: String(r.title),
    ing: r.ing.filter(Array.isArray).map(([n, a]) => [String(n ?? ''), String(a ?? '')]), steps: r.steps.map(String), time: parseInt(r.time, 10) || 30,
    mood: MOODS[r.mood] ? r.mood : 'herzhaft', img: /^[\w-]+$/.test(r.img || '') ? r.img : '' }));
  if (saved.saved) s.saved = recipes(s.saved);
  if (ai.recipes) ai.recipes = recipes(ai.recipes);
  if ('wish' in ai) ai.wish = String(ai.wish ?? '');
  if (saved.stats) s.stats = list(s.stats).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date || '')).map(x => ({ ...x, grams: +x.grams || 0, value: +x.value || 0 }));
  if (saved.history) s.history = list(s.history).slice(0, 100);
  if (p.diet && !DIETS.includes(p.diet)) p.diet = d.profile.diet;
  p.allergies = (Array.isArray(p.allergies) ? p.allergies : []).filter(a => ALLERGIES[a]);
  p.markets = (Array.isArray(p.markets) ? p.markets : d.profile.markets).filter(m => MARKETS.includes(m));
  if (!p.markets.length) p.markets = d.profile.markets;
  p.favorites = (Array.isArray(p.favorites) ? p.favorites : d.profile.favorites).map(String);
  p.servings = Math.min(12, Math.max(1, parseInt(p.servings, 10) || 2));
  return { ...s, profile: p, ai };
}

// Ergänzt fehlende Felder (z. B. aus älteren Versionen, Backups oder einem anderen Gerät)
function normalize(saved) {
  const d = defaults();
  saved = cleanUp(saved, d);
  return { ...d, ...saved, profile: { ...d.profile, ...saved.profile }, focus: { ...d.focus, ...saved.focus },
    memory: { ...d.memory, ...saved.memory, flavor: { ...d.memory.flavor, ...saved.memory?.flavor } },
    // Leere Felder bekommen den Standard (Server aus config.js): sonst bliebe ein früher gespeicherter Stand ohne KI-Verbindung
    ai: { ...d.ai, ...saved.ai, proxy: saved.ai?.proxy || d.ai.proxy, key: saved.ai?.key || d.ai.key } };
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) return normalize(saved);
  } catch {}
  return migrateV7() || defaults();
}

let state = load();
const ui = { tab: 'heute', loading: false, adapting: false, aiStatus: '', statsAll: false, syncStatus: '', persisted: null };

// Schreibt den Stand in den Browser. Ist der Speicher voll, läuft die App weiter und sagt Bescheid.
function store() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { toast('Speicher voll – die letzte Änderung konnte nicht gesichert werden', 5000); }
}

// In die Zwischenablage kopieren – mit Ersatzweg, weil es navigator.clipboard nur über https gibt
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  t.style.cssText = 'position:fixed;opacity:0';
  (document.querySelector('dialog[open]') || document.body).append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  t.remove();
  return ok;
}

// Jede Änderung bekommt einen Zeitstempel – so weiß die Synchronisierung, welcher Stand neuer ist
function save() {
  state.updated = Date.now();
  store();
  if (typeof schedulePush === 'function') schedulePush();
}
