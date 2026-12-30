// Klara – Foto-Erkennung von Vorrat und Einkauf

/* =========================================================
   6. Foto-Erkennung
   ========================================================= */
let scan = [];          // erkannte Artikel: { name, amount, icon, days, on }
let scanMode = 'vorrat'; // 'vorrat', 'einkauf' (Foto vom Einkauf) oder 'bon' (Kassenbon)
let scanError = '';

function startScan(mode) { scanMode = mode; $('photo-input').click(); }

// Verkleinert ein Bild → { data: base64, mime }. Kann der Browser es nicht lesen (z. B. HEIC), geht das Original raus.
function compressImage(dataUrl, max = 1600, quality = 0.85) {
  return new Promise(resolve => {
    const original = () => resolve({ data: dataUrl.split(',')[1], mime: dataUrl.match(/^data:([^;,]+)/)?.[1] || 'image/jpeg' });
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // durchsichtige PNGs würden sonst schwarz
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve({ data: c.toDataURL('image/jpeg', quality).split(',')[1], mime: 'image/jpeg' });
      } catch { original(); }
    };
    img.onerror = original;
    img.src = dataUrl;
  });
}

let scanRun = 0;      // Nummer des laufenden Scans – Antworten eines abgebrochenen Scans werden verworfen
let scanImage = '';   // letztes Foto, für "Erneut versuchen"

