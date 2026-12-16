// Klara – Darstellung (Automatisch / Hell / Dunkel)
// Wird im <head> geladen, damit die Seite gleich in der richtigen Farbe erscheint und nicht kurz aufblitzt.
// Die Wahl steht in state.profile.theme ('auto' | 'light' | 'dark') und wird mit synchronisiert.

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
  // Farbe der Browser-/Statusleiste anpassen
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? '#000000' : '#f5f5f7'));
}

(() => {
  let theme = 'auto';
  try { theme = JSON.parse(localStorage.getItem('klara_v8'))?.profile?.theme || 'auto'; } catch {}
  applyTheme(theme);
})();
