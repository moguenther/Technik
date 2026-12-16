# Klara – Hinweise für Claude

- Im Ordner `V2` gibt es zwei Dateien zum Öffnen. Beide müssen immer auf dem gleichen Stand sein wie die App:
  - `../Klara öffnen.html` ist die Startdatei per Doppelklick. Sie leitet nur auf `index.html` weiter und muss normalerweise nicht geändert werden.
  - `../Klara zum Teilen.html` ist die ganze App als eine Datei zum Verschicken (WhatsApp, Handy). Sie wird von `tools/einzeldatei.py` gebaut.
- Nach JEDER Änderung an der App `python3 tools/einzeldatei.py` ausführen und die Einzeldatei in Handygröße testen.
- Neue Skripte in `index.html` eintragen. Das Bau-Skript übernimmt alle `<script src>` automatisch. Neue Seiten oder Bilder müssen im Bau-Skript eingebettet werden.
- Die App muss auch als Datei laufen (file://, auf Android content://):
  - kein `fetch` auf eigene Dateien
  - Speicher läuft über die Absicherung in `js/env.js`
  - die Synchronisierung braucht https und meldet das, statt abzustürzen
- `config.local.js` enthält den privaten KI-Schlüssel: nie committen und nie in die Einzeldatei einbauen.
- Website: https://moguenther.github.io/Technik/ (GitHub Pages, Repository moguenther/Technik, Branch main).
  Wenn eine Änderung fertig und getestet ist: committen und `git push` ausführen. Die Website ist etwa eine Minute später aktuell.
