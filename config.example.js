// Vorlage: kopieren als config.local.js und eigene Werte eintragen.
window.KLARA_CONFIG = Object.assign(window.KLARA_CONFIG || {}, {
  apiKey: '',  // API-Schlüssel für die lokale Nutzung
  proxy: ''    // oder: URL des eigenen Servers (server/worker.js), z. B. 'https://klara.deinname.workers.dev'
});
