#!/usr/bin/env python3
"""Baut Klara als EINE HTML-Datei zum Verschicken (z. B. per WhatsApp).

Aufruf im Ordner "Technik":   python3 tools/einzeldatei.py
Ergebnis:                     ../Klara zum Teilen.html

- CSS, alle Skripte und das Icon werden in die Datei eingebettet.
- config.local.js (dein privater KI-Schlüssel) wird NICHT eingebettet.
  Wer die Datei bekommt, trägt im Profil unter "KI-Verbindung" einen eigenen Schlüssel ein.
- Datenschutz und Impressum öffnen sich als Fenster in der App statt als eigene Seiten.
"""
import base64, datetime, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT.parent / 'Klara zum Teilen.html'

def read(name):
    return (ROOT / name).read_text(encoding='utf-8')

def legal_body(name):
    html = read(name)
    return re.search(r'<main class="wrap legal">(.*?)</main>', html, re.S).group(1).strip()

html = read('index.html')
icon = 'data:image/png;base64,' + base64.b64encode((ROOT / 'icon-192.png').read_bytes()).decode()

# Kopf: Manifest weg (geht als Einzeldatei nicht), Icon einbetten, CSS einbetten
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
html = html.replace('href="icon-192.png?v=2"', f'href="{icon}"')   # ?v= hochzählen, wenn sich das Icon ändert (sonst zeigt der Browser das alte)
html = html.replace('<link rel="stylesheet" href="css/style.css">', f'<style>\n{read("css/style.css")}\n</style>')

# Skripte einbetten – der private Schlüssel bleibt draußen
def inline(match):
    src = match.group(1)
    if src == 'config.local.js':
        return '<!-- config.local.js (privater KI-Schlüssel) absichtlich nicht enthalten -->'
    code = read(src).replace('</script', '<\\/script')
    if src == 'config.js':   # Als Datei geöffnet erlaubt der Server (ALLOWED_ORIGIN) keine Anfragen: dort zählt der eigene Schlüssel
        code = re.sub(r"proxy:\s*'[^']*'", "proxy: ''", code)
    return f'<script>/* {src} */\n{code}\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)

# Versionsstempel (steht im Profil ganz unten) – so sieht man, welche Datei man hat
build = datetime.datetime.now().strftime('%d.%m.%Y %H:%M')
html = html.replace('<script>/* js/env.js */', f'<script>window.KLARA_BUILD = {json.dumps(build)};</script>\n<script>/* js/env.js */', 1)

# Datenschutz/Impressum als Fenster in der App
legal = {'datenschutz.html': legal_body('datenschutz.html'), 'impressum.html': legal_body('impressum.html')}
legal_json = json.dumps(legal, ensure_ascii=False).replace('</', '<\\/')
html = html.replace('</body>', f'''<script>/* Rechtstexte für die Einzeldatei */
const LEGAL_PAGES = {legal_json};
document.addEventListener('click', e => {{
  const a = e.target.closest('a[href="datenschutz.html"], a[href="impressum.html"]');
  if (!a) return;
  e.preventDefault();
  openSheet(`<div class="sh"><span></span><button class="btn plain" onclick="state.onboarded ? closeSheet() : openOnboarding()">Fertig</button></div>
    <div class="sb legal">${{LEGAL_PAGES[a.getAttribute('href')]}}</div>`);
}});
</script>
</body>''')

OUT.write_text(html, encoding='utf-8')
print(f'{OUT.name}: {OUT.stat().st_size / 1024:.0f} KB')
