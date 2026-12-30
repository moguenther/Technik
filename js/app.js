// Klara – Navigation und Start

/* =========================================================
   10. Navigation & Start
   ========================================================= */
const ICONS = {
  heute: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  vorrat: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M5 10h14M8.5 6v1.5M8.5 13v3"/>',
  einkauf: '<path d="M5 8h14l-1.1 12.6a1.5 1.5 0 0 1-1.5 1.4H7.6a1.5 1.5 0 0 1-1.5-1.4L5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  profil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.5-4 3.8-6.5 8-6.5s7.5 2.5 8 6.5"/>'
};
const TABS = [['heute', 'Heute'], ['vorrat', 'Vorrat'], ['einkauf', 'Einkauf'], ['profil', 'Profil']];
const VIEWS = { heute: viewHeute, vorrat: viewVorrat, einkauf: viewEinkauf, profil: viewProfil };

function render() {
  applyTheme(state.profile.theme);
  // Zahl am Vorrat-Tab: was heute/morgen abläuft oder abgelaufen ist
  const urgent = urgentItems().length;
  const badge = id => id === 'vorrat' && urgent ? `<span class="tab-badge" aria-label="Bald ablaufende Lebensmittel: ${urgent}">${urgent}</span>` : '';
  const current = id => ui.tab === id ? 'class="on" aria-current="page"' : '';
  $('navtabs').innerHTML = TABS.map(([id, label]) => `<button ${current(id)} onclick="go('${id}')">${label}${badge(id)}</button>`).join('');
  $('tabbar').innerHTML = TABS.map(([id, label]) => `<button ${current(id)} onclick="go('${id}')">
    <span class="tab-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id]}</svg>${badge(id)}</span>${label}</button>`).join('');
  TABS.forEach(([id]) => { $(`view-${id}`).hidden = id !== ui.tab; });
  $(`view-${ui.tab}`).innerHTML = VIEWS[ui.tab]();
  if (ui.tab === 'heute') renderWishMatches();
}

// Neuaufbau im Hintergrund (Synchronisierung, Bilder geladen): Was gerade getippt wird, bleibt stehen
function softRender() {
  const view = $(`view-${ui.tab}`), a = document.activeElement;
  const typing = a && a.tagName === 'INPUT' && view.contains(a) ? { p: a.placeholder, v: a.value, s: a.selectionStart } : null;
  render();
  const el = typing && [...view.querySelectorAll('input')].find(i => i.placeholder === typing.p);
  if (!el) return;
  el.value = typing.v; el.focus({ preventScroll: true });
  el.dispatchEvent(new Event('input')); // Wunschfeld: auch den gemerkten Text wieder angleichen
  try { el.setSelectionRange(typing.s, typing.s); } catch {}
}

function go(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); }

$('photo-input').addEventListener('change', e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => scanPhoto(reader.result);
  reader.readAsDataURL(file);
});

// Offline-Fähigkeit & Installierbarkeit (nur über http/https, nicht bei file://)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

startI18n();
render();
loadImages();
requestPersistence().then(softRender);
if (checkSyncLink()) {}                            // Sync-Link geöffnet: erst verbinden
else if (!state.onboarded) openOnboarding();      // erster Start: Profil abfragen
else openFocus();                                 // danach bei jedem Laden: Was kochst du heute?

// Synchronisierung: beim Start, beim Zurückkehren zur App und wenn das Netz wieder da ist
let shownDay = todayISO();
pullSync();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (shownDay !== todayISO()) { shownDay = todayISO(); softRender(); } // über Nacht offen: Resttage neu rechnen
  pullSync();
});
setInterval(() => { if (document.visibilityState === 'visible') pullSync(); }, 30000); // offene Geräte halten sich gegenseitig aktuell
addEventListener('hashchange', checkSyncLink);     // Sync-Link in einem schon offenen Tab
addEventListener('online', () => pushSync());
addEventListener('storage', e => { if (e.key === RESET_KEY && e.newValue) location.reload(); }); // in einem anderen Tab wurde alles gelöscht
