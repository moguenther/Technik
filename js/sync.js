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

const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let keyCache = null;
async function syncKeys(code) {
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
  const key = state.ai.key;
  state = normalize(remote);
  state.ai.key = key || state.ai.key || '';
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); // direkt speichern: kein neuer Zeitstempel, kein Hin und Her
  render();
}

function setSyncStatus(text) {
  ui.syncStatus = text;
  const el = $('sync-status');
  if (el) el.textContent = text;
}

const timeText = ts => new Date(ts).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

async function pushSync() {
  const cfg = syncCfg();
  if (!cfg.code || !syncServer()) return;
  if (!navigator.onLine) return setSyncStatus('Offline – wird nachgeholt, sobald du online bist');
  try {
    const { id, key } = await syncKeys(cfg.code);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(syncPayload())));
    const res = await fetch(`${syncServer()}/sync/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ iv: toB64(iv), data: toB64(data), updated: state.updated || Date.now() })
    });
    if (res.status === 409) return pullSync(); // anderes Gerät war schneller → dessen Stand holen
    if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error?.message || `HTTP ${res.status}`);
    setSyncCfg({ ...cfg, last: Date.now() });
    setSyncStatus(`Synchronisiert · ${timeText(Date.now())}`);
  } catch (e) {
    setSyncStatus(`Nicht synchronisiert: ${e.message}`);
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
      applyState(remote);
    } else if (box.updated < (state.updated || 0)) {
      await pushSync(); // hier ist der neuere Stand
    }
    setSyncCfg({ ...syncCfg(), last: Date.now() });
    setSyncStatus(`Synchronisiert · ${timeText(Date.now())}`);
    return 'ok';
  } catch (e) {
    setSyncStatus(`Nicht synchronisiert: ${e.message}`);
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
async function setupSync() {
  if (!syncServer()) return toast('Trag zuerst deinen eigenen Server ein (KI-Verbindung)');
  setSyncCfg({ code: newSyncCode() });
  setSyncStatus('Wird eingerichtet …');
  render();
  await pushSync();
  render();
  toast('Synchronisierung eingerichtet');
}

async function connectSync(code, server) {
  code = cleanCode(code);
  if (code.length !== 16) return toast('Der Code hat 16 Zeichen, z. B. ABCD-EFGH-JKLM-NPQR');
  if (server) { state.ai.proxy = server.replace(/\/+$/, ''); localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  if (!syncServer()) return toast('Trag zuerst den eigenen Server ein (KI-Verbindung)');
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
  await navigator.clipboard.writeText(syncLink());
  toast('Link kopiert – auf dem anderen Gerät öffnen');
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
        <p class="small mt-s">Auf dem anderen Gerät: Link öffnen – oder in Klara unter Profil den Code eingeben. Behalte ihn für dich, er öffnet deine Daten.</p>
        <div class="row-form mt">
          <button class="btn lg" style="flex:1" onclick="shareSync()">Link teilen</button>
          <button class="btn lg secondary" style="flex:1" onclick="pullSync().then(render)">Jetzt abgleichen</button>
        </div>
        <div class="center"><button class="btn plain danger" onclick="disconnectSync()">Auf diesem Gerät beenden</button></div>`
      : `
        <p class="t">Auf allen Geräten gleich</p>
        <p class="sub">Vorrat, Einkaufsliste, Profil und Bilanz auf Handy und Laptop abgleichen – ohne Konto. Alles wird vorher verschlüsselt, der Server kann nichts mitlesen.</p>
        ${server ? '' : '<p class="note">Dafür brauchst du deinen eigenen Server – trag ihn unten bei „KI-Verbindung“ ein (siehe README).</p>'}
        <button class="btn lg block mt" onclick="setupSync()" ${server ? '' : 'disabled'}>Synchronisierung einrichten</button>
        <form class="row-form mt-s" onsubmit="event.preventDefault();connectSync(this.c.value)">
          <input class="field" name="c" placeholder="Code vom anderen Gerät" autocomplete="off" autocapitalize="characters" ${server ? '' : 'disabled'}>
          <button class="btn lg secondary" ${server ? '' : 'disabled'}>Verbinden</button>
        </form>`}
      <div class="divider"></div>
      <p class="t">Backup</p>
      <p class="small">Alle Daten als Datei sichern – z. B. vor der Präsentation oder zum Umziehen auf ein neues Gerät.</p>
      <div class="row-form mt-s">
        <button class="btn lg secondary" style="flex:1" onclick="exportBackup()">Herunterladen</button>
        <button class="btn lg secondary" style="flex:1" onclick="pickBackup()">Laden</button>
      </div>
      <p class="small" style="margin-top:12px">💾 ${storage}</p>
    </div>`;
}
