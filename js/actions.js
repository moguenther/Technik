// Klara – Aktionen: Vorrat, Einkauf, Profil, Feedback

/* =========================================================
   7. Aktionen
   ========================================================= */
// Neu zeichnen und im selben (jetzt leeren) Eingabefeld bleiben – so lassen sich mehrere Artikel hintereinander eintippen
function renderAndStay() {
  const p = document.activeElement?.tagName === 'INPUT' && document.activeElement.placeholder;
  render();
  if (p) [...document.querySelectorAll(`#view-${ui.tab} input`)].find(i => i.placeholder === p)?.focus({ preventScroll: true });
}

// manual = Datum stammt vom Nutzer oder von der Packung (sonst geschätzt)
function addFridgeItem(name, days, icon, amount = '', manual = false) {
  name = cap(String(name).trim());
  if (!name) return;
  const expires = isoIn(days);
  const existing = state.fridge.find(i => lc(i.name) === lc(name));
  if (existing) {
    if (expires > existing.expires) { existing.expires = expires; existing.manual = manual; }
    if (amount) existing.amount = existing.amount ? addQty(existing.amount, amount, name) : amount; // Nachkauf wird addiert
  } else state.fridge.push({ id: uid(), name, amount, icon: icon || lookupShelf(name).icon, expires, manual });
}

function addFridge(text) {
  const { name, amount } = parseAmount(text);
  if (!name) return;
  const guess = lookupShelf(name);
  addFridgeItem(name, guess.days, guess.icon, amount);
  toast(`${cap(name)} · hält ca. ${guess.days} Tage`);
  save(); renderAndStay();
}

// Artikel-Dialog: Name, Menge und Ablaufdatum von Hand ändern
function saveItem(id, form) {
  const item = state.fridge.find(i => i.id === id);
  if (!item) return;
  const name = cap(form.n.value.trim());
  if (name && name !== item.name) { item.name = name; item.icon = lookupShelf(name).icon; }
  item.amount = form.a.value.trim();
  if (form.d.value && form.d.value !== item.expires) { item.expires = form.d.value; item.manual = !form.d.dataset.estimate; }
  save(); closeSheet(); render();
}

// Datum im Dialog setzen; "Schätzen" nimmt wieder die typische Haltbarkeit
function setItemDate(days, estimate = false) {
  const input = document.querySelector('#item-form [name=d]');
  if (estimate) days = lookupShelf($('item-form').n.value).days; // der Name kann gerade geändert worden sein
  input.value = isoIn(days);
  input.dataset.estimate = estimate ? 1 : '';
  $('item-hint').textContent = estimate ? `Geschätzt: ${lookupShelf($('item-form').n.value).days} Tage ab heute` : 'Von dir festgelegt';
}

/* ---------- Statistik ---------- */
function logStat(item, grams, kind) {
  grams = grams ?? toGrams(parseQty(item.amount || ''), item.name) ?? pieceGrams(item.name);
  state.stats.push({ date: todayISO(), name: item.name, grams: Math.round(grams), value: +valueOf(item.name, grams).toFixed(2), kind });
}
// Verwertet kurz vor Ablauf = gerettet
const usedKind = item => daysLeft(item) <= 3 ? 'gerettet' : 'verwertet';

// Aus dem Artikel-Dialog: komplett aufgebraucht oder weggeworfen
function finishItem(id, kind) {
  const item = state.fridge.find(i => i.id === id);
  if (!item) return;
  logStat(item, null, kind === 'weggeworfen' ? kind : usedKind(item));
  state.fridge = state.fridge.filter(i => i.id !== id);
  save(); closeSheet(); render();
  toast(kind === 'weggeworfen' ? `${item.name} als weggeworfen notiert` : `${item.name} verwertet 👍`);
}

// Abgelaufenes zu entfernen zählt als weggeworfen
function removeFridge(id) {
  const item = state.fridge.find(i => i.id === id);
  if (item && daysLeft(item) < 0) logStat(item, null, 'weggeworfen');
  state.fridge = state.fridge.filter(i => i.id !== id); save(); render();
}
function clearFridge() { if (confirm('Alle Lebensmittel aus dem Vorrat entfernen?')) { state.fridge = []; save(); render(); } }

function addShop(name, amount = '', source = '') {
  name = cap(String(name).trim());
  if (!name || state.shopping.some(i => lc(i.name) === lc(name) && !i.done)) return false;
  state.shopping.push({ id: uid(), name, amount, done: false, source });
  return true;
}

function addShopInput(text) {
  const { name, amount } = parseAmount(text);
  if (addShop(name, amount)) { save(); renderAndStay(); } else if (name) toast('Steht schon auf der Liste');
}
function toggleShop(id) { const i = state.shopping.find(x => x.id === id); if (i) i.done = !i.done; save(); render(); }
function removeShop(id) { state.shopping = state.shopping.filter(i => i.id !== id); save(); render(); }
function clearDone() { state.shopping = state.shopping.filter(i => !i.done); save(); render(); }