async function scanPhoto(dataUrl) {
  const run = ++scanRun;
  scan = []; scanError = ''; scanImage = dataUrl;
  const isBon = scanMode === 'bon', isShop = scanMode !== 'vorrat';
  startProgress('scan', 35, isBon
    ? ['Kassenbon wird vorbereitet …', 'Zeilen werden gelesen …', 'Abkürzungen werden aufgelöst …', 'Haltbarkeit wird geschätzt …', 'Fast fertig …']
    : ['Foto wird vorbereitet …', 'Lebensmittel werden gesucht …', 'Verpackungen werden gelesen …', 'Haltbarkeit wird geschätzt …', 'Fast fertig …']);
  openSheet(`
    <div class="sh"><span>${isBon ? 'Kassenbon scannen' : isShop ? 'Einkauf scannen' : 'Vorrat scannen'}</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <div class="thumb big"><img src="${dataUrl}" alt="${isBon ? 'Dein Kassenbon' : 'Dein Foto'}" onerror="this.remove()"></div>
      <div id="scanning">${progressBox('scan', isBon ? 'Kassenbon wird gelesen' : 'Lebensmittel werden erkannt')}</div>
      <div id="scan-body"></div>
    </div>`);
  const prompt = isBon ? `Du siehst das Foto eines Kassenbons aus einem Supermarkt.
Lies alle Artikelzeilen und gib nur Lebensmittel und Getränke zurück.
Löse Abkürzungen zu normalen deutschen Namen auf (z. B. "BIO VOLLM 1L" wird "Vollmilch", "GURKE SNACK" wird "Snackgurken").
Ignoriere Pfand, Tüten, Rabatte, Summen, MwSt., Zahlungsangaben und alle Artikel, die keine Lebensmittel sind.
Fasse gleiche Artikel zusammen und gib die Menge an, wenn sie auf dem Bon steht (z. B. 2 x oder Gewicht in kg), sonst eine übliche Packungsgröße.
Antworte nur mit einem JSON-Array:
[{"name":"Kurzer deutscher Name","amount":"Menge, z. B. 1 l oder 500 g oder 6 Stück","icon":"ein passendes Emoji","daysRemaining":6,"bestBefore":""}]
daysRemaining = realistische Haltbarkeit ab heute in Tagen (1–365).
bestBefore bleibt leer.
Heute ist der ${todayISO()}.`
  : `Du siehst ein Foto von Lebensmitteln – z. B. einen Einkauf auf dem Tisch, einen offenen Kühlschrank oder ein Vorratsregal.
Erkenne jedes einzelne Lebensmittel, auch wenn es klein oder teilweise verdeckt ist.
Lies Aufschriften auf Verpackungen, um Produkte genau zu benennen (z. B. "Haferdrink" statt "Packung").
Nenne jedes Produkt nur einmal. Ignoriere alles, was kein Lebensmittel ist.
Antworte nur mit einem JSON-Array:
[{"name":"Kurzer deutscher Name","amount":"geschätzte Menge, z. B. 500 g oder 6 Stück","icon":"ein passendes Emoji","daysRemaining":6,"bestBefore":""}]
daysRemaining = realistische Haltbarkeit ab heute in Tagen (1–365).
bestBefore = aufgedrucktes Mindesthaltbarkeitsdatum als JJJJ-MM-TT, nur wenn es auf dem Foto lesbar ist, sonst leer.
Heute ist der ${todayISO()}.`;
  try {
    const { data, mime } = await compressImage(dataUrl);
    const list = await askAI([{ text: prompt }, { inlineData: { mimeType: mime, data } }], 0.2, out => {
      const l = Array.isArray(out) ? out : out?.items || out?.lebensmittel;
      if (!Array.isArray(l)) throw new Error('Keine Liste erhalten');
      return l;
    });
    if (run !== scanRun) return;                 // inzwischen abgebrochen oder neues Foto
    if (!list.length) throw new Error(isBon ? 'Auf dem Kassenbon wurden keine Lebensmittel erkannt.' : 'Auf dem Foto wurden keine Lebensmittel erkannt.');
    list.forEach(x => {
      if (typeof x === 'string') x = { name: x };
      if (!x) return;
      const name = cap(String(x.name || '').trim());
      if (!name || scan.some(s => lc(s.name) === lc(name))) return;
      const guess = lookupShelf(name);
      // Lesbares MHD schlägt die Schätzung
      const mhd = /^\d{4}-\d{2}-\d{2}$/.test(x.bestBefore || '') && !isNaN(fromISO(x.bestBefore)) ? Math.round((fromISO(x.bestBefore) - midnight()) / 864e5) : null;
      const read = mhd != null && mhd >= 0 && mhd <= 730;
      scan.push({ name, amount: String(x.amount || ''), icon: String(x.icon || guess.icon).slice(0, 12), manual: read,
        days: read ? mhd : Math.min(365, Math.max(1, parseInt(x.daysRemaining, 10) || guess.days)), on: true });
    });
  } catch (e) {
    if (run !== scanRun) return;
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
    ${scanError ? `<p class="note">${esc(scanError)} Du kannst die Lebensmittel auch unten manuell eintragen.</p>
      <button class="btn lg secondary block mt-s" onclick="scanPhoto(scanImage)">Erneut versuchen</button>` : ''}
    <p class="group-label" id="scan-count"></p>
    <div class="list" id="scan-list"></div>
    <form class="row-form mt" onsubmit="event.preventDefault();addScanItem(this.n.value);this.reset()">
      <input class="field" name="n" placeholder="Weiteres Lebensmittel eintragen" autocomplete="off">
      <button class="btn lg secondary">Hinzufügen</button>
    </form>
    <button class="btn lg block mt" id="scan-confirm" onclick="confirmScan()"></button>`;
  renderScan();
}

// Aktualisiert nur Liste, Zähler und Button – das Eingabefeld behält den Fokus
function renderScan() {
  if (!$('scan-list')) return;
  const n = scan.filter(x => x.on).length;
  $('scan-count').textContent = scan.length ? `${scan.length} erkannt · Falsche Treffer bitte abwählen` : 'Noch keine Lebensmittel';
  $('scan-list').hidden = !scan.length;
  $('scan-list').innerHTML = scan.map((x, i) => `
    <div class="row ${x.on ? '' : 'off'}">
      <button class="check ${x.on ? 'on' : ''}" onclick="scan[${i}].on=!scan[${i}].on;renderScan()" aria-label="${x.on ? 'Abwählen' : 'Auswählen'}">${x.on ? '✓' : ''}</button>
      <span class="icon">${esc(x.icon)}</span>
      <div class="grow">
        <input class="inline" value="${esc(x.name)}" onchange="scan[${i}].name=this.value" aria-label="Name">
        <input class="inline amount" value="${esc(x.amount)}" onchange="scan[${i}].amount=this.value.trim()" placeholder="Menge" aria-label="Menge">
      </div>
      <input class="inline days" type="number" inputmode="numeric" min="0" max="730" value="${x.days}" onchange="setScanDays(${i}, this)" aria-label="Haltbarkeit in Tagen">
      <span class="s">${x.manual ? 'Tage ✓' : 'Tage'}</span>
    </div>`).join('');
  const btn = $('scan-confirm');
  btn.disabled = !n;
  btn.textContent = n ? `${n} Lebensmittel übernehmen` : 'Keine Lebensmittel ausgewählt';
}

function setScanDays(i, input) {
  scan[i].days = Math.min(730, Math.max(0, Math.round(+input.value) || 0));
  scan[i].manual = true; // von Hand gesetzt = kein Schätzwert mehr
  renderScan();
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
  if (scanMode !== 'vorrat') {
    state.shopping.forEach(s => {
      if (!s.done && chosen.some(x => matches(s.name, x.name))) { s.done = true; ticked++; }
    });
  }
  toast(`${chosen.length} Lebensmittel in den Vorrat übernommen${ticked ? ` · ${ticked} auf der Einkaufsliste abgehakt` : ''}`);
  save(); closeSheet(); render();
}
