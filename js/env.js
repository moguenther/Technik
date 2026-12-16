// Klara – Umgebung prüfen (lädt als allererstes Skript)
// Klara läuft als Website (https), per Doppelklick (file://) oder als verschickte Datei auf dem Handy.
// Manche Handy-Browser erlauben bei Dateien keinen Speicher – dann rechnen wir im Arbeitsspeicher weiter,
// damit die App trotzdem funktioniert, und weisen darauf hin.

const IS_FILE = !location.protocol.startsWith('http');   // file:, content: (Android) usw.

const STORAGE_OK = (() => {
  try {
    const k = '__klara_test__';
    localStorage.setItem(k, '1'); localStorage.removeItem(k);
    return true;
  } catch { return false; }
})();

if (!STORAGE_OK) {
  // Ersatz-Speicher, der nur bis zum Schließen der Seite hält
  const mem = {};
  const fallback = {
    getItem: k => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: k => { delete mem[k]; },
    clear: () => Object.keys(mem).forEach(k => delete mem[k]),
    key: i => Object.keys(mem)[i] ?? null,
    get length() { return Object.keys(mem).length; },
  };
  try { Object.defineProperty(window, 'localStorage', { value: fallback, configurable: true }); } catch {}
}

// Verschlüsselung (für die Synchronisierung) gibt es nur in "sicheren" Umgebungen
const CRYPTO_OK = !!(window.crypto && crypto.subtle);