function addOffer(idx) {
  const o = OFFERS[idx];
  if (addShop(o.name, o.price, `${o.market} ${o.discount}`)) { toast(`${o.name} hinzugefügt`); save(); render(); }
}

function setTheme(t) { state.profile.theme = t; applyTheme(t); save(); }

function setDefaultServings(n) { state.profile.servings = n; save(); render(); toast(`Rezepte jetzt für ${n} ${n === 1 ? 'Person' : 'Personen'}`); }

function addMissing(id) {
  const r = findRecipe(id);
  if (!r) return;
  const added = analyze(r, ui.servings).missing.filter(m => addShop(m.name, m.amount, r.title)).length;
  toast(added ? `${added} ${added === 1 ? 'Zutat' : 'Zutaten'} auf der Einkaufsliste` : 'Steht schon alles auf der Liste');
  save(); closeSheet(); render();
}

async function shareList() {
  const open = state.shopping.filter(i => !i.done);
  if (!open.length) return toast('Es ist nichts mehr offen');
  const text = 'Einkaufsliste\n' + open.map(i => `• ${i.name}${i.amount ? ` (${i.amount})` : ''}`).join('\n');
  if (navigator.share) { navigator.share({ title: 'Einkaufsliste', text }).catch(() => {}); return; }
  toast(await copyText(text) ? 'Liste kopiert' : 'Kopieren wird hier nicht unterstützt');
}

function setDiet(d) { state.profile.diet = d; save(); render(); }
function toggleIn(field, value) {
  const list = state.profile[field];
  if (list.includes(value)) {
    if (field === 'markets' && list.length === 1) return toast('Mindestens ein Markt bleibt aktiv');
    state.profile[field] = list.filter(v => v !== value);
  } else list.push(value);
  save(); render();
}
function addFav(name) { name = name.trim(); if (name && !state.profile.favorites.includes(name)) { state.profile.favorites.push(name); save(); renderAndStay(); } }
function removeFav(i) { state.profile.favorites.splice(i, 1); save(); render(); }
function clearAI() { state.ai.recipes = []; save(); render(); }

function toggleSave(id, btn) {
  const r = findRecipe(id);
  if (!r) return;
  if (isSaved(r)) state.saved = state.saved.filter(s => s.id !== id);
  else state.saved.unshift(JSON.parse(JSON.stringify(r)));
  const on = isSaved(r);
  if (btn) btn.textContent = on ? '♥ Gemerkt' : '♡ Merken';
  toast(on ? 'Gemerkt – erscheint jetzt in deinen Vorschlägen' : 'Nicht mehr gemerkt');
  save(); render();
}
function unsave(id) { state.saved = state.saved.filter(s => s.id !== id); save(); render(); }

function resetMemory() {
  state.memory = { effort: 1, flavor: { leicht: 1, herzhaft: 1, suess: 1 } };
  save(); render(); toast('Gelerntes zurückgesetzt');
}

function saveFeedback(id) {
  const r = findRecipe(id), rating = +segVal('fb-rating'), effort = segVal('fb-effort'), m = state.memory;
  if (!r) return;
  if (effort === 'too_much') m.effort = Math.min(1.5, m.effort + 0.2);
  if (effort === 'too_simple') m.effort = Math.max(0.9, m.effort - 0.1);
  if (rating >= 4) m.flavor[r.mood] = Math.min(2, (m.flavor[r.mood] || 1) + 0.15);
  if (rating <= 2) m.flavor[r.mood] = Math.max(0.6, (m.flavor[r.mood] || 1) - 0.25);
  // Verbrauchte Mengen abziehen – was leer ist, fliegt aus dem Vorrat
  const usedIds = [...document.querySelectorAll('#fb-used .check.on')].map(b => b.dataset.id);
  let emptied = 0, reduced = 0, rescued = 0;
  analyze(r, ui.servings).used.filter(u => usedIds.includes(u.item.id)).forEach(({ item, need }) => {
    const c = consume(item, need);
    const kind = usedKind(item);
    if (kind === 'gerettet') rescued++;
    logStat(item, c ? c.used : null, kind);
    if (c && c.rest) { item.amount = c.rest; reduced++; }
    else { state.fridge = state.fridge.filter(i => i.id !== item.id); emptied++; }
  });
  state.history.unshift({ title: r.title, rating, date: new Date().toLocaleDateString('de-DE') });
  state.history.length = Math.min(100, state.history.length);
  save(); closeSheet(); render();
  toast(emptied + reduced
    ? `Vorrat aktualisiert · ${[reduced && `${reduced} weniger`, emptied && `${emptied} leer`].filter(Boolean).join(', ')}${rescued ? ` · ${rescued} gerettet 🌱` : ''}`
    : 'Danke! Klara merkt sich das.');
}
