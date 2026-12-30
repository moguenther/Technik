// Klara – Dialoge und Ansichten (HTML wird hier gebaut)

/* =========================================================
   8. Sheets (Dialoge)
   ========================================================= */
const sheet = $('sheet');
function openSheet(html) {
  placeToast(false);            // vor dem Austausch des Inhalts in Sicherheit bringen
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal ? sheet.showModal() : sheet.setAttribute('open', '');
  if ($('toast').classList.contains('show')) placeToast(true);
  sheet.scrollTop = 0;
}
function closeSheet() { placeToast(false); sheet.close ? sheet.close() : sheet.removeAttribute('open'); }
// Erster Start: die Profil-Abfrage bleibt offen, bis sie ausgefüllt ist (Tippen daneben oder Escape schließen sie nicht)
sheet.addEventListener('click', e => { if (e.target === sheet && state.onboarded) closeSheet(); });
sheet.addEventListener('cancel', e => { if (!state.onboarded) e.preventDefault(); });
// Laufenden Scan verwerfen. Das Signal kommt verspätet – ist inzwischen ein neues Fenster offen, gehört der Scan schon dazu.
sheet.addEventListener('close', () => { if (!sheet.open) { placeToast(false); scan = []; scanRun++; delete progress.scan; } });

function seg(btn) { btn.parentNode.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === btn); b.setAttribute('aria-pressed', b === btn); }); }
const segVal = id => document.querySelector(`#${id} .on`)?.dataset.v;
const segHTML = (id, options, current, cls = '') => `<div class="seg ${cls}" id="${id}">${options.map(([v, label]) =>
  `<button type="button" data-v="${v}" class="${String(v) === String(current) ? 'on' : ''}" aria-pressed="${String(v) === String(current)}" onclick="seg(this)">${label}</button>`).join('')}</div>`;

// Häkchen in Listen umschalten (Zeile wird ausgegraut)
function tick(btn) {
  const on = btn.classList.toggle('on');
  btn.setAttribute('aria-pressed', on);
  btn.textContent = on ? '✓' : '';
  btn.closest('.row').classList.toggle('off', !on);
}

