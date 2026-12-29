// Klara – Hilfsfunktionen, Zustand und Speicherung

/* =========================================================
   2. Hilfsfunktionen
   ========================================================= */
const $ = id => document.getElementById(id);
const lc = s => String(s ?? '').toLowerCase().trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const matches = (a, b) => { a = lc(a); b = lc(b); return !!a && !!b && (a.includes(b) || b.includes(a)); };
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

function lookupShelf(name) {
  const n = lc(name);
  const hit = Object.entries(SHELF).find(([k]) => n.includes(k) || k.includes(n));
  return hit ? { days: hit[1][0], icon: hit[1][1] } : { days: 6, icon: '🥬' };
}

// "200 g Feta" → { amount: "200 g", name: "Feta" }
function parseAmount(text) {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l|stk\.?|stück|x|pck\.?|packungen?|dosen?|bund|becher)?)\s+(.+)$/i);
  return m ? { amount: m[1], name: m[2] } : { amount: '', name: text.trim() };
}

/* ---------- Mengen ----------
   Mengen werden in Gramm umgerechnet (ml zählt wie g), damit sich z. B.
   "200 g Feta" minus "80 g" oder "2 Stück Zucchini" minus "300 g" rechnen lässt. */
const UNITS = [ // [Muster, Einheit, Faktor in Gramm (null = Stückgewicht des Lebensmittels)]
  [/^kg$/, 'g', 1000], [/^g(r|ramm)?$/, 'g', 1], [/^l(iter)?$/, 'ml', 1000], [/^ml$/, 'ml', 1],
  [/^(stk\.?|stück|x|mittelgroße?|große?|kleine?|reife?)$/, 'Stück', null], [/^dosen?$/, 'Dose', 400],
  [/^(pck\.?|packungen?|becher)$/, 'Packung', null], [/^bund$/, 'Bund', 100], [/^zehen?$/, 'Zehe', 5],
  [/^el$/, 'EL', 15], [/^tl$/, 'TL', 5], [/^prisen?$/, 'Prise', 0]
];

const pieceGrams = name => (Object.entries(PRICES).find(([k]) => lc(name).includes(k))?.[1] || PRICE_DEFAULT)[1];
const pricePerKg = name => (Object.entries(PRICES).find(([k]) => lc(name).includes(k))?.[1] || PRICE_DEFAULT)[0];

// "200 g" → { value: 200, unit: 'g' } · "½ Stück" → { value: .5, unit: 'Stück' } · "etwas" → null
function parseQty(text) {
  const m = lc(text).replace(',', '.').replace('½', '0.5').replace('¼', '0.25').replace('¾', '0.75')
    .match(/^(?:je\s+)?(\d+(?:\.\d+)?)\s*([a-zäöüß.]*)/);
  if (!m) return null;
  const value = parseFloat(m[1]);
  const found = [m[2], ...text.toLowerCase().split(/\s+/).slice(1)].map(w => UNITS.find(([re]) => re.test(w))).filter(Boolean);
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
  return `${num(Math.round(grams / per * 2) / 2)} ${unit}`;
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
const FRACTIONS = { '½': .5, '¼': .25, '¾': .75 };
const servingsOf = r => r.servings || BASE_SERVINGS;
const PLURAL = { Zehe: 'Zehen', Prise: 'Prisen', Dose: 'Dosen', Scheibe: 'Scheiben', Packung: 'Packungen', Becher: 'Becher' };
const SINGULAR = Object.fromEntries(Object.entries(PLURAL).map(([s, p]) => [p, s]));

// halves = Hälften erlaubt (nur wenn das Rezept selbst mit ½ rechnet – 7½ Eier gibt es nicht)
function niceNumber(v, unit, halves) {
  if (/^(g|ml)$/i.test(unit)) return String(v >= 100 ? Math.round(v / 10) * 10 : Math.round(v / 5) * 5 || Math.round(v));
  if (!halves) return String(Math.max(1, Math.round(v)));
  const r = Math.round(v * 2) / 2;                 // auf halbe Stücke runden
  if (r === 0) return '¼';
  const whole = Math.floor(r);
  return r % 1 ? `${whole || ''}½` : String(whole);
}

function scaleAmount(text, factor) {
  if (!text || Math.abs(factor - 1) < 0.01) return text;
  const m = String(text).match(/^(je\s+)?(\d+(?:[.,]\d+)?|[½¼¾])(\s*)(.*)$/i);
  if (!m) return text;                             // "etwas", "nach Geschmack" bleiben
  const value = FRACTIONS[m[2]] ?? parseFloat(m[2].replace(',', '.'));
  const unit = m[4].split(/\s+/)[0] || '';
  const scaled = value * factor;
  // Einzahl/Mehrzahl anpassen: 1 Zehe, 2 Zehen
  const rest = m[4].replace(/^(\S+)/, w => scaled > 1 ? (PLURAL[w] || w) : (SINGULAR[w] || w));
  return `${m[1] || ''}${niceNumber(scaled, unit, value % 1 !== 0)}${m[3] || ' '}${rest}`.trim();
}

// Wert in Euro für eine Menge in Gramm
const valueOf = (name, grams) => grams / 1000 * pricePerKg(name);
const euro = v => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

function shopCat(name) {
  const n = lc(name);
  return (SHOP_CATS.find(([, words]) => words.some(w => n.includes(w))) || ['Sonstiges'])[0];
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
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

// Ergänzt fehlende Felder (z. B. aus älteren Versionen, Backups oder einem anderen Gerät)
function normalize(saved) {
  const d = defaults();
  return { ...d, ...saved, profile: { ...d.profile, ...saved.profile }, focus: { ...d.focus, ...saved.focus },
    memory: { ...d.memory, ...saved.memory },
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

// Jede Änderung bekommt einen Zeitstempel – so weiß die Synchronisierung, welcher Stand neuer ist
function save() {
  state.updated = Date.now();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (typeof schedulePush === 'function') schedulePush();
}
