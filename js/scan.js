// Klara – Foto-Erkennung von Vorrat und Einkauf

/* =========================================================
   6. Foto-Erkennung
   ========================================================= */
let scan = [];          // erkannte Artikel: { name, amount, icon, days, on }
let scanMode = 'vorrat'; // 'vorrat' oder 'einkauf'
let scanError = '';

function startScan(mode) { scanMode = mode; $('photo-input').click(); }

function compressImage(dataUrl, maxWidth = 1600, quality = 0.85) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', quality).split(',')[1]);
    };
    img.onerror = () => resolve(dataUrl.split(',')[1]);
    img.src = dataUrl;
  });
}

async function scanPhoto(dataUrl) {
  scan = []; scanError = '';
  const isShop = scanMode === 'einkauf';
  startProgress('scan', 35, ['Foto wird vorbereitet …', 'Lebensmittel werden gesucht …', 'Verpackungen werden gelesen …', 'Haltbarkeit wird geschätzt …', 'Fast fertig …']);
  openSheet(`
    <div class="sh"><span>${isShop ? 'Einkauf scannen' : 'Vorrat scannen'}</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <div class="thumb big"><img src="${dataUrl}" alt=""></div>
      <div id="scanning">${progressBox('scan', 'Lebensmittel werden erkannt')}</div>
      <div id="scan-body"></div>
    </div>`);
  const prompt = `Du siehst ein Foto von Lebensmitteln – z. B. einen Einkauf auf dem Tisch, einen offenen Kühlschrank oder ein Vorratsregal.
Erkenne jedes einzelne Lebensmittel, auch wenn es klein oder teilweise verdeckt ist.
Lies Aufschriften auf Verpackungen, um Produkte genau zu benennen (z. B. "Haferdrink" statt "Packung").
Nenne jedes Produkt nur einmal. Ignoriere alles, was kein Lebensmittel ist.
Antworte nur mit einem JSON-Array:
[{"name":"Kurzer deutscher Name","amount":"geschätzte Menge, z. B. 500 g oder 6 Stück","icon":"ein passendes Emoji","daysRemaining":6,"bestBefore":""}]
daysRemaining = realistische Haltbarkeit ab heute in Tagen (1–365).
bestBefore = aufgedrucktes Mindesthaltbarkeitsdatum als JJJJ-MM-TT, nur wenn es auf dem Foto lesbar ist, sonst leer.
Heute ist der ${todayISO()}.`;
  try {
    const data = await compressImage(dataUrl);
    const out = await askAI([{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data } }], 0.2);
    const list = Array.isArray(out) ? out : out?.items;
    if (!Array.isArray(list) || !list.length) throw new Error('Auf dem Foto wurden keine Lebensmittel erkannt.');
    list.forEach(x => {
      const name = cap(String(x.name || '').trim());
      if (!name || scan.some(s => lc(s.name) === lc(name))) return;
      const guess = lookupShelf(name);
      // Lesbares MHD schlägt die Schätzung
      const mhd = /^\d{4}-\d{2}-\d{2}$/.test(x.bestBefore || '') ? Math.round((fromISO(x.bestBefore) - midnight()) / 864e5) : null;
      const read = mhd != null && mhd >= 0 && mhd <= 730;
      scan.push({ name, amount: String(x.amount || ''), icon: x.icon || guess.icon, manual: read,
        days: read ? mhd : Math.min(365, Math.max(1, parseInt(x.daysRemaining, 10) || guess.days)), on: true });
    });
  } catch (e) {
    scanError = e.message;
  }
  await finishProgress('scan', !scanError);
  $('scanning')?.remove();
  renderScanBody();
}

// Gerüst: Liste, Eingabeleiste und Übernehmen-Button (wird einmal gebaut)
function renderScanBody() {
  if (!$('scan-body')) return; // Sheet wurde inzwischen geschlossen
  $('scan-body').innerHTML = `
    ${scanError ? `<p class="note">Die KI konnte das Foto nicht auswerten (${esc(scanError)}). Trag die Artikel einfach unten ein.</p>` : ''}
    <p class="group-label" id="scan-count"></p>
    <div class="list" id="scan-list"></div>
    <form class="row-form mt" onsubmit="event.preventDefault();addScanItem(this.n.value);this.reset()">
      <input class="field" name="n" placeholder="Nicht erkannt? Hier eintragen" autocomplete="off">
      <button class="btn lg secondary">Hinzufügen</button>
    </form>
    <button class="btn lg block mt" id="scan-confirm" onclick="confirmScan()"></button>`;
  renderScan();
}

// Aktualisiert nur Liste, Zähler und Button – das Eingabefeld behält den Fokus
function renderScan() {
  if (!$('scan-list')) return;
  const n = scan.filter(x => x.on).length;
  $('scan-count').textContent = scan.length ? `${scan.length} erkannt – falsch Erkanntes abhaken` : 'Noch keine Artikel';
  $('scan-list').hidden = !scan.length;
  $('scan-list').innerHTML = scan.map((x, i) => `
    <div class="row ${x.on ? '' : 'off'}">
      <button class="check ${x.on ? 'on' : ''}" onclick="scan[${i}].on=!scan[${i}].on;renderScan()" aria-label="${x.on ? 'Abwählen' : 'Auswählen'}">${x.on ? '✓' : ''}</button>
      <span class="icon">${esc(x.icon)}</span>
      <input class="inline grow" value="${esc(x.name)}" onchange="scan[${i}].name=this.value" aria-label="Name">
      <input class="inline days" type="number" min="1" max="365" value="${x.days}" onchange="scan[${i}].days=Math.max(1,+this.value||1)" aria-label="Haltbarkeit in Tagen">
      <span class="s">${x.manual ? 'Tage (MHD)' : 'Tage'}</span>
    </div>`).join('');
  const btn = $('scan-confirm');
  btn.disabled = !n;
  btn.textContent = n ? `${n} Artikel in den Vorrat übernehmen` : 'Nichts ausgewählt';
}

function addScanItem(text) {
  const { name: raw, amount } = parseAmount(text);
  const name = cap(raw);
  if (!name) return;
  const existing = scan.find(x => lc(x.name) === lc(name));
  if (existing) existing.on = true;
  else { const guess = lookupShelf(name); scan.push({ name, amount, icon: guess.icon, days: guess.days, on: true }); }
  renderScan();
}

function confirmScan() {
  const chosen = scan.filter(x => x.on && x.name.trim());
  chosen.forEach(x => addFridgeItem(x.name, x.days, x.icon, x.amount, !!x.manual));
  let ticked = 0;
  if (scanMode === 'einkauf') {
    state.shopping.forEach(s => {
      if (!s.done && chosen.some(x => matches(s.name, x.name))) { s.done = true; ticked++; }
    });
  }
  toast(`${chosen.length} in den Vorrat übernommen${ticked ? ` · ${ticked} auf der Einkaufsliste abgehakt` : ''}`);
  save(); closeSheet(); render();
}
