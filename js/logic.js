// Klara – Rezept-Logik: Ernährung, Allergene, Sortierung

/* =========================================================
   4. Rezept-Logik (regelbasiert, damit nachvollziehbar)
   ========================================================= */
const MEATLESS = /vegan|pflanzlich|veggie|vegetarisch/;
// Einzelne Zutaten: "Butter oder Margarine" und "Zwiebeln & Knoblauch" werden getrennt geprüft
const ingParts = r => r.ing.flatMap(([n]) => lc(n).split(/\s*(?:[,&+/]|\bund\b|\boder\b)\s*/)).filter(Boolean);
const NO_LETTER = 'a-zà-öø-ÿß';
const wordRe = words => new RegExp(words.map(w => {
  const start = w[0] === '^', end = w.endsWith('$');
  return (start ? `(?:^|[^${NO_LETTER}])` : '') + w.slice(start ? 1 : 0, end ? -1 : undefined) + (end ? `(?![${NO_LETTER}])` : '');
}).join('|'), 'g');
[...Object.values(FOOD_KINDS), ...Object.values(ALLERGIES)].forEach(k => { k.re = wordRe(k.words); k.notRe = k.not && wordRe(k.not); });
Object.entries(ALLERGIES).forEach(([key, k]) => { k.freeRe = new RegExp(`(?:^|[^${NO_LETTER}])(?:(?:${k.free || key})frei|ohne (?:${k.free || key})(?![${NO_LETTER}]))`); });
const has = (text, kind) => (kind.notRe ? text.replace(kind.notRe, ' ') : text).search(kind.re) !== -1;

function partDiet(t) {
  if (/vegan|pflanzlich/.test(t)) return 'vegan';
  const noDairy = t.replace(PLANT_DAIRY, ' ');            // Kokosmilch, Hafersahne … sind pflanzlich
  if (!MEATLESS.test(t) && !/soja[- ]?(hack|schnetzel|geschnetzel|wurst|würst)/.test(t)) {
    if (has(t, FOOD_KINDS.meat)) return 'omnivor';
    if (has(t, FOOD_KINDS.fish)) return 'pescetarisch';
  }
  return has(noDairy, FOOD_KINDS.animal) || /veggie|vegetarisch/.test(t) ? 'vegetarisch' : 'vegan';
}
const strictest = list => DIETS[Math.max(0, ...list.map(d => DIETS.indexOf(d)))];
const recipeDiet = r => strictest([...ingParts(r).map(partDiet), r.diet]);

function hasAllergen(t, key) {
  const kind = ALLERGIES[key];
  if (kind.freeRe.test(t) || (kind.plant && /vegan|pflanzlich/.test(t))) return false; // glutenfrei, ohne Sellerie …
  if (key === 'laktose' || key === 'milch') t = t.replace(PLANT_DAIRY, ' ');
  return has(t, ALLERGIES[key]);
}
const recipeAllergens = r => { const parts = ingParts(r); return Object.keys(ALLERGIES).filter(k => parts.some(t => hasAllergen(t, k)) || (r.allergens || []).includes(k)); };

// Allergene eines Rezepts, die laut Profil nicht erlaubt sind (als Text)
const conflictsOf = r => recipeAllergens(r).filter(a => state.profile.allergies.includes(a)).map(a => ALLERGIES[a].label);

const allowed = r => DIETS.indexOf(recipeDiet(r)) <= DIETS.indexOf(state.profile.diet)
  && !recipeAllergens(r).some(a => state.profile.allergies.includes(a));

// Grundvorrat: jede Teil-Zutat muss dazugehören ("Salz & Pfeffer" ja, "Zitrone & Öl" nein)
const isPantry = name => lc(name).split(/\s*(?:[,&+/]|\bund\b)\s*/).filter(Boolean).every(t => PANTRY.some(p => matches(t, p)));

const isFavorite = r => state.profile.favorites.some(f => matches(r.title, f));
const isSaved = r => state.saved.some(s => s.id === r.id);
const findOffer = name => OFFERS.find(o => state.profile.markets.includes(o.market) && matches(name, o.name));
// Alle Rezepte, die in die Empfehlungen einfließen: eigene + gemerkte KI-Rezepte
const pool = () => [...RECIPES, ...state.saved.filter(s => s.ai)];
// ui.recipe = gerade geöffnetes Rezept: bleibt bedienbar, auch wenn neue KI-Vorschläge es aus der Liste schieben
const findRecipe = id => [...state.ai.recipes, ...pool()].find(r => r.id === id) || (ui.recipe?.id === id ? ui.recipe : undefined);

// servings = für wie viele Personen gekocht wird (Mengen werden entsprechend umgerechnet)
function analyze(r, servings = state.profile.servings) {
  const f = servings / servingsOf(r);
  const have = [], used = new Map(), missing = [], rescue = new Set();
  r.ing.forEach(([name, base]) => {
    const amount = scaleAmount(base, f);
    const item = state.fridge.filter(i => matches(name, i.name)).sort(byDays)[0]; // zuerst, was zuerst abläuft
    if (item) { have.push(name); used.set(item.id, { item, need: used.has(item.id) ? addQty(used.get(item.id).need, amount, item.name) : amount }); if (daysLeft(item) >= 0 && daysLeft(item) <= 2) rescue.add(item.name); }
    else if (!isPantry(name)) missing.push({ name, amount, offer: findOffer(name) });
  });
  return { have, used: [...used.values()], missing, rescue: [...rescue] };
}

function score(r, a) {
  const f = state.focus, m = state.memory;
  let s = 50 + a.have.length * 20 + a.rescue.length * 60;
  if (f.shop === 'home') s += a.missing.length ? -a.missing.length * 120 : 100;
  else s += a.missing.filter(x => x.offer).length * 15;
  s += r.time <= f.time || f.time >= 45 ? 25 : -(r.time - f.time) * 1.5;
  if (r.mood === f.mood) s += 25;
  if (isFavorite(r) || isSaved(r)) s += 45;
  s *= m.flavor[r.mood] || 1;
  if (r.time <= 15) s *= m.effort;
  return s;
}

const rank = list => list.filter(allowed).map(r => { const a = analyze(r); return { r, a, s: score(r, a) }; }).sort((x, y) => y.s - x.s);
