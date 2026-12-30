// Klara – Sichern & Synchronisieren
//
// Synchronisierung ohne Konto: Ein zufälliger Sync-Code verbindet die Geräte.
// Aus dem Code werden zwei Dinge abgeleitet:
//   • eine ID (SHA-256), unter der der Server den Stand ablegt
//   • ein AES-Schlüssel (PBKDF2), mit dem der Browser alles vorher verschlüsselt
// Der Server (server/worker.js) bekommt also nur Zeichensalat – mitlesen kann nur, wer den Code hat.
// Bei Konflikten gewinnt der zuletzt geänderte Stand.

const SYNC_KEY = 'klara_sync';                    // { code, last } – bleibt nur auf diesem Gerät
const RESET_KEY = 'klara_reset';                  // kurzes Signal an andere offene Tabs nach dem Löschen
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
const syncError = e => e instanceof TypeError ? 'Der Server ist nicht erreichbar.' : e.message;
const timeText = ts => new Date(ts).toLocaleString(LOCALE, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

// Wurde die Synchronisierung während des Wartens beendet, darf die alte Anfrage nichts mehr ändern
const stillSynced = cfg => syncCfg().code === cfg.code;

async function pushSync() {
  const cfg = syncCfg();
  if (!cfg.code || !syncServer()) return;
  if (!navigator.onLine) return setSyncStatus('Offline · Synchronisierung folgt, sobald du wieder online bist');
  try {
    const { id, key } = await syncKeys(cfg.code);
    if (!stillSynced(cfg)) return; // sonst ginge nach „Alle Daten löschen“ der leere Stand an die anderen Geräte
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const updated = state.updated ||= Date.now(); // zusammen mit dem Inhalt festhalten – sonst trüge ein alter Stand die neue Zeit
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(syncPayload())));
    const res = await fetch(`${syncServer()}/sync/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ iv: toB64(iv), data: toB64(data), updated })
    });
    if (!stillSynced(cfg)) return;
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
    if (!stillSynced(cfg)) return 'offline';
    if (force || box.updated > (state.updated || 0)) {
      let remote;
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.data));
        remote = JSON.parse(new TextDecoder().decode(plain));
      } catch { throw new Error('Die Daten konnten nicht entschlüsselt werden. Bitte prüfe den Sync-Code.'); }
      if (!stillSynced(cfg)) return 'offline';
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
const NO_CRYPTO = 'Die Synchronisierung ist nur auf der Website von Klara (https) verfügbar.';

async function setupSync() {
  if (!CRYPTO_OK) return toast(NO_CRYPTO);
  if (!syncServer()) return toast('Bitte trage zuerst eine Server-Adresse ein (Profil → KI-Verbindung).');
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
  if (code.length !== 16) return toast('Der Sync-Code hat 16 Zeichen, z. B. ABCD-EFGH-JKLM-NPQR.');
  if (server) { state.ai.proxy = server.replace(/\/+$/, ''); store(); }
  if (!syncServer()) return toast('Bitte trage zuerst eine Server-Adresse ein (Profil → KI-Verbindung).');
  const before = syncCfg();
  setSyncCfg({ code: formatCode(code) });
  setSyncStatus('Verbindung wird hergestellt …');
  const result = await pullSync(true);
  if (result !== 'ok') {
    setSyncCfg(before.code ? before : null);
    render();
    return toast(result === 'leer' ? 'Zu diesem Sync-Code sind keine Daten vorhanden.' : ui.syncStatus);
  }
  state.onboarded = true; // Profil kommt ja vom anderen Gerät
  store();
  if (sheet.open) closeSheet();
  go('heute');
  toast('Gerät verbunden');
}

function disconnectSync() {
  if (!confirm(tr('Synchronisierung auf diesem Gerät beenden? Deine Daten bleiben auf allen Geräten erhalten.'))) return;
  setSyncCfg(null); ui.syncStatus = ''; render();
}

const syncLink = () => `${location.origin}${location.pathname}#sync=${cleanCode(syncCfg().code)}&server=${encodeURIComponent(syncServer())}`;

async function shareSync() {
  // Der Code steht hinter dem #: Dieser Teil der Adresse wird nie an einen Server geschickt
  const text = `${tr('Klara-Sync-Link (bitte nicht weitergeben, er ermöglicht den Zugriff auf deine Daten):')}\n${syncLink()}`;
  if (navigator.share) { navigator.share({ title: tr('Klara verbinden'), text }).catch(() => {}); return; }
  toast(await copyText(syncLink()) ? 'Sync-Link kopiert' : 'Kopieren wird hier nicht unterstützt');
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
      <h2 class="t2">Mit einem anderen Gerät verbinden</h2>
      <p class="sub">Vorrat, Einkaufsliste, Profil und Bilanz werden künftig zwischen deinen Geräten synchronisiert.</p>
      <form onsubmit="event.preventDefault();connectSync(this.c.value, this.s.value.trim())">
        <p class="group-label">Sync-Code</p>
        <input class="field" name="c" value="${link ? esc(formatCode(link.code)) : ''}" placeholder="ABCD-EFGH-JKLM-NPQR" autocomplete="off" autocapitalize="characters">
        <p class="group-label">Server-Adresse</p>
        <input class="field" name="s" value="${esc(server)}" placeholder="https://klara.deinname.workers.dev" autocomplete="off">
        <p class="note">Die Daten auf diesem Gerät werden durch die Daten deines anderen Geräts ersetzt.</p>
        <button class="btn lg block" style="margin-top:28px">Verbinden</button>
      </form>
    </div>`);
}

/* ---------- Anleitungen ---------- */
const steps = list => `<ol class="steps">${list.map(s => `<li><span>${s}</span></li>`).join('')}</ol>`;
const facts = list => `<div class="list">${list.map(([title, text]) => `
  <div class="row"><div class="grow"><div class="t">${title}</div><div class="s">${text}</div></div></div>`).join('')}</div>`;

// Vor dem Einrichten: was passiert, was man wissen sollte
function openSyncGuide() {
  if (!syncServer()) return toast('Bitte trage zuerst eine Server-Adresse ein (Profil → KI-Verbindung).');
  openSheet(`
    <div class="sh"><span>Synchronisierung</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">Klara auf mehreren Geräten nutzen</h2>
      <p class="sub">Nach der Einrichtung synchronisiert Klara Vorrat, Einkaufsliste, Profil und Bilanz automatisch.</p>
      <p class="group-label">So funktioniert es</p>
      ${steps([
        'Tippe unten auf <b>„Jetzt einrichten“</b>. Klara erstellt deinen persönlichen Sync-Code.',
        'Sende den Sync-Code oder Sync-Link an dein zweites Gerät, z. B. per AirDrop oder E-Mail.',
        'Öffne auf dem zweiten Gerät den Sync-Link oder gib den Sync-Code unter <b>Profil → Sichern und synchronisieren</b> ein und tippe auf <b>„Verbinden“</b>.',
        'Änderungen erscheinen danach auf allen Geräten, meist innerhalb einer Minute.'
      ])}
      <p class="group-label">Hinweise</p>
      ${facts([
        ['Verschlüsselung', 'Deine Daten werden auf dem Gerät verschlüsselt. Der Server kann sie nicht lesen.'],
        ['Sync-Code', 'Wer den Sync-Code kennt, hat Zugriff auf deine Daten. Verwende ihn nur auf deinen eigenen Geräten.'],
        ['Offline-Nutzung', 'Änderungen ohne Internetverbindung werden synchronisiert, sobald du wieder online bist.'],
        ['Gleichzeitige Änderungen', 'Wenn du auf zwei Geräten gleichzeitig offline Änderungen vornimmst, bleibt die neuere erhalten.']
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
      <h2 class="t2">Synchronisierung aktiv</h2>
      <p class="sub">Dieses Gerät ist eingerichtet. Verbinde nun dein zweites Gerät.</p>
      <p class="group-label">Dein Sync-Code</p>
      <div class="code">${esc(cfg.code)}</div>
      <div class="row-form mt-s">
        <button class="btn lg" style="flex:1" onclick="shareSync()">Sync-Link teilen</button>
        <button class="btn lg secondary" style="flex:1" onclick="copyText('${esc(cfg.code)}').then(ok => toast(ok ? 'Sync-Code kopiert' : 'Kopieren wird hier nicht unterstützt'))">Sync-Code kopieren</button>
      </div>
      <p class="group-label">iPhone und iPad</p>
      ${steps([
        'Öffne Klara in Safari und wähle <b>Teilen → Zum Home-Bildschirm</b>.',
        'Starte Klara <b>vom Home-Bildschirm</b> und tippe beim ersten Start auf <b>„Mit einem anderen Gerät verbinden“</b>.',
        'Gib den Sync-Code ein und tippe auf <b>„Verbinden“</b>.'
      ])}
      <p class="hint">Die App auf dem Home-Bildschirm hat einen eigenen Speicher. Ein in Safari geöffneter Sync-Link verbindet nur Safari. Gib den Sync-Code deshalb in der App ein.</p>
      <p class="group-label">Laptop und Android</p>
      ${steps([
        'Öffne den Sync-Link in dem Browser, in dem du Klara nutzen möchtest.',
        'Tippe im Dialog auf <b>„Verbinden“</b>.'
      ])}
      <p class="hint">Den Sync-Code findest du jederzeit unter Profil → Sichern und synchronisieren.</p>
    </div>`);
}

// Backup: erst erklären, dann speichern bzw. laden
function openBackupGuide(mode) {
  const isExport = mode === 'export';
  openSheet(`
    <div class="sh"><span>${isExport ? 'Backup erstellen' : 'Backup wiederherstellen'}</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">${isExport ? 'Daten in einer Datei sichern' : 'Gesicherte Daten wiederherstellen'}</h2>
      <p class="sub">${isExport ? 'Ein Backup ist eine Datei mit deinen Klara-Daten. So kannst du sie auch ohne Synchronisierung wiederherstellen.'
        : 'Wähle eine Backup-Datei, um einen früheren Stand oder die Daten eines anderen Geräts zu übernehmen.'}</p>
      <p class="group-label">So funktioniert es</p>
      ${isExport ? steps([
        `Tippe unten auf <b>„Backup erstellen“</b>. Die Datei heißt <b>klara-backup-${todayISO()}.json</b>.`,
        '<b>iPhone:</b> Wähle „In Dateien sichern“, am besten in iCloud Drive. <b>Laptop:</b> Die Datei wird im Ordner „Downloads“ gespeichert.',
        'Zum Wiederherstellen wähle unter <b>Profil → Backup → „Wiederherstellen“</b> die Datei aus. Das ist auch auf einem anderen Gerät möglich.'
      ]) : steps([
        'Tippe unten auf <b>„Datei auswählen“</b> und wähle eine Datei <b>klara-backup-….json</b>.',
        'Klara zeigt dir Datum und Inhalt des Backups. Es wird erst nach deiner Bestätigung wiederhergestellt.',
        'Die aktuellen Daten auf diesem Gerät werden ersetzt. Ist die Synchronisierung aktiv, gilt dieser Stand auch für deine anderen Geräte.'
      ])}
      <p class="group-label">Hinweise</p>
      ${facts(isExport ? [
        ['Enthalten', 'Vorrat mit Mengen und Ablaufdaten, Einkaufsliste, Profil, Bilanz, Vorlieben, gemerkte Rezepte und KI-Bilder.'],
        ['Nicht enthalten', 'Dein API-Schlüssel und dein Sync-Code. Beide bleiben auf diesem Gerät.'],
        ['Aufbewahrung', 'Die Backup-Datei ist nicht verschlüsselt. Bewahre sie auf wie andere persönliche Dateien.']
      ] : [
        ['Aktuelle Daten werden ersetzt', 'Wenn du den aktuellen Stand behalten möchtest, erstelle vorher ein Backup.'],
        ['Aufbewahrung', 'Die Backup-Datei ist nicht verschlüsselt. Bewahre sie auf wie andere persönliche Dateien.']
      ])}
      ${isExport ? `<button class="btn lg block" style="margin-top:28px" onclick="exportBackup().then(closeSheet)">Backup erstellen</button>`
        : `<button class="btn lg block" style="margin-top:28px" onclick="pickBackup()">Datei auswählen</button>
           <button class="btn lg secondary block mt-s" onclick="openBackupGuide('export')">Aktuellen Stand vorher sichern</button>`}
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
  toast('Backup erstellt');
}

function pickBackup() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  input.onchange = () => input.files[0] && importBackup(input.files[0]);
  input.click();
}

async function importBackup(file) {
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { return toast('Die Datei ist kein gültiges Klara-Backup.'); }
  if (backup?.app !== 'klara' || !Array.isArray(backup.state?.fridge)) return toast('Die Datei ist kein gültiges Klara-Backup.');
  const date = new Date(backup.exported).toLocaleDateString(LOCALE);
  if (!confirm(tr(`Backup vom ${date} wiederherstellen?\n${backup.state.fridge.length} Lebensmittel im Vorrat, ${backup.state.stats?.length || 0} Einträge in der Bilanz.\n\nDie aktuellen Daten auf diesem Gerät werden ersetzt.`))) return;
  for (const [id, url] of Object.entries(backup.images || {})) {
    imgCache[id] = url;
    await imgStore('readwrite', store => store.put(url, id));
  }
  applyState(backup.state);
  save(); // neuer Zeitstempel → wird auch auf die anderen Geräte übertragen
  if (sheet.open) closeSheet();
  toast('Backup wiederhergestellt');
}

/* ---------- Alle Daten löschen ----------
   Betrifft nur dieses Gerät. Die Synchronisierung wird vorher getrennt, damit andere Geräte ihre Daten behalten. */
function openWipe() {
  const synced = !!syncCfg().code;
  openSheet(`
    <div class="sh"><span>Alle Daten löschen</span><button class="btn plain" onclick="closeSheet()">Abbrechen</button></div>
    <div class="sb">
      <h2 class="t2">Klara auf diesem Gerät zurücksetzen?</h2>
      <p class="sub">Alle Klara-Daten auf diesem Gerät werden endgültig gelöscht. Danach startet Klara wie beim ersten Öffnen.</p>
      <p class="group-label">Hinweise</p>
      ${facts([
        ['Gelöscht werden', 'Vorrat, Einkaufsliste, Profil mit Allergien, gemerkte Rezepte, KI-Vorschläge und KI-Bilder, Bewertungen, Bilanz sowie ein eigener API-Schlüssel.'],
        ...(synced ? [['Synchronisierung', 'Dieses Gerät wird getrennt. Deine anderen Geräte und der verschlüsselte Stand auf dem Server bleiben erhalten. Notiere dir den Sync-Code, wenn du dieses Gerät später wieder verbinden möchtest.']] : []),
        ['Nicht umkehrbar', 'Ohne Backup lassen sich die Daten nicht wiederherstellen.']
      ])}
      <button class="btn lg secondary block" style="margin-top:28px" onclick="exportBackup()">Vorher Backup erstellen</button>
      <button class="btn lg secondary danger block mt-s" id="wipe-btn" onclick="wipeAll()">Endgültig löschen</button>
    </div>`);
}

async function wipeAll() {
  $('wipe-btn').disabled = true;
  clearTimeout(pushTimer);
  setSyncCfg(null); // zuerst: ab jetzt geht nichts mehr an den Server
  Object.keys(imgCache).forEach(id => delete imgCache[id]);
  await Promise.race([imgStore('readwrite', s => s.clear()), new Promise(r => setTimeout(r, 3000))]).catch(() => {});
  [SYNC_KEY, DURATIONS_KEY, AI_ENDPOINT_CACHE].forEach(k => localStorage.removeItem(k));
  // Alte V1-Daten nur auf der Website löschen: Als Datei teilt sich Klara den Speicher mit der noch vorhandenen V1
  if (!IS_FILE) localStorage.removeItem('klara_assistant_state_v7');
  state = defaults();
  store();           // leerer Stand statt gar keinem: sonst würden V1-Daten erneut übernommen
  store = () => {};  // was jetzt noch im Hintergrund fertig wird, darf nichts mehr speichern
  localStorage.setItem(RESET_KEY, '1'); localStorage.removeItem(RESET_KEY); // andere offene Tabs laden neu (app.js)
  location.reload();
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
  const storage = isInstalled() ? 'Klara ist als App installiert. Deine Daten bleiben dauerhaft gespeichert.'
    : ui.persisted ? 'Deine Daten sind dauerhaft in diesem Browser gespeichert.'
    : 'Empfehlung: Füge Klara zum Home-Bildschirm hinzu (Teilen → Zum Home-Bildschirm). Safari löscht die Daten sonst nach 7 Tagen ohne Besuch.';
  return `
    <p class="group-label">Sichern und synchronisieren</p>
    <div class="card pad">
      ${cfg.code ? `
        <div class="sec-h" style="margin:0;align-items:center"><span class="t">Synchronisierung aktiv</span></div>
        <p class="small" id="sync-status">${esc(ui.syncStatus || (cfg.last ? `Synchronisiert · ${timeText(cfg.last)}` : 'Noch nicht synchronisiert'))}</p>
        <p class="group-label" style="margin-top:18px">Dein Sync-Code</p>
        <div class="code">${esc(cfg.code)}</div>
        <p class="small mt-s">Gib den Sync-Code auf dem anderen Gerät ein oder öffne dort den Sync-Link. Die einzelnen Schritte findest du unter „Anleitung“. Gib den Sync-Code nicht weiter, da er den Zugriff auf deine Daten ermöglicht.</p>
        <div class="row-form mt">
          <button class="btn lg" style="flex:1" onclick="shareSync()">Sync-Link teilen</button>
          <button class="btn lg secondary" style="flex:1" onclick="pullSync().then(render)">Jetzt synchronisieren</button>
        </div>
        <div class="center" style="display:flex;justify-content:center;gap:24px">
          <button class="btn plain" onclick="openSyncDone()">Anleitung</button>
          <button class="btn plain danger" onclick="disconnectSync()">Auf diesem Gerät beenden</button></div>`
      : `
        <p class="t">Synchronisierung</p>
        <p class="sub">Synchronisiere Vorrat, Einkaufsliste, Profil und Bilanz zwischen deinen Geräten, ohne Konto. Die Daten werden vor der Übertragung verschlüsselt und sind für den Server nicht lesbar.</p>
        ${server ? '' : '<p class="note">In der Datei-Version ist die Synchronisierung nicht verfügbar. Öffne dafür die Website von Klara: <a href="https://moguenther.github.io/Technik/">moguenther.github.io/Technik</a></p>'}
        <button class="btn lg block mt" onclick="openSyncGuide()" ${server ? '' : 'disabled'}>Synchronisierung einrichten</button>
        <form class="row-form mt-s" onsubmit="event.preventDefault();connectSync(this.c.value)">
          <input class="field" name="c" placeholder="Sync-Code des anderen Geräts" autocomplete="off" autocapitalize="characters" ${server ? '' : 'disabled'}>
          <button class="btn lg secondary" ${server ? '' : 'disabled'}>Verbinden</button>
        </form>`}
      <div class="divider"></div>
      <p class="t">Backup</p>
      <p class="small">Sichere deine Daten als Datei, z. B. für den Wechsel auf ein neues Gerät.</p>
      <div class="row-form mt-s">
        <button class="btn lg secondary" style="flex:1" onclick="openBackupGuide('export')">Erstellen</button>
        <button class="btn lg secondary" style="flex:1" onclick="openBackupGuide('import')">Wiederherstellen</button>
      </div>
      <p class="small" style="margin-top:12px">${storage}</p>
      <div class="divider"></div>
      <div class="center" style="margin-top:0"><button class="btn plain danger" onclick="openWipe()">Alle Daten löschen</button></div>
    </div>`;
}
