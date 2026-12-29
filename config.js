// Öffentliche Einstellungen – diese Datei wird mit hochgeladen.
// Adresse des Cloudflare Workers (siehe README): damit funktionieren KI und Synchronisierung online ohne weitere Eingabe.
// KEINEN API-Schlüssel hier eintragen – der gehört nur in den Worker bzw. in config.local.js.
window.KLARA_CONFIG = {
  proxy: 'https://klara.mg266.workers.dev'  // Cloudflare Worker: hält den KI-Schlüssel geheim, speichert Sync-Stände
};
