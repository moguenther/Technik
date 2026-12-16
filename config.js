// Öffentliche Einstellungen – diese Datei wird mit hochgeladen.
// Nach dem Einrichten des Cloudflare Workers hier dessen Adresse eintragen (siehe README),
// dann funktionieren KI und Synchronisierung online ohne weitere Eingabe.
// KEINEN API-Schlüssel hier eintragen – der gehört nur in den Worker bzw. in config.local.js.
window.KLARA_CONFIG = {
  proxy: ''  // z. B. 'https://klara.deinname.workers.dev'
};