const PRIVACY = 'Für Rezeptvorschläge, Anpassungen und die Foto-Erkennung werden Vorrat, Wünsche, Allergien, Unverträglichkeiten und Fotos an die KI von Google übermittelt – nur, wenn du die jeweilige Funktion selbst auslöst. Alle anderen Daten bleiben in diesem Browser.';
const SERVING_OPTIONS = [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6+']];
const LEGAL_LINKS = '<a href="datenschutz.html">Datenschutz</a> · <a href="impressum.html">Impressum</a>';

function openOnboarding() {
  const p = state.profile;
  openSheet(`
    <div class="sh"><span>Einrichtung</span></div>
    <div class="sb">
      <h2 class="t2">Willkommen bei Klara</h2>
      <p class="sub">Klara schlägt dir Rezepte aus deinem Vorrat vor, damit weniger Lebensmittel weggeworfen werden. Beantworte dazu bitte drei kurze Fragen.</p>
      <p class="group-label">Wie ernährst du dich?</p>
      ${segHTML('ob-diet', DIETS.map(d => [d, DIET_LABEL[d]]), p.diet)}
      <p class="group-label">Für wie viele Personen kochst du meistens?</p>
      ${segHTML('ob-servings', SERVING_OPTIONS, p.servings)}
      <p class="group-label">Hast du Allergien oder Unverträglichkeiten?</p>
      <div class="chips" id="ob-allergies">${Object.entries(ALLERGIES).map(([k, v]) =>
        `<button type="button" class="chip ${p.allergies.includes(k) ? 'on' : ''}" data-v="${k}" aria-pressed="${p.allergies.includes(k)}" onclick="this.setAttribute('aria-pressed', this.classList.toggle('on'))">${v.label}</button>`).join('')}</div>
      <p class="note">${PRIVACY}</p>
      <p class="hint">Mit „Weiter“ willigst du ein, dass diese Angaben für die KI-Funktionen an Google übermittelt werden. Weitere Informationen findest du in der <a href="datenschutz.html">Datenschutzerklärung</a>.</p>
      <button class="btn lg block" style="margin-top:28px" onclick="finishOnboarding()">Weiter</button>
      <div class="center"><button class="btn plain" onclick="openConnect()">Mit einem anderen Gerät verbinden</button></div>
    </div>`);
}

function finishOnboarding() {
  state.profile.diet = segVal('ob-diet');
  state.profile.servings = +segVal('ob-servings') || 2;
  state.profile.allergies = [...document.querySelectorAll('#ob-allergies .on')].map(b => b.dataset.v);
  state.onboarded = true;
  if (state.fridge.length) { save(); render(); openFocus(); return; }
  save(); // Vorrat noch leer: erst Lebensmittel eintragen, der Tagesfokus kommt beim nächsten Laden
  closeSheet(); go('heute');
}

function openFocus() {
  const f = state.focus;
  openSheet(`
    <div class="sh"><span>Tagesauswahl</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">Was kochst du heute?</h2>
      <p class="sub">Klara wählt die Rezepte passend zu deinen Angaben aus.</p>
      <p class="group-label">Einkaufen</p>${segHTML('q-shop', [['home', 'Ohne Einkauf'], ['shop', 'Mit Einkauf']], f.shop)}
      <p class="group-label">Zeit</p>${segHTML('q-time', [[15, '15 Min.'], [30, '30 Min.'], [45, '45+ Min.']], f.time)}
      <p class="group-label">Geschmack</p>${segHTML('q-mood', Object.entries(MOODS), f.mood)}
      <button class="btn lg block" style="margin-top:32px" onclick="saveFocus()">Rezepte anzeigen</button>
    </div>`);
}

function saveFocus() {
  state.focus = { shop: segVal('q-shop'), time: +segVal('q-time'), mood: segVal('q-mood'), date: todayISO() };
  save(); closeSheet(); go('heute');
}

// Portionen im offenen Rezept ändern – Scroll-Position bleibt
function setServings(id, n) {
  const top = sheet.scrollTop;
  openRecipe(id, Math.min(12, Math.max(1, n)));
  sheet.scrollTop = top;
}

function openItem(id) {
  const i = state.fridge.find(x => x.id === id);
  if (!i) return;
  const est = lookupShelf(i.name).days;
  openSheet(`
    <div class="sh"><button class="btn plain" onclick="closeSheet()">Abbrechen</button><span>${esc(i.icon)} ${esc(i.name)}</span>
      <button class="btn plain" onclick="saveItem('${i.id}', $('item-form'))">Fertig</button></div>
    <div class="sb">
      <form id="item-form" onsubmit="event.preventDefault();saveItem('${i.id}', this)">
        <p class="group-label">Name</p>
        <input class="field" name="n" value="${esc(i.name)}" autocomplete="off">
        <p class="group-label">Menge</p>
        <input class="field" name="a" value="${esc(i.amount)}" placeholder="z. B. 200 g, 6 Stück, 1 l" autocomplete="off">
        <p class="group-label">Haltbar bis</p>
        <input class="field" name="d" type="date" value="${i.expires}">
        <div class="chips mt-s">
          ${[[1, '1 Tag'], [3, '3 Tage'], [7, '1 Woche'], [30, '1 Monat']].map(([d, l]) => `<button type="button" class="chip" onclick="setItemDate(${d})">${l}</button>`).join('')}
          <button type="button" class="chip" onclick="setItemDate(${est}, true)">Schätzen</button>
        </div>
        <p class="hint" id="item-hint">${i.manual ? 'Von dir festgelegt oder von der Verpackung gelesen.'
          : `Geschätzt: ${esc(i.name)} – üblicherweise ca. ${est} Tage haltbar. Steht ein Mindesthaltbarkeitsdatum auf der Verpackung, trage es hier ein.`}</p>
        <button class="btn lg block" style="margin-top:24px">Speichern</button>
      </form>
      <p class="group-label">Nicht mehr vorhanden?</p>
      <div class="row-form">
        <button class="btn lg secondary" style="flex:1" onclick="finishItem('${i.id}', 'verwertet')">Verbraucht</button>
        <button class="btn lg secondary danger" style="flex:1" onclick="finishItem('${i.id}', 'weggeworfen')">Weggeworfen</button>
      </div>
      <p class="hint">Beide Angaben fließen in deine Bilanz im Profil ein.</p>
    </div>`);
}

// servings: für wie viele gekocht wird – Standard aus dem Profil, im Rezept mit −/+ änderbar
function openRecipe(id, servings = state.profile.servings) {
  const r = findRecipe(id);
  if (!r) return;
  ui.servings = servings; ui.recipe = r;
  const a = analyze(r, servings);
  const f = servings / servingsOf(r);
  const conflicts = conflictsOf(r);
  const meta = [DIET_LABEL[recipeDiet(r)], `${r.time} Min.`, r.kcal && `${r.kcal} kcal`, r.price].filter(Boolean).join(' · ');
  openSheet(`
    <div class="sh">
      <button class="btn plain" onclick="toggleSave('${r.id}', this)">${isSaved(r) ? '♥ Gemerkt' : '♡ Merken'}</button>
      <button class="btn plain" onclick="closeSheet()">Fertig</button>
    </div>
    <div class="sb">
      <div class="thumb big" data-thumb="${r.id}">${thumbHTML(r)}</div>
      <p class="eyebrow">${esc(meta)}</p>
      <h2 class="t2">${esc(r.title)}</h2>
      ${r.desc ? `<p class="sub">${esc(r.desc)}</p>` : ''}
      ${conflicts.length ? `<p class="note warn-card" role="alert">Enthält vermutlich <b>${conflicts.join(', ')}</b> und passt daher nicht zu deinem Profil.</p>` : ''}
      ${r.why ? `<p class="note">${esc(r.why)}</p>` : ''}

      <div class="portions card">
        <div class="grow"><div class="t">Portionen</div><div class="s">${servings === state.profile.servings ? 'Wie in deinem Profil' : `Profil: ${state.profile.servings}`}</div></div>
        <div class="stepper">
          <button onclick="setServings('${r.id}', ${servings - 1})" ${servings <= 1 ? 'disabled' : ''} aria-label="Eine Portion weniger">−</button>
          <span class="count" aria-live="polite">${servings}</span>
          <button onclick="setServings('${r.id}', ${servings + 1})" ${servings >= 12 ? 'disabled' : ''} aria-label="Eine Portion mehr">+</button>
        </div>
      </div>

      <p class="group-label">Mit KI anpassen</p>
      <form class="row-form" onsubmit="event.preventDefault();adaptRecipe('${r.id}', this.n.value)">
        <input class="field" name="n" placeholder="z. B. ohne Feta, mit Reis statt Nudeln" autocomplete="off">
        <button class="btn lg secondary" id="adapt-btn" ${ui.adapting ? 'disabled' : ''}>Anpassen</button>
      </form>
      <div class="chips mt-s">${['Vegan', 'Günstiger', 'Schneller', 'Mit vorhandenen Zutaten'].map(w =>
        `<button class="chip" onclick="adaptRecipe('${r.id}', '${w}')">${w}</button>`).join('')}</div>
      <div class="mt-s" id="adapt-progress">${ui.adapting === r.id ? progressBox('adapt', 'Rezept wird angepasst') : ''}</div>

      ${a.missing.length ? `
        <p class="group-label">Fehlende Zutaten</p>
        <div class="list">${a.missing.map(m => `<div class="row"><span class="grow t">${esc(m.name)}</span><span class="s">${esc(m.amount)}</span></div>`).join('')}</div>
        <button class="btn lg block mt" onclick="addMissing('${r.id}')">Zur Einkaufsliste hinzufügen</button>` : ''}
      <p class="group-label">Zutaten für ${servings} ${servings === 1 ? 'Person' : 'Personen'}</p>
      <div class="list">${r.ing.map(([n, amt]) => `<div class="row"><span class="grow t">${esc(n)}</span><span class="s">${esc(scaleAmount(amt, f))}</span></div>`).join('')}</div>
      <p class="group-label">Zubereitung</p>
      <ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>

      <p class="group-label">Rezept bewerten</p>
      <div class="card pad">
        ${segHTML('fb-rating', Object.entries(RATING), 4, 'emoji')}
        <div class="mt-s">${segHTML('fb-effort', [['too_much', 'Zu aufwendig'], ['ok', 'Genau richtig'], ['too_simple', 'Zu einfach']], 'ok')}</div>
        ${a.used.length ? `
          <p class="group-label" style="margin-top:20px">Verbrauchte Zutaten</p>
          <div class="list" id="fb-used">${a.used.map(({ item: i, need }) => {
            const c = consume(i, need);
            // Mit Mengen wird abgezogen; ohne Menge: Frisches ist meist leer, Haltbares bleibt
            const on = c ? true : daysLeft(i) <= 7;
            const info = c ? (c.rest ? `−${need} · Rest: ${c.rest}` : 'Wird vollständig verbraucht') : (on ? 'Wird aus dem Vorrat entfernt' : 'Bleibt im Vorrat');
            return `
            <div class="row ${on ? '' : 'off'}"><button class="check ${on ? 'on' : ''}" data-id="${i.id}" onclick="tick(this)" aria-label="${esc(i.name)} verbraucht" aria-pressed="${on}">${on ? '✓' : ''}</button>
            <span class="icon">${esc(i.icon)}</span><div class="grow"><div class="t">${esc(i.name)}</div><div class="s">${esc(info)}</div></div>
            ${daysLeft(i) <= 3 ? '<span class="badge ok">Gerettet</span>' : ''}</div>`; }).join('')}</div>` : ''}
        <button class="btn lg block mt" onclick="saveFeedback('${r.id}')">Speichern</button>
      </div>
    </div>`);
}

/* =========================================================
   9. Ansichten
   ========================================================= */
// Bild eines Rezepts: KI-Bild (falls erzeugt), sonst passendes Foto, sonst Emoji. Ziffern am Anfang = altes Unsplash-Foto aus früheren Versionen
function thumbHTML(r) {
  const src = imgCache[r.id] || (r.img ? IMG(/^\d/.test(r.img) ? `${photoKey(r)}-1` : r.img) : '');
  return `${MOOD_ICON[r.mood] || '🍽️'}${src ? `<img src="${src}" alt="${esc(r.title)}" loading="lazy" onerror="this.parentNode.querySelector('.photo-note')?.remove();this.remove()">` : ''}${imgCache[r.id] ? '<span class="ai-tag">KI-Bild</span>' : src ? '<span class="photo-note">Beispielfoto – kann vom Rezept abweichen</span>' : ''}`;
}

function recipeCard({ r, a }) {
  const label = a.rescue.length ? `Rettet ${a.rescue.join(', ')}` : isSaved(r) ? '♥ Gemerkt' : r.ai ? 'KI-Vorschlag' : isFavorite(r) ? 'Favorit' : MOODS[r.mood];
  const need = a.missing.length ? `${a.missing.length} ${a.missing.length === 1 ? 'Zutat fehlt' : 'Zutaten fehlen'}` : 'Alles vorhanden';
  return `
    <button class="card recipe" onclick="openRecipe('${r.id}')">
      <div class="thumb" data-thumb="${r.id}">${thumbHTML(r)}</div>
      <div class="b">
        <p class="eyebrow ${a.rescue.length ? 'warn' : ''}">${esc(label)}</p>
        <h3>${esc(r.title)}</h3>
        <p class="meta">${r.time} Min. · ${need}</p>
      </div>
    </button>`;
}

const section = (title, sub, body, action = '') => `
  <section class="sec">
    <div class="sec-h"><div><h2 class="st">${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${action}</div>
    ${body}
  </section>`;
const grid = items => `<div class="grid">${items.map(recipeCard).join('')}</div>`;

// Stufe 1 der Wunsch-Suche: sofort passende eigene Rezepte zeigen (ohne KI)
function renderWishMatches() {
  const el = $('wish-matches');
  if (!el) return;
  const wish = state.ai.wish.trim();
  const words = lc(wish).split(/[\s,]+/).filter(w => w.length > 2);
  if (!words.length) { el.innerHTML = ''; return; }
  const hits = rank(pool().filter(r => {
    const text = lc([r.title, r.desc, MOODS[r.mood], ...r.ing.map(i => i[0])].join(' '));
    return words.some(w => text.includes(w));
  })).slice(0, 3);
  el.innerHTML = hits.length
    ? `<p class="group-label">Vorhandene Rezepte</p>${grid(hits)}<p class="hint" style="margin-top:12px">Mit „Vorschlagen“ erstellt die KI weitere Rezepte.</p>`
    : `<p class="hint" style="margin-top:14px">Keine vorhandenen Rezepte zu „${esc(wish)}“. Mit „Vorschlagen“ erstellt die KI neue.</p>`;
}

/* ---------- Als Datei geöffnet (z. B. per WhatsApp verschickt) ----------
   Ohne Speicher geht beim Schließen alles verloren – darauf deutlich hinweisen.
   Mit Speicher: einmal erklären, wie man Daten in eine neue Version mitnimmt. */
function fileNotice() {
  if (!STORAGE_OK) return `
    <section class="sec card pad notice warn-card" role="alert">
      <p class="eyebrow warn">Speichern nicht möglich</p>
      <p class="sub">Diese Vorschau kann keine Daten speichern. Deine Eingaben gehen beim Schließen verloren.
        Öffne die Datei stattdessen direkt im Browser (<b>Android:</b> „Öffnen mit“ → Chrome).</p>
    </section>`;
  if (!IS_FILE || state.fileHintSeen) return '';
  return `
    <section class="sec card pad notice">
      <p class="eyebrow">Klara als Datei</p>
      <p class="sub">Deine Daten bleiben in diesem Browser. Wenn du eine <b>neue Version</b> der Datei erhältst,
        erstelle vorher unter Profil → Backup ein Backup und stelle es in der neuen Version wieder her.</p>
      <button class="btn plain mt-s" onclick="state.fileHintSeen = true; save(); render()">Verstanden</button>
    </section>`;
}

/* ---------- Erinnerungen (nur in der App) ----------
   Beim Öffnen zeigt "Heute" oben, was heute/morgen abläuft oder schon abgelaufen ist.
   "Später" blendet die Karte bis morgen aus – außer es kommt etwas Neues dazu. */
const urgentItems = () => state.fridge.filter(i => daysLeft(i) <= 1).sort(byDays);

function reminderCard() {
  const items = urgentItems();
  const key = items.map(i => i.id).join();
  if (!items.length || (state.reminder?.date === todayISO() && state.reminder?.key === key)) return '';
  const expired = items.filter(i => daysLeft(i) < 0), fresh = items.filter(i => daysLeft(i) >= 0);
  return `
    <section class="sec card reminder" role="status">
      <div class="pad">
        <p class="eyebrow warn">Erinnerung</p>
        <h2 class="st">${fresh.length === 1 ? `Bald verbrauchen: ${esc(fresh[0].name)}` : fresh.length ? `${fresh.length} Lebensmittel laufen bald ab` : 'Abgelaufene Lebensmittel'}</h2>
        <p class="sub">${fresh.length ? 'Plane heute ein passendes Rezept ein, damit nichts weggeworfen werden muss.' : 'Gib an, ob du sie verbraucht oder weggeworfen hast.'}</p>
      </div>
      <div class="list">${items.map(i => { const d = daysLeft(i); return `
        <button class="row" onclick="openItem('${i.id}')">
          <span class="icon">${esc(i.icon)}</span>
          <div class="grow" style="text-align:left"><div class="t">${esc(i.name)}</div>
            <div class="s"><i class="dot" style="background:${dotColor(d)}"></i>${dayText(d)}${i.amount ? ` · ${esc(i.amount)}` : ''}</div></div>
          <span class="chev">›</span>
        </button>`; }).join('')}</div>
      <div class="pad row-form">
        ${fresh.length ? `<button class="btn lg" style="flex:1" onclick="useUp()">Passende Rezepte</button>` : ''}
        <button class="btn lg secondary" style="flex:1" onclick="dismissReminder()">Später</button>
      </div>
    </section>`;
}

// Zeigt passende eigene Rezepte zu den Zutaten, die bald ablaufen
function useUp() {
  state.ai.wish = urgentItems().filter(i => daysLeft(i) >= 0).map(i => i.name).join(' ');
  save(); render();
  $('wish-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function dismissReminder() {
  state.reminder = { date: todayISO(), key: urgentItems().map(i => i.id).join() };
  save(); render();
}

// Vorrat leer (z. B. beim ersten Start): der erste Schritt, bevor Klara Rezepte daraus machen kann
const startCard = () => `
  <section class="sec card pad">
    <h2 class="st">Was hast du zu Hause?</h2>
    <p class="sub">Dein Vorrat ist noch leer. Fotografiere deinen Kühlschrank oder gib einige Lebensmittel ein, damit Klara dir passende Rezepte vorschlagen kann.</p>
    <button class="btn lg block mt" onclick="startScan('vorrat')">${CAMERA} Vorrat scannen</button>
    <button class="btn lg secondary block mt-s" onclick="go('vorrat')">Manuell eingeben</button>
  </section>`;

function setWish(w) { state.ai.wish = w; generate(); }

function viewHeute() {
  const f = state.focus;
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend';
  const date = new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  const expiring = state.fridge.filter(i => daysLeft(i) <= 3).sort(byDays);

  const ranked = rank(pool());
  const noShop = topForMood(ranked.filter(x => !x.a.missing.length));
  const withShop = topForMood(ranked.filter(x => x.a.missing.length));
  const aiItems = state.ai.recipes.filter(allowed).map(r => ({ r, a: analyze(r) })).filter(x => fitsFocus(x.r, x.a));
  const choice = `${MOODS[f.mood]} · ${f.time >= 45 ? '45+' : f.time} Min. · ${f.shop === 'home' ? 'Ohne Einkauf' : 'Mit Einkauf'}`;
  const noMood = noShop.length && noShop[0].r.mood !== f.mood;

  const homeSec = !state.fridge.length ? '' : section('Ohne Einkauf', noMood ? `Für „${MOODS[f.mood]}“ fehlen Zutaten. Diese Rezepte kannst du sofort kochen.` : 'Alle Zutaten sind vorhanden.', noShop.length ? grid(noShop) : `
    <div class="card empty">
      <p class="t">Dein Vorrat reicht derzeit für kein Rezept.</p>
      <p class="sub">Ergänze deinen Vorrat oder plane einen Einkauf.</p>
      <div class="actions">
        <button class="btn" onclick="state.focus.shop='shop';save();render()">Mit Einkauf planen</button>
        <button class="btn secondary" onclick="go('vorrat')">Vorrat ergänzen</button>
      </div>
    </div>`);
  const shopSec = section('Mit Einkauf', state.fridge.length ? 'Für diese Rezepte fehlen noch Zutaten.' : 'Rezepte für deinen nächsten Einkauf.', withShop.length ? grid(withShop) : '<p class="sub">Keine passenden Rezepte gefunden.</p>');

  return `
    <p class="eyebrow">${date}</p>
    <h1 class="lt">${greeting}</h1>
    <button class="focus-pill" onclick="openFocus()">
      ${f.shop === 'home' ? 'Ohne Einkauf' : 'Mit Einkauf'} · ${f.time === 45 ? '45+' : f.time} Min. · ${MOODS[f.mood]}<span>Ändern</span>
    </button>
    ${fileNotice()}
    ${state.fridge.length ? reminderCard() : startCard()}

    ${expiring.length ? section('Läuft bald ab', '', `<div class="hscroll">${expiring.map(i => { const d = daysLeft(i); return `
      <button class="chip" onclick="openItem('${i.id}')"><i class="dot" style="background:${dotColor(d)}"></i>${esc(i.icon)} ${esc(i.name)}
      <span class="small">${d < 0 ? 'abgelaufen' : d === 0 ? 'heute' : d === 1 ? 'morgen' : `${d} Tage`}</span></button>`; }).join('')}</div>`,
      `<button class="btn plain" onclick="go('vorrat')">Vorrat</button>`) : ''}

    <section class="sec card pad" id="wish-section">
      <h2 class="st">Worauf hast du Lust?</h2>
      <p class="sub">Passende Rezepte erscheinen bereits während der Eingabe. Mit „Vorschlagen“ erstellt die KI neue.</p>
      <form class="row-form mt" onsubmit="event.preventDefault();generate()">
        <input class="field" placeholder="z. B. Pasta" value="${esc(state.ai.wish)}" oninput="state.ai.wish=this.value;renderWishMatches()" autocomplete="off">
        <button class="btn lg" ${ui.loading ? 'disabled' : ''}>Vorschlagen</button>
      </form>
      <div class="chips mt-s">
        ${['Pasta', 'Curry', 'Bowl', 'Ofengemüse', 'Pancakes'].map(w => `<button class="chip" onclick="setWish('${w}')" ${ui.loading ? 'disabled' : ''}>${w}</button>`).join('')}
      </div>
      ${ui.loading ? `<div class="mt">${progressBox('gen', 'Rezepte werden erstellt')}</div>` : '<div id="wish-matches"></div>'}
    </section>

    ${section('Deine KI-Vorschläge', aiItems.length ? choice : '', aiItems.length ? grid(aiItems) : `
      <div class="card empty">
        <p class="t">${choice}</p>
        <p class="sub">Für diese Auswahl gibt es noch keine Vorschläge. Die KI erstellt dir drei passende Rezepte.</p>
        <div class="actions"><button class="btn" onclick="generateForFocus()" ${ui.loading ? 'disabled' : ''}>Rezepte vorschlagen</button></div>
      </div>`, aiItems.length ? `<button class="btn plain" onclick="clearAI()">Ausblenden</button>` : '')}
    ${f.shop === 'home' ? homeSec + shopSec : shopSec + homeSec}`;
}

const RECEIPT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/></svg>';
const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';

function viewVorrat() {
  const items = [...state.fridge].sort(byDays);
  return `
    <h1 class="lt">Vorrat</h1>
    <p class="sub">${items.length} Lebensmittel · Haltbarkeit geschätzt, zum Ändern antippen</p>
    <form class="row-form mt" onsubmit="event.preventDefault();addFridge(this.n.value);this.reset()">
      <input class="field" name="n" placeholder="z. B. 200 g Feta" autocomplete="off">
      <button class="btn lg">Hinzufügen</button>
    </form>
    <button class="btn lg secondary block mt-s" onclick="startScan('vorrat')">${CAMERA} Vorrat scannen</button>
    ${items.length ? `
      <div class="list sec">${items.map(i => { const d = daysLeft(i); return `
        <div class="row">
          <span class="icon">${esc(i.icon)}</span>
          <button class="grow item-btn" onclick="openItem('${i.id}')">
            <div class="t">${esc(i.name)}</div>
            <div class="s"><i class="dot" style="background:${dotColor(d)}"></i>${dayText(d, !i.manual)}${i.amount ? ` · ${esc(i.amount)}` : ''}</div>
          </button>
          <span class="chev">›</span>
          <button class="x" onclick="removeFridge('${i.id}')" aria-label="Entfernen">×</button>
        </div>`; }).join('')}</div>
      <div class="center"><button class="btn plain danger" onclick="clearFridge()">Alle entfernen</button></div>`
    : `<div class="card empty sec"><p class="t">Dein Vorrat ist leer.</p><p class="sub">Füge Lebensmittel hinzu oder scanne deinen Vorrat.</p></div>`}`;
}

function viewEinkauf() {
  const list = state.shopping, done = list.filter(i => i.done).length;
  const groups = {};
  list.forEach(i => (groups[shopCat(i.name)] ||= []).push(i));
  const order = [...SHOP_CATS.map(c => c[0]), 'Sonstiges'].filter(c => groups[c]);

  return `
    <div class="title-row">
      <h1 class="lt">Einkaufsliste</h1>
      ${list.length ? `<button class="btn secondary" onclick="shareList()">Teilen</button>` : ''}
    </div>
    <p class="sub">${list.length ? `${list.length - done} offen · ${done} erledigt` : 'Deine Einkaufsliste ist leer.'}</p>
    <form class="row-form mt" onsubmit="event.preventDefault();addShopInput(this.n.value);this.reset()">
      <input class="field" name="n" placeholder="Artikel hinzufügen" autocomplete="off">
      <button class="btn lg">Hinzufügen</button>
    </form>
    <div class="chips mt-s">
      ${['Milch', 'Brot', 'Eier', 'Butter', 'Kaffee', 'Bananen'].map(n => `<button class="chip" onclick="addShopInput('${n}')">${n}</button>`).join('')}
    </div>
    <button class="btn lg secondary block mt" onclick="startScan('einkauf')">${CAMERA} Einkauf fotografieren</button>
    <button class="btn lg secondary block mt-s" onclick="startScan('bon')">${RECEIPT} Kassenbon scannen</button>
    <p class="hint">Fotografiere deinen Einkauf oder scanne den Kassenbon: Erkannte Lebensmittel werden in den Vorrat übernommen und hier abgehakt.</p>
    ${list.length ? `
      <div class="progress"><i style="width:${(done / list.length) * 100}%"></i></div>
      ${order.map(c => `<p class="group-label">${c}</p><div class="list">${groups[c].map(i => `
        <div class="row ${i.done ? 'done' : ''}">
          <button class="check ${i.done ? 'on' : ''}" onclick="toggleShop('${i.id}')" aria-label="${esc(i.name)} erledigt" aria-pressed="${i.done}">${i.done ? '✓' : ''}</button>
          <div class="grow"><div class="t">${esc(i.name)}</div>${i.amount || i.source ? `<div class="s">${esc([i.amount, i.source].filter(Boolean).join(' · '))}</div>` : ''}</div>
          <button class="x" onclick="removeShop('${i.id}')" aria-label="Entfernen">×</button>
        </div>`).join('')}</div>`).join('')}
      ${done ? `<div class="center"><button class="btn plain" onclick="clearDone()">Erledigte entfernen</button></div>` : ''}` : ''}`;
}

// Statistik: was gerettet, verwertet und weggeworfen wurde
function viewStats() {
  const month = todayISO().slice(0, 7);
  const list = ui.statsAll ? state.stats : state.stats.filter(s => s.date.startsWith(month));
  const sum = (arr, k) => arr.reduce((t, s) => t + s[k], 0);
  const rescued = list.filter(s => s.kind === 'gerettet');
  const used = list.filter(s => s.kind !== 'weggeworfen');
  const wasted = list.filter(s => s.kind === 'weggeworfen');
  const quote = used.length + wasted.length ? Math.round(used.length / (used.length + wasted.length) * 100) : null;
  const kg = g => g >= 1000 ? `${num(g / 1000)} kg` : `${Math.round(g)} g`;

  return section('Deine Bilanz', ui.statsAll ? 'Gesamter Zeitraum' : new Date().toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' }), `
    ${segHTML('stats-range', [[0, 'Dieser Monat'], [1, 'Insgesamt']], ui.statsAll ? 1 : 0).replace(/onclick="seg\(this\)"/g, 'onclick="ui.statsAll=!!+this.dataset.v;render()"')}
    ${list.length ? `
      <div class="stats mt">
        <div class="tile"><div class="s">Gerettet</div><div class="v green">${rescued.length}</div><div class="s">Lebensmittel kurz vor dem Ablaufdatum · ${kg(sum(rescued, 'grams'))}</div></div>
        <div class="tile"><div class="s">Gespart</div><div class="v green">${euro(sum(rescued, 'value'))}</div><div class="s">Wert der geretteten Lebensmittel</div></div>
        <div class="tile"><div class="s">Verbraucht</div><div class="v">${quote ?? '–'}${quote != null ? ' %' : ''}</div><div class="s">${used.length} von ${used.length + wasted.length} Lebensmitteln</div></div>
        <div class="tile"><div class="s">Weggeworfen</div><div class="v ${wasted.length ? 'red' : ''}">${euro(sum(wasted, 'value'))}</div><div class="s">${wasted.length ? kg(sum(wasted, 'grams')) : 'Keine Lebensmittel weggeworfen'}</div></div>
      </div>
      ${rescued.length ? `<p class="group-label">Zuletzt gerettet</p>
        <div class="list">${rescued.slice(-4).reverse().map(s => `<div class="row"><span class="icon">${lookupShelf(s.name).icon}</span>
          <div class="grow"><div class="t">${esc(s.name)}</div><div class="s">${fromISO(s.date).toLocaleDateString(LOCALE)} · ${kg(s.grams)}</div></div>
          <span class="s">${euro(s.value)}</span></div>`).join('')}</div>` : ''}
      <p class="hint">Als gerettet zählen Lebensmittel, die höchstens 3 Tage vor dem Ablaufdatum verbraucht wurden. Alle Werte sind Schätzungen auf Basis von Durchschnittspreisen.</p>`
    : `<div class="card empty mt"><p class="t">Noch keine Daten${ui.statsAll ? '' : ' in diesem Monat'}.</p>
        <p class="sub">Sobald du Lebensmittel verbrauchst, die bald ablaufen, siehst du hier, wie viel du gerettet hast.</p></div>`}`);
}

// Profil: ein Menü (Hamburger) führt zu einzelnen Bereichen, so muss man nicht durch eine lange Seite scrollen
const PROFILE_SECTIONS = [
  ['ernaehrung', 'Ernährung und Allergien'], ['einstellungen', 'Darstellung und Portionen'], ['rezepte', 'Lieblingsgerichte und Gemerktes'],
  ['vorlieben', 'Vorlieben und Verlauf'], ['bilanz', 'Bilanz'], ['sync', 'Sichern und synchronisieren'], ['ki', 'KI-Verbindung']
];

function openProfileSection(id) { ui.profSec = id; ui.profMenu = false; render(); window.scrollTo(0, 0); }
function toggleProfileMenu() { ui.profMenu = !ui.profMenu; render(); }

function viewProfil() {
  const p = state.profile, m = state.memory;
  const pct = v => { const n = Math.round((v - 1) * 100); return n === 0 ? 'neutral' : `${n > 0 ? '+' : ''}${n} %`; };
  const sec = PROFILE_SECTIONS.find(([id]) => id === ui.profSec) || PROFILE_SECTIONS[0];
  const pages = {
    ernaehrung: () => `
    <p class="group-label">Ernährung</p>
    <div class="seg" role="group" aria-label="Ernährung">${DIETS.map(d => `<button class="${p.diet === d ? 'on' : ''}" aria-pressed="${p.diet === d}" onclick="setDiet('${d}')">${DIET_LABEL[d]}</button>`).join('')}</div>

    <p class="group-label">Allergien und Unverträglichkeiten</p>
    <div class="chips">${Object.entries(ALLERGIES).map(([k, v]) => `<button class="chip ${p.allergies.includes(k) ? 'on' : ''}" aria-pressed="${p.allergies.includes(k)}" onclick="toggleIn('allergies','${k}')">${v.label}</button>`).join('')}</div>
    <p class="hint">Berücksichtigt werden die 14 Hauptallergene der EU sowie Laktose, Fruktose und Histamin. Laktosefreie Milch enthält weiterhin Milcheiweiß. Die Erkennung erfolgt nur anhand der Zutatennamen. Prüfe bei Allergien immer selbst die Zutaten und die Verpackung.</p>

    `,
    einstellungen: () => `
    <p class="group-label">Darstellung</p>
    ${segHTML('pf-theme', [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], p.theme || 'auto').replace(/onclick="seg\(this\)"/g, 'onclick="seg(this);setTheme(this.dataset.v)"')}
    <p class="hint">„Automatisch“ folgt der Einstellung deines Geräts.</p>

    <p class="group-label">Sprache</p>
    ${segHTML('pf-lang', [['auto', 'Automatisch'], ['de', 'Deutsch'], ['en', 'English']], langPref()).replace(/onclick="seg\(this\)"/g, 'onclick="seg(this);setLangPref(this.dataset.v)"')}
    <p class="hint">„Automatisch“ folgt der Sprache deines Geräts. Danach lädt Klara neu.</p>

    <p class="group-label">Standardportionen</p>
    ${segHTML('pf-servings', SERVING_OPTIONS, Math.min(6, p.servings)).replace(/onclick="seg\(this\)"/g, 'onclick="seg(this);setDefaultServings(+this.dataset.v)"')}
    <p class="hint">Rezepte zeigen die Mengen für diese Personenzahl. Im Rezept kannst du sie jederzeit ändern.</p>

    `,
    rezepte: () => `
    <p class="group-label">Lieblingsgerichte</p>
    ${p.favorites.length ? `<div class="chips">${p.favorites.map((f, i) => `<span class="chip">${esc(f)}<button onclick="removeFav(${i})" aria-label="Entfernen">×</button></span>`).join('')}</div>` : ''}
    <form class="row-form mt-s" onsubmit="event.preventDefault();addFav(this.n.value);this.reset()">
      <input class="field" name="n" placeholder="Gericht hinzufügen" autocomplete="off">
      <button class="btn lg secondary">Hinzufügen</button>
    </form>

    ${state.saved.length ? `
      <p class="group-label">Gemerkte Rezepte</p>
      <div class="list">${state.saved.map(r => `<div class="row">
        <span class="icon">${MOOD_ICON[r.mood] || '🍽️'}</span>
        <button class="grow t" style="text-align:left" onclick="openRecipe('${r.id}')">${esc(r.title)}</button>
        <button class="x" onclick="unsave('${r.id}')" aria-label="Entfernen">×</button></div>`).join('')}</div>` : ''}

    `,
    vorlieben: () => `
    <p class="group-label">Deine Vorlieben laut Bewertungen</p>
    <div class="list">
      <div class="row"><span class="grow t">Schnelle Rezepte</span><span class="s">${pct(m.effort)}</span></div>
      ${Object.entries(MOODS).map(([k, l]) => `<div class="row"><span class="grow t">${l}</span><span class="s">${pct(m.flavor[k] || 1)}</span></div>`).join('')}
    </div>
    ${state.history.length ? `
      <p class="group-label">Zuletzt gekocht</p>
      <div class="list">${state.history.slice(0, 5).map(h => `<div class="row"><span class="icon">${RATING[h.rating] || '🍽️'}</span>
        <div class="grow"><div class="t">${esc(h.title)}</div><div class="s">${esc(h.date)}</div></div></div>`).join('')}</div>` : ''}
    <div class="center"><button class="btn plain" onclick="resetMemory()">Vorlieben zurücksetzen</button></div>

    `,
    sync: () => syncSection(),
    ki: () => `
    <p class="group-label">KI-Verbindung</p>
    <div class="card pad">
      <form onsubmit="event.preventDefault();testAI(this.k.value, this.p.value)">
        <input class="field" name="k" type="password" value="${esc(state.ai.key)}" placeholder="Eigener API-Schlüssel (optional)" autocomplete="off">
        <input class="field mt-s" name="p" value="${esc(state.ai.proxy)}" placeholder="Server-Adresse (optional)" autocomplete="off">
        <button class="btn lg secondary block mt-s">Verbindung testen</button>
      </form>
      <p class="small" style="margin-top:10px">${esc(ui.aiStatus || (ownKey() ? 'Klara verwendet deinen eigenen API-Schlüssel.' : proxyUrl() ? 'Die KI ist über den Klara-Server eingerichtet. Eine Eingabe ist nicht erforderlich.' : 'Ohne eigenen API-Schlüssel ist die KI hier nicht verfügbar. Auf der Website von Klara funktioniert sie ohne Einrichtung.'))}</p>
      <div class="sec-h" style="margin:20px 0 0;align-items:center"><span class="t">KI-Bilder für Rezepte</span>
        ${segHTML('img-toggle', [[1, 'An'], [0, 'Aus']], state.ai.images ? 1 : 0).replace(/onclick="seg\(this\)"/g, 'onclick="seg(this);setImages(+this.dataset.v)"')}</div>
      <p class="small" style="margin-top:8px">${imageStatus()}</p>
    </div>
    <p class="hint">${PRIVACY} Weitere Informationen findest du in der <a href="datenschutz.html">Datenschutzerklärung</a>.</p>
    `,
    bilanz: () => viewStats()
  };
  return `
    <div class="profile-head">
      <div><h1 class="lt">Profil</h1><p class="sub">${sec[1]}</p></div>
      <div class="menu-wrap">
        <button class="menu-btn ${ui.profMenu ? 'on' : ''}" onclick="toggleProfileMenu()" aria-label="Menü" aria-expanded="${!!ui.profMenu}"><span></span><span></span><span></span></button>
        ${ui.profMenu ? `<div class="menu-pop" role="menu">${PROFILE_SECTIONS.map(([id, label]) => `<button role="menuitem" class="${id === sec[0] ? 'on' : ''}" onclick="openProfileSection('${id}')">${label}</button>`).join('')}</div>` : ''}
      </div>
    </div>
    ${ui.profMenu ? '<div class="menu-scrim" onclick="toggleProfileMenu()"></div>' : ''}
    ${pages[sec[0]]()}
    <p class="footer-links">${LEGAL_LINKS}${window.KLARA_BUILD ? ` · Version ${KLARA_BUILD}` : ''}</p>`;
}
