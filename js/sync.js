// Klara – Sichern & Synchronisieren
//
// Synchronisierung ohne Konto: Ein zufälliger Sync-Code verbindet die Geräte.
// Aus dem Code werden zwei Dinge abgeleitet:
//   • eine ID (SHA-256), unter der der Server den Stand ablegt
//   • ein AES-Schlüssel (PBKDF2), mit dem der Browser alles vorher verschlüsselt
// Der Server (server/worker.js) bekommt also nur Zeichensalat – mitlesen kann nur, wer den Code hat.
// Bei Konflikten gewinnt der zuletzt geänderte Stand.

const SYNC_KEY = 'klara_sync';                    // { code, last } – bleibt nur auf diesem Gerät
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // ohne 0/O und 1/I/L, damit man nichts verwechselt
const syncCfg = () => JSON.parse(localStorage.getItem(SYNC_KEY) || '{}');
const setSyncCfg = cfg => cfg ? localStorage.setItem(SYNC_KEY, JSON.stringify(cfg)) : localStorage.removeItem(SYNC_KEY);
const syncServer = () => proxyUrl();

function newSyncCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map(b => CODE_CHARS[b % 32]).join('').match(/.{4}/g).join('-'); // 16 Zeichen = 80 Bit Zufall
}
const cleanCode = code => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
const formatCode = code => cleanCode(code).match(/.{1,4}/g)?.join('-') || '';

