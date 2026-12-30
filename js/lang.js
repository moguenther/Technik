// Klara – Sprache: Deutsch oder Englisch
// Deutsch ist die Grundsprache des Codes. Im englischen Modus werden alle sichtbaren Texte zentral übersetzt
// (Wörterbuch in i18n-en.js), Lebensmittelnamen werden für Haltbarkeit, Preise und Allergene ins Deutsche abgeglichen.

const LANG_KEY = 'klara_lang';   // pro Gerät, nicht Teil von Sync und Backup
const langPref = () => { try { return localStorage.getItem(LANG_KEY) || 'auto'; } catch { return 'auto'; } };
const LANG = (() => { const p = langPref(); return p === 'de' || p === 'en' ? p : /^de/i.test(navigator.language || 'de') ? 'de' : 'en'; })();
const isEn = LANG === 'en';
const LOCALE = isEn ? 'en-GB' : 'de-DE';
document.documentElement.lang = LANG;

function setLangPref(v) {
  try { localStorage.setItem(LANG_KEY, v); } catch {}
  location.reload();
}

/* ---------- Übersetzung der sichtbaren Texte ---------- */
const trCache = new Map();
// Eine normalisierte Zeile übersetzen: genau, dann mit Zahlen als Platzhalter (#), dann Muster, dann Teile an "·", dann Bruchstücke
function trCore(key) {
  let out = I18N.exact[key];
  if (out !== undefined) return out;
  const nums = [], tpl = key.replace(/\d+(?:[.,]\d+)?/g, m => { nums.push(m.replace(/^(\d+),(\d+)$/, '$1.$2')); return '#'; });
  if (nums.length && (out = I18N.exact[tpl]) !== undefined) { let i = 0; return out.replace(/#/g, () => nums[i++]); }
  for (const [re, to] of I18N.rules) { const m = key.match(re); if (m) return typeof to === 'function' ? to(...m.slice(1)) : key.replace(re, to); }
  if (key.includes(' · ')) return key.split(' · ').map(trCore).join(' · ');
  let t = key;
  for (const [re, to] of I18N.frag) t = t.replace(re, to);
  return t;
}
function trEn(raw) {
  const key = raw.replace(/\s+/g, ' ').trim();
  if (!key) return raw;
  let out = trCache.get(key);
  if (out === undefined) { out = trCore(key); trCache.set(key, out); }
  return out === key ? raw : raw.match(/^\s*/)[0] + out + raw.match(/\s*$/)[0];
}
const tr = s => isEn && typeof s === 'string' ? (trEn(s) || s) : s;

const NO_TR = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'TITLE', 'NOSCRIPT']);
const skipTr = el => !el || !!el.closest?.('.legal');
const TR_ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
// Texte mit eingebetteten <b>/<a>: als Ganzes übersetzen, damit der Satz auf Englisch richtig gebaut wird
const INLINE = new Set(['B', 'STRONG', 'I', 'EM', 'A', 'SPAN', 'CODE', 'SMALL', 'BR']);
function trHtml(el) {
  if (!el.firstElementChild) return false;
  const kids = [...el.childNodes];
  if (!kids.every(c => c.nodeType === 3 || (c.nodeType === 1 && INLINE.has(c.tagName))) || !kids.some(c => c.nodeType === 3 && c.nodeValue.trim())) return false;
  const key = el.innerHTML.replace(/\s+/g, ' ').trim();
  let out = I18N.exact[key];
  if (out === undefined) { const nums = [], tpl = key.replace(/\d+/g, m => { nums.push(m); return '#'; }); if (nums.length && (out = I18N.exact[tpl]) !== undefined) { let i = 0; out = out.replace(/#/g, () => nums[i++]); } }
  if (out === undefined) for (const [re, to] of I18N.rules) { const m = key.match(re); if (m) { out = typeof to === 'function' ? to(...m.slice(1)) : key.replace(re, to); break; } }
  if (out === undefined || out === key) return false;
  el.innerHTML = out;
  return true;
}
function trNode(n) {
  if (n.nodeType === 3) { if (n.parentNode && !NO_TR.has(n.parentNode.tagName) && !skipTr(n.parentNode)) { const t = trEn(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } return; }
  if (n.nodeType !== 1 || NO_TR.has(n.tagName) || skipTr(n)) return;
  trAttrs(n);
  if (trHtml(n)) return;
  for (const c of n.childNodes) trNode(c);
}
function trAttrs(el) {
  for (const a of TR_ATTRS) { const v = el.getAttribute?.(a); if (v) { const t = trEn(v); if (t !== v) el.setAttribute(a, t); } }
}
function startI18n() {
  if (!isEn) return;
  document.title = tr(document.title);
  trNode(document.body);
  const obs = new MutationObserver(list => {
    for (const r of list) {
      if (r.type === 'childList') r.addedNodes.forEach(trNode);
      else if (r.type === 'characterData') trNode(r.target);
      else if (r.type === 'attributes') trAttrs(r.target);
    }
    obs.takeRecords(); // eigene Änderungen nicht noch einmal verarbeiten
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TR_ATTRS });
}

/* ---------- Aufträge an die KI: im englischen Modus Antwort auf Englisch ---------- */
const AI_EN_NOTE = '\n\nSPRACHE: Schreibe alle Texte für die Nutzerin oder den Nutzer (Titel, Beschreibung, Zutatennamen, Mengen, Schritte, why und alle Namen von Lebensmitteln) auf ENGLISCH, mit gewöhnlichen englischen Lebensmittelnamen. Mengen metrisch (g, ml, kg, l) oder mit tbsp, tsp, clove, pinch, can, bunch. Die JSON-Schlüssel und festen Werte (mood, diet, allergens) bleiben exakt wie im Format angegeben.';
const AI_EN_SWAPS = [
  [/auf Deutsch/g, 'auf Englisch'], [/Kurzer deutscher Name/g, 'Short English name'],
  [/korrekte deutsche Rechtschreibung mit ß und Umlauten \(anschwitzen, angießen\)/g, 'korrekte englische Rechtschreibung'],
  [/im Infinitiv \(z\. B\. "Zwiebeln würfeln\."\)/g, 'im Imperativ (z. B. "Dice the onions.")'],
  [/Anrede du/g, 'Anrede you'],
  [/normalen deutschen Namen auf \(z\. B\. "BIO VOLLM 1L" wird "Vollmilch", "GURKE SNACK" wird "Snackgurken"\)/g, 'normalen englischen Namen auf (z. B. "BIO VOLLM 1L" wird "whole milk", "GURKE SNACK" wird "snack cucumbers")'],
  [/"price":"2,00 €"/g, '"price":"€2.00"'], [/6 Stück/g, '6 pcs'], [/German dish/g, 'dish']
];
const aiLang = t => isEn ? AI_EN_SWAPS.reduce((x, [re, to]) => x.replace(re, to), t) + AI_EN_NOTE : t;

/* ---------- Lebensmittelnamen: Englisch → Deutsch (nur für Abgleiche) ---------- */
const EN_FOOD_RX = isEn && Object.keys(EN_FOOD).length ? new RegExp(`\\b(${Object.keys(EN_FOOD).sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g') : null;
// Hinweise wie "gluten-free", "without nuts", "plant-based" auf die deutschen Schlüsselwörter der Allergen-Erkennung abbilden
const EN_PHRASES = [[/\b(?:gluten|wheat)[- ]free\b/g, 'glutenfrei'], [/\b(?:dairy|milk)[- ]free\b/g, 'milchfrei'], [/\blactose[- ]free\b/g, 'laktosefrei'], [/\begg[- ]free\b/g, 'eifrei'], [/\b(?:tree )?nuts?[- ]free\b/g, 'nussfrei'], [/\bpeanut[- ]free\b/g, 'erdnussfrei'], [/\bsoy(?:a)?[- ]free\b/g, 'sojafrei'], [/\bfish[- ]free\b/g, 'fischfrei'], [/\bwithout\b/g, 'ohne'], [/\bplant[- ]based\b/g, 'pflanzlich'], [/\bvegetarian\b/g, 'vegetarisch']];
const deFood = t => {
  if (!isEn) return t;
  for (const [re, to] of EN_PHRASES) t = t.replace(re, to);
  return EN_FOOD_RX ? t.replace(EN_FOOD_RX, w => EN_FOOD[w]) : t;
};
