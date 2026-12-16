// Klara – Rezept-Logik: Ernährung, Allergene, Sortierung

/* =========================================================
   4. Rezept-Logik (regelbasiert, damit nachvollziehbar)
   ========================================================= */
const ingText = r => r.ing.map(([n]) => { let s = lc(n); PLANT_BASED.forEach(p => s = s.replaceAll(p, '')); return s; });
const uses = (r, words) => ingText(r).some(s => words.some(w => s.includes(w)));

function recipeDiet(r) {
  const derived = uses(r, MEAT) ? 'omnivor' : uses(r, FISH) ? 'pescetarisch' : uses(r, ANIMAL) ? 'vegetarisch' : 'vegan';
  const declared = DIETS.includes(r.diet) ? r.diet : 'vegan';
  return DIETS[Math.max(DIETS.indexOf(derived), DIETS.indexOf(declared))];
}

const recipeAllergens = r => Object.keys(ALLERGIES).filter(k => uses(r, ALLERGIES[k].words) || (r.allergens || []).includes(k));

const allowed = r => DIETS.indexOf(recipeDiet(r)) <= DIETS.indexOf(state.profile.diet)
  && !recipeAllergens(r).some(a => state.profile.allergies.includes(a));

const isFavorite = r => state.profile.favorites.some(f => matches(r.title, f));
const isSaved = r => state.saved.some(s => s.id === r.id);
const findOffer = name => OFFERS.find(o => state.profile.markets.includes(o.market) && matches(name, o.name));
// Alle Rezepte, die in die Empfehlungen einfließen: eigene + gemerkte KI-Rezepte
const pool = () => [...RECIPES, ...state.saved.filter(s => s.ai)];
const findRecipe = id => [...state.ai.recipes, ...pool()].find(r => r.id === id);

// servings = für wie viele Personen gekocht wird (Mengen werden entsprechend umgerechnet)
function analyze(r, servings = state.profile.servings) {
  const f = servings / servingsOf(r);
  const have = [], used = new Map(), missing = [], rescue = new Set();
  r.ing.forEach(([name, base]) => {
    const amount = scaleAmount(base, f);
    const item = state.fridge.find(f => matches(name, f.name));
    if (item) { have.push(name); used.set(item.id, { item, need: amount }); if (daysLeft(item) <= 2) rescue.add(item.name); }
    else if (!PANTRY.some(p => lc(name).includes(p))) missing.push({ name, amount, offer: findOffer(name) });
  });
  return { have, used: [...used.values()], missing, rescue: [...rescue] };
}

function score(r, a) {
  const f = state.focus, m = state.memory;
  let s = 50 + a.have.length * 20 + a.rescue.length * 60;
  if (f.shop === 'home') s += a.missing.length ? -a.missing.length * 120 : 100;
  else s += a.missing.filter(x => x.offer).length * 15;
  s += r.time <= f.time ? 25 : -(r.time - f.time) * 1.5;
  if (r.mood === f.mood) s += 25;
  if (isFavorite(r) || isSaved(r)) s += 45;
  s *= m.flavor[r.mood] || 1;
  if (r.time <= 15) s *= m.effort;
  return s;
}

const rank = list => list.filter(allowed).map(r => { const a = analyze(r); return { r, a, s: score(r, a) }; }).sort((x, y) => y.s - x.s);