// Stück für Stück: Alles auf einmal würde bei großen Datenständen den Browser überfordern
const toB64 = buf => { let s = ''; new Uint8Array(buf).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let keyCache = null;
async function syncKeys(code) {
  if (!CRYPTO_OK) throw new Error(NO_CRYPTO);
  code = cleanCode(code);
  if (keyCache?.code === code) return keyCache;
  const enc = new TextEncoder();
  const hash = await crypto.subtle.digest('SHA-256', enc.encode('klara-sync-id:' + code));
  const id = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode('klara-sync-key'), iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return (keyCache = { code, id, key });
}

// Was synchronisiert wird: alles außer dem eigenen API-Schlüssel
function syncPayload() {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.ai.key;
  return copy;
}

// Übernimmt einen Stand von außen (Server oder Backup), ohne den eigenen Schlüssel zu verlieren
function applyState(remote) {
  const { key, proxy } = state.ai;
  state = normalize(remote);
  state.ai.key = key || state.ai.key || '';
  state.ai.proxy = proxy || state.ai.proxy || '';
  store();          // direkt speichern: kein neuer Zeitstempel, kein Hin und Her
  softRender();
}

function setSyncStatus(text) {
  ui.syncStatus = text;
  const el = $('sync-status');
  if (el) el.textContent = text;
}

// Der Browser meldet Netzfehler nur auf Englisch ("Failed to fetch", "Load failed")
const syncError = e => e instanceof TypeError ? 'Server nicht erreichbar' : e.message;
const timeText = ts => new Date(ts).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

async function pushSync() {
  const cfg = syncCfg();
  if (!cfg.code || !syncServer()) return;
  if (!navigator.onLine) return setSyncStatus('Offline – wird nachgeholt, sobald du online bist');
  try {
    const { id, key } = await syncKeys(cfg.code);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const updated = state.updated ||= Date.now(); // zusammen mit dem Inhalt festhalten – sonst trüge ein alter Stand die neue Zeit
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(syncPayload())));
    const res = await fetch(`${syncServer()}/sync/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ iv: toB64(iv), data: toB64(data), updated })
    });
    if (res.status === 409) return pullSync(); // anderes Gerät war schneller → dessen Stand holen
    if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error?.message || `HTTP ${res.status}`);
    setSyncCfg({ ...cfg, last: Date.now() });
    setSyncStatus(`Synchronisiert · ${timeText(Date.now())}`);
  } catch (e) {
    setSyncStatus(`Nicht synchronisiert: ${syncError(e)}`);
  }
}

// Holt den Stand vom Server. force = auf jeden Fall übernehmen (beim Verbinden eines neuen Geräts)
async function pullSync(force = false) {
  const cfg = syncCfg();
  if (!cfg.code || !syncServer() || !navigator.onLine) return 'offline';
  try {
    const { id, key } = await syncKeys(cfg.code);
    const res = await fetch(`${syncServer()}/sync/${id}`);
    if (res.status === 404) return 'leer';
    if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error?.message || `HTTP ${res.status}`);
    const box = await res.json();
    if (force || box.updated > (state.updated || 0)) {
      let remote;
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.data));
        remote = JSON.parse(new TextDecoder().decode(plain));
      } catch { throw new Error('Daten ließen sich nicht entschlüsseln – stimmt der Code?'); }
      if (!force && (state.updated || 0) >= box.updated) return 'ok'; // währenddessen hier etwas geändert → wird gleich hochgeladen
      remote.updated = box.updated;
      applyState(remote);
    } else if (box.updated < (state.updated || 0)) {
      await pushSync(); // hier ist der neuere Stand
      return ui.syncStatus.startsWith('Nicht') ? 'fehler' : 'ok';
    }
    setSyncCfg({ ...syncCfg(), last: Date.now() });
    setSyncStatus(`Synchronisiert · ${timeText(Date.now())}`);
    return 'ok';
  } catch (e) {
    setSyncStatus(`Nicht synchronisiert: ${syncError(e)}`);
    return 'fehler';
  }
}

// Änderungen kurz sammeln und dann gemeinsam hochladen
let pushTimer;
function schedulePush() {
  if (!syncCfg().code) return;
  clearTimeout(pushTimer);
  setSyncStatus('Änderungen werden synchronisiert …');
  pushTimer = setTimeout(pushSync, 1500);
}

/* ---------- Bedienung im Profil ---------- */
const NO_CRYPTO = 'Synchronisierung geht nur, wenn Klara über eine Web-Adresse (https) geöffnet wird';

async function setupSync() {
  if (!CRYPTO_OK) return toast(NO_CRYPTO);
  if (!syncServer()) return toast('Trag zuerst einen Server ein (Profil → KI-Verbindung)');
  setSyncCfg({ code: newSyncCode() });
  setSyncStatus('Wird eingerichtet …');
  render();
  await pushSync();
  render();
  if (ui.syncStatus.startsWith('Nicht')) { setSyncCfg(null); render(); return toast(ui.syncStatus); }
  openSyncDone(); // gleich zeigen, wie das zweite Gerät verbunden wird
}

async function connectSync(code, server) {
  if (!CRYPTO_OK) return toast(NO_CRYPTO);
  code = cleanCode(code);
  if (code.length !== 16) return toast('Der Code hat 16 Zeichen, z. B. ABCD-EFGH-JKLM-NPQR');
  if (server) { state.ai.proxy = server.replace(/\/+$/, ''); store(); }
  if (!syncServer()) return toast('Trag zuerst einen Server ein (Profil → KI-Verbindung)');
  const before = syncCfg();
  setSyncCfg({ code: formatCode(code) });
  setSyncStatus('Verbinde …');
  const result = await pullSync(true);
  if (result !== 'ok') {
    setSyncCfg(before.code ? before : null);
    render();
    return toast(result === 'leer' ? 'Zu diesem Code gibt es noch keine Daten' : ui.syncStatus);
  }
  state.onboarded = true; // Profil kommt ja vom anderen Gerät
  store();
  if (sheet.open) closeSheet();
  go('heute');
  toast('Verbunden – deine Daten sind da');
}

function disconnectSync() {
  if (!confirm('Synchronisierung auf diesem Gerät beenden? Deine Daten bleiben hier und auf den anderen Geräten erhalten.')) return;
  setSyncCfg(null); ui.syncStatus = ''; render();
}

const syncLink = () => `${location.origin}${location.pathname}#sync=${cleanCode(syncCfg().code)}&server=${encodeURIComponent(syncServer())}`;

async function shareSync() {
  // Der Code steht hinter dem #: Dieser Teil der Adresse wird nie an einen Server geschickt
  const text = `Mein Klara-Sync-Link – nicht weitergeben, er öffnet deine Daten:\n${syncLink()}`;
  if (navigator.share) { navigator.share({ title: 'Klara verbinden', text }).catch(() => {}); return; }
  toast(await copyText(syncLink()) ? 'Link kopiert – auf dem anderen Gerät öffnen' : 'Kopieren wird hier nicht unterstützt');
}

// Öffnet jemand einen Sync-Link, wird vorher gefragt – die Daten auf diesem Gerät werden ersetzt
let pendingLink = null;
function checkSyncLink() {
  const params = new URLSearchParams(location.hash.slice(1));
  const code = params.get('sync');
  if (!code) return false;
  history.replaceState(null, '', location.pathname); // Code aus der Adresszeile entfernen
  pendingLink = { code: cleanCode(code), server: params.get('server') || '' };
  openConnect(pendingLink);
  return true;
}

// Dialog "Gerät verbinden" – per Link (Code schon da) oder von Hand beim ersten Start
function openConnect(link = null) {
  const server = link?.server || syncServer();
  openSheet(`
    <div class="sh"><span>Gerät verbinden</span><button class="btn plain" onclick="${state.onboarded ? 'closeSheet()' : 'openOnboarding()'}">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">Mit deinem anderen Gerät verbinden</h2>
      <p class="sub">Vorrat, Einkaufsliste, Profil und Bilanz werden ab jetzt zwischen deinen Geräten abgeglichen.</p>
      <form onsubmit="event.preventDefault();connectSync(this.c.value, this.s.value.trim())">
        <p class="group-label">Sync-Code</p>
        <input class="field" name="c" value="${link ? esc(formatCode(link.code)) : ''}" placeholder="ABCD-EFGH-JKLM-NPQR" autocomplete="off" autocapitalize="characters">
        <p class="group-label">Server</p>
        <input class="field" name="s" value="${esc(server)}" placeholder="https://klara.deinname.workers.dev" autocomplete="off">
        <p class="note">Was auf diesem Gerät schon eingetragen ist, wird durch den Stand deines anderen Geräts ersetzt.</p>
        <button class="btn lg block" style="margin-top:28px">Verbinden</button>
      </form>
    </div>`);
}

/* ---------- Anleitungen ---------- */
const steps = list => `<ol class="steps">${list.map(s => `<li><span>${s}</span></li>`).join('')}</ol>`;
const facts = list => `<div class="list">${list.map(([icon, title, text]) => `
  <div class="row"><span class="icon">${icon}</span><div class="grow"><div class="t">${title}</div><div class="s">${text}</div></div></div>`).join('')}</div>`;

// Vor dem Einrichten: was passiert, was man wissen sollte
function openSyncGuide() {
  if (!syncServer()) return toast('Trag zuerst einen Server ein (Profil → KI-Verbindung)');
  openSheet(`
    <div class="sh"><span>Synchronisierung</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">Klara auf all deinen Geräten</h2>
      <p class="sub">Einmal einrichten – danach gleicht Klara Vorrat, Einkaufsliste, Profil und Bilanz automatisch ab.</p>
      <p class="group-label">So funktioniert's</p>
      ${steps([
        'Tippe unten auf <b>„Jetzt einrichten“</b>. Klara erstellt deinen persönlichen Sync-Code.',
        'Schick dir den Code oder Link aufs zweite Gerät – z. B. per AirDrop, Nachricht an dich selbst oder E-Mail.',
        'Auf dem zweiten Gerät: Link öffnen oder in Klara unter <b>Profil → Sichern & Synchronisieren</b> den Code eingeben und <b>„Verbinden“</b> tippen.',
        'Fertig. Änderungen erscheinen ab jetzt auf allen Geräten – meist innerhalb einer Minute.'
      ])}
      <p class="group-label">Gut zu wissen</p>
      ${facts([
        ['🔒', 'Verschlüsselt', 'Deine Daten werden auf dem Gerät verschlüsselt. Der Server sieht nur Zeichensalat.'],
        ['🔑', 'Der Code ist dein Schlüssel', 'Wer ihn hat, sieht deine Daten. Teile ihn nur mit deinen eigenen Geräten.'],
        ['📶', 'Offline kein Problem', 'Änderungen ohne Internet werden nachgeholt, sobald du wieder online bist.'],
        ['⚖️', 'Neuer gewinnt', 'Änderst du auf zwei Geräten gleichzeitig offline, bleibt die neuere Änderung.']
      ])}
      <button class="btn lg block" style="margin-top:28px" onclick="setupSync()">Jetzt einrichten</button>
    </div>`);
}

// Nach dem Einrichten (und jederzeit über "Anleitung"): Code zeigen, zweites Gerät verbinden
function openSyncDone() {
  const cfg = syncCfg();
  if (!cfg.code) return;
  openSheet(`
    <div class="sh"><span>Synchronisierung</span><button class="btn plain" onclick="closeSheet()">Fertig</button></div>
    <div class="sb">
      <h2 class="t2">Aktiv ✓</h2>
      <p class="sub">Dieses Gerät ist eingerichtet. Jetzt noch dein zweites Gerät verbinden:</p>
      <p class="group-label">Dein Sync-Code</p>
      <div class="code">${esc(cfg.code)}</div>
      <div class="row-form mt-s">
        <button class="btn lg" style="flex:1" onclick="shareSync()">Link teilen</button>
        <button class="btn lg secondary" style="flex:1" onclick="copyText('${esc(cfg.code)}').then(ok => toast(ok ? 'Code kopiert' : 'Bitte von Hand kopieren'))">Code kopieren</button>
      </div>
      <p class="group-label">iPhone & iPad</p>
      ${steps([
        'Klara in Safari öffnen und über <b>Teilen → Zum Home-Bildschirm</b> hinzufügen.',
        'Klara <b>vom Home-Bildschirm</b> starten – beim ersten Start „Schon auf einem anderen Gerät? Verbinden“ tippen.',
        'Code eintippen oder einfügen und <b>„Verbinden“</b> tippen.'
      ])}
      <p class="hint">Wichtig: Die App auf dem Home-Bildschirm hat einen eigenen Speicher. Ein Link, der in Safari geöffnet wird, verbindet nur Safari – deshalb den Code in der App eingeben.</p>
      <p class="group-label">Laptop & Android</p>
      ${steps([
        'Den geteilten Link im Browser öffnen, in dem du Klara nutzen willst.',
        'Im Dialog <b>„Verbinden“</b> tippen – fertig.'
      ])}
      <p class="hint">Den Code findest du jederzeit wieder unter Profil → Sichern & Synchronisieren.</p>
    </div>`);
}

// Backup: erst erklären, dann speichern bzw. laden
function openBackupGuide(mode) {
  const isExport = mode === 'export';
  openSheet(`
    <div class="sh"><span>${isExport ? 'Backup speichern' : 'Backup laden'}</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">${isExport ? 'Alles in einer Datei sichern' : 'Gesicherten Stand zurückholen'}</h2>
      <p class="sub">${isExport ? 'Ein Backup ist eine Datei mit all deinen Klara-Daten. Damit kannst du nichts verlieren – auch ohne Synchronisierung.'
        : 'Lade eine Backup-Datei, um einen früheren Stand oder die Daten von einem anderen Gerät zu übernehmen.'}</p>
      <p class="group-label">So geht's</p>
      ${isExport ? steps([
        `Tippe unten auf <b>„Backup speichern“</b>. Die Datei heißt <b>klara-backup-${todayISO()}.json</b>.`,
        '<b>iPhone:</b> „In Dateien sichern“ wählen, am besten in iCloud Drive. <b>Laptop:</b> Die Datei landet im Ordner „Downloads“.',
        'Zum Wiederherstellen: <b>Profil → Backup → „Laden“</b> und die Datei auswählen – auch auf einem anderen Gerät.'
      ]) : steps([
        'Tippe unten auf <b>„Datei auswählen“</b> und wähle eine Datei <b>klara-backup-….json</b>.',
        'Klara zeigt dir, von wann das Backup ist und was drin ist. Erst nach deiner Bestätigung wird geladen.',
        'Die aktuellen Daten auf diesem Gerät werden ersetzt. Ist die Synchronisierung aktiv, bekommen auch deine anderen Geräte diesen Stand.'
      ])}
      <p class="group-label">Gut zu wissen</p>
      ${facts(isExport ? [
        ['📦', 'Was drin ist', 'Vorrat mit Mengen und Ablaufdaten, Einkaufsliste, Profil, Bilanz, Gelerntes, gemerkte Rezepte und KI-Bilder.'],
        ['🔑', 'Was nicht drin ist', 'Dein API-Schlüssel und dein Sync-Code – die bleiben auf dem Gerät.'],
        ['🎤', 'Tipp für Präsentationen', 'Bereite einen Demo-Stand vor, sichere ihn – und lade ihn vor dem Vortrag wieder.']
      ] : [
        ['⚠️', 'Aktuelle Daten werden ersetzt', 'Willst du den jetzigen Stand behalten, speichere vorher selbst ein Backup.'],
        ['🔒', 'Nicht verschlüsselt', 'Die Backup-Datei ist lesbar. Bewahre sie auf wie andere persönliche Dateien.']
      ])}
      ${isExport ? `<button class="btn lg block" style="margin-top:28px" onclick="exportBackup().then(closeSheet)">Backup speichern</button>`
        : `<button class="btn lg block" style="margin-top:28px" onclick="pickBackup()">Datei auswählen</button>
           <button class="btn lg secondary block mt-s" onclick="openBackupGuide('export')">Vorher aktuellen Stand sichern</button>`}
    </div>`);
}

/* ---------- Backup als Datei ---------- */
async function exportBackup() {
  const images = {};
  Object.entries(imgCache).forEach(([id, url]) => { if ([...state.ai.recipes, ...state.saved].some(r => r.id === id)) images[id] = url; });
  const backup = { app: 'klara', version: 1, exported: new Date().toISOString(), state: syncPayload(), images };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `klara-backup-${todayISO()}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup gespeichert');
}

function pickBackup() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  input.onchange = () => input.files[0] && importBackup(input.files[0]);
  input.click();
}

async function importBackup(file) {
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { return toast('Die Datei ist kein Klara-Backup'); }
  if (backup?.app !== 'klara' || !Array.isArray(backup.state?.fridge)) return toast('Die Datei ist kein Klara-Backup');
  const date = new Date(backup.exported).toLocaleDateString('de-DE');
  if (!confirm(`Backup vom ${date} laden?\n${backup.state.fridge.length} Lebensmittel im Vorrat, ${backup.state.stats?.length || 0} Einträge in der Bilanz.\n\nDie aktuellen Daten auf diesem Gerät werden ersetzt.`)) return;
  for (const [id, url] of Object.entries(backup.images || {})) {
    imgCache[id] = url;
    await imgStore('readwrite', store => store.put(url, id));
  }
  applyState(backup.state);
  save(); // neuer Zeitstempel → wird auch auf die anderen Geräte übertragen
  if (sheet.open) closeSheet();
  toast('Backup geladen');
}

/* ---------- Dauerhafter Speicher ----------
   Ohne diese Erlaubnis darf der Browser die Daten löschen, wenn der Speicher knapp wird.
   Safari löscht Website-Daten außerdem nach 7 Tagen ohne Besuch – außer die App liegt auf dem Home-Bildschirm. */
async function requestPersistence() {
  try { ui.persisted = await navigator.storage?.persist?.() ?? null; } catch { ui.persisted = null; }
}
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function syncSection() {
  const cfg = syncCfg(), server = syncServer();
  const storage = isInstalled() ? 'Als App installiert – Daten bleiben dauerhaft gespeichert.'
    : ui.persisted ? 'Daten sind dauerhaft in diesem Browser gespeichert.'
    : 'Tipp: Leg Klara auf den Home-Bildschirm (Teilen → Zum Home-Bildschirm). Sonst löscht Safari die Daten nach 7 Tagen ohne Besuch.';
  return `
    <p class="group-label">Sichern & Synchronisieren</p>
    <div class="card pad">
      ${cfg.code ? `
        <div class="sec-h" style="margin:0;align-items:center"><span class="t">🔄 Synchronisierung aktiv</span></div>
        <p class="small" id="sync-status">${esc(ui.syncStatus || (cfg.last ? `Synchronisiert · ${timeText(cfg.last)}` : 'Noch nicht synchronisiert'))}</p>
        <p class="group-label" style="margin-top:18px">Dein Sync-Code</p>
        <div class="code">${esc(cfg.code)}</div>
        <p class="small mt-s">Auf dem anderen Gerät den Code eingeben oder den Link öffnen – „Anleitung“ zeigt Schritt für Schritt, wie's geht. Behalte den Code für dich, er öffnet deine Daten.</p>
        <div class="row-form mt">
          <button class="btn lg" style="flex:1" onclick="shareSync()">Link teilen</button>
          <button class="btn lg secondary" style="flex:1" onclick="pullSync().then(render)">Jetzt abgleichen</button>
        </div>
        <div class="center" style="display:flex;justify-content:center;gap:24px">
          <button class="btn plain" onclick="openSyncDone()">Anleitung</button>
          <button class="btn plain danger" onclick="disconnectSync()">Auf diesem Gerät beenden</button></div>`
      : `
        <p class="t">Auf allen Geräten gleich</p>
        <p class="sub">Vorrat, Einkaufsliste, Profil und Bilanz auf Handy und Laptop abgleichen – ohne Konto. Alles wird vorher verschlüsselt, der Server kann nichts mitlesen.</p>
        ${server ? '' : '<p class="note">Als Datei geöffnet geht das nicht. Öffne dafür Klara über die Web-Adresse: <a href="https://moguenther.github.io/Technik/">moguenther.github.io/Technik</a></p>'}
        <button class="btn lg block mt" onclick="openSyncGuide()" ${server ? '' : 'disabled'}>Synchronisierung einrichten</button>
        <form class="row-form mt-s" onsubmit="event.preventDefault();connectSync(this.c.value)">
          <input class="field" name="c" placeholder="Code vom anderen Gerät" autocomplete="off" autocapitalize="characters" ${server ? '' : 'disabled'}>
          <button class="btn lg secondary" ${server ? '' : 'disabled'}>Verbinden</button>
        </form>`}
      <div class="divider"></div>
      <p class="t">Backup</p>
      <p class="small">Alle Daten als Datei sichern – z. B. vor der Präsentation oder zum Umziehen auf ein neues Gerät.</p>
      <div class="row-form mt-s">
        <button class="btn lg secondary" style="flex:1" onclick="openBackupGuide('export')">Herunterladen</button>
        <button class="btn lg secondary" style="flex:1" onclick="openBackupGuide('import')">Laden</button>
      </div>
      <p class="small" style="margin-top:12px">💾 ${storage}</p>
    </div>`;
}
