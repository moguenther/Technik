# Klara – Küchenassistent

Prototyp für *Aktuelle Themen 1*: eine Web-App, die aus dem eigenen Vorrat passende Rezepte vorschlägt, damit weniger Lebensmittel im Müll landen. Sie läuft komplett im Browser (kein Build-Schritt, keine Bibliotheken) und ist im reduzierten Apple-Stil gestaltet, mit hellem und dunklem Modus.

## Starten

**Einfach:** Im Ordner `V2` die Datei **„Klara öffnen.html“** doppelklicken. Sie öffnet die App im Browser.

```
V2/
├── Klara öffnen.html   ← Startdatei (Doppelklick)
└── Technik/            ← die eigentliche App (dieser Ordner = Git-Repository = Website)
```

Mit lokalem Server geht es auch, dann funktioniert zusätzlich der Offline-Modus. Dazu im Ordner `Technik` ausführen:

```bash
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen.

**KI-Zugang:** `config.example.js` als `config.local.js` kopieren und einen API-Schlüssel eintragen. Diese Datei ist nur für die lokale Nutzung gedacht. Alternativ den Schlüssel in der App unter *Profil → KI-Verbindung* eingeben. Mit *Verbindung testen* lässt sich prüfen, ob es klappt. `config.local.js` steht in `.gitignore` und landet nicht in Git. Ist ein eigener Schlüssel da, geht Klara damit direkt zu Google. Sonst läuft die KI über den Server aus `config.js`. Der Server nimmt nur Anfragen von der Website an, nicht von `localhost` oder einer Datei.

## Funktionen

| Bereich | Was passiert |
|---|---|
| **Erster Start** | Fragt Ernährung, Portionen, Allergien und Unverträglichkeiten ab, holt die Einwilligung für die KI ein. Vorrat und Einkaufsliste starten leer, „Heute“ führt zum ersten Schritt: Vorrat scannen oder manuell eingeben |
| **Erinnerungen** | Oben auf „Heute“ steht, was heute oder morgen abläuft oder schon abgelaufen ist, mit „Passende Rezepte“. Eine Zahl am Vorrat-Tab zeigt die Anzahl. Nur in der App, keine Push-Nachrichten |
| **Tagesfokus** | Bei jedem Öffnen: Einkaufen ja/nein, Zeit, Geschmack (leicht/herzhaft/süß) |
| **Heute** | Rezepte „Ohne Einkauf“ und „Mit Einkauf“, sortiert nach der Auswahl im Tagesfokus (Geschmack, Zeit), Vorrat, Ablaufdatum und Bewertungen. „Deine KI-Vorschläge“ zeigt nur, was zur Auswahl passt; per Knopf erstellt die KI passende |
| **Wunsch-Suche** | Beim Tippen erscheinen sofort passende eigene Rezepte, „Vorschlagen“ lässt die KI neue erstellen |
| **Rezept** | Portionen mit −/+ ändern (Mengen werden umgerechnet), fehlende Zutaten auf die Einkaufsliste, mit KI anpassen („vegan“, „für 4 Personen“ …), merken (♡), KI-Bild bzw. passendes Foto |
| **Gekocht** | Bewertung und Aufwand trainieren die Empfehlungen, verbrauchte Mengen werden abgezogen (200 g Feta − 80 g = 120 g) |
| **Vorrat** | Mit Menge eingeben („200 g Feta“), Haltbarkeit wird geschätzt und zählt täglich herunter. Antippen öffnet den Artikel: Menge und Ablaufdatum von Hand ändern, „Verbraucht“ oder „Weggeworfen“ |
| **Foto-Scan** | Foto vom Kühlschrank oder Einkauf: Die KI erkennt alles und liest lesbare MHDs, die Liste lässt sich per Häkchen korrigieren und ergänzen |
| **Einkauf** | Liste nach Kategorien, Teilen, Einkauf scannen hakt Gekauftes automatisch ab |
| **Profil** | Darstellung (Automatisch/Hell/Dunkel), Ernährung, Allergien (alle 14 EU-Hauptallergene) und Unverträglichkeiten, Portionen („Standardportionen“), Lieblingsgerichte, gemerkte Rezepte, Vorlieben laut Bewertungen |
| **Sichern und synchronisieren** | Im Profil: Geräte per Sync-Code oder Link verbinden (ohne Konto, verschlüsselt), Backup als Datei erstellen und wiederherstellen, alle Daten auf diesem Gerät löschen |
| **Bilanz** | Unten im Profil: gerettete Lebensmittel, gesparte Euro, Verwertungsquote und Weggeworfenes – pro Monat oder insgesamt |

## Wo KI eingesetzt wird und wo nicht

- **KI (Google Gemini):** Rezepte aus einem Wunsch erfinden, Rezepte anpassen, Lebensmittel und MHD auf Fotos erkennen, Bilder für KI-Rezepte malen. Hier stoßen feste Regeln an ihre Grenzen: freier Text, Bilder, Kreativität.
- **Regeln:** Rezept-Sortierung, Ernährungs- und Allergieprüfung, Haltbarkeit und Kategorien. Diese Ergebnisse sollen nachvollziehbar und erklärbar bleiben.
- **Lernen aus Feedback:** einfache Gewichte. Eine Bewertung von 4–5 macht eine Geschmacksrichtung beliebter, „zu aufwendig“ bevorzugt schnelle Rezepte.
- **Wenn die KI hakt:** Klara probiert mehrere Gemini-Modelle, wiederholt bei Überlastung und prüft, ob die Antwort vollständig ist. Erst dann kommt eine Fehlermeldung.
- Auch KI-Rezepte laufen durch die Ernährungs- und Allergieprüfung der App. Ernährungsform und Allergene werden dabei aus den Zutatennamen abgeleitet.

## Datenschutz & Speicherung

- **Auf dem Gerät:** Alle Daten liegen im `localStorage` des Browsers, KI-Bilder in der IndexedDB. Beim nächsten Öffnen ist alles wieder da. Ablaufdaten werden als Datum gespeichert, die Resttage rechnet Klara jeden Tag neu.
- **Dauerhaft:** Klara bittet den Browser, die Daten nicht von selbst zu löschen (`navigator.storage.persist()`). Safari löscht Website-Daten trotzdem nach 7 Tagen ohne Besuch. Das gilt nicht, wenn Klara auf dem Home-Bildschirm liegt.
- **KI:** Vorrat, Wünsche und Fotos werden für die KI-Funktionen an Google gesendet.
- **Synchronisierung (optional):** Der Stand wird im Browser mit AES-256 verschlüsselt. Der Schlüssel wird aus dem Sync-Code abgeleitet (PBKDF2). Der eigene Server speichert nur den verschlüsselten Block unter einer ID, die aus dem Code gehasht ist, und kann nichts mitlesen. Der API-Schlüssel wird nie synchronisiert.
- **Konflikte:** Der zuletzt geänderte Stand gewinnt. Wer auf zwei Geräten gleichzeitig offline etwas ändert, behält nur die neuere Änderung.

## Grenzen des Prototyps

- **Keine Wochenangebote.** Dafür gibt es keine offene Schnittstelle, und erfundene Angebote wären irreführend.
- **KI-Bilder brauchen ein Bild-Kontingent.** In der kostenlosen Stufe von Google AI Studio ist Bildgenerierung gesperrt. Klara zeigt dann ein Beispielfoto aus der eigenen Sammlung (`bilder/`, 81 Kategorien, Fotos von Unsplash): Die KI nennt beim Erfinden des Rezepts gleich die passende Kategorie.
- **Statistik ist eine Schätzung.** Euro-Werte beruhen auf Durchschnittspreisen (`PRICES` in `js/data.js`). „Gerettet“ heißt: verbraucht, als es höchstens noch 3 Tage hielt.
- **Mengen ohne Zahl** („etwas Petersilie“) lassen sich nicht verrechnen. Der Artikel wird dann ganz oder gar nicht entfernt.
- **Allergieprüfung über Zutatennamen** ersetzt keine eigene Prüfung.

## Als eine Datei verschicken

```bash
python3 tools/einzeldatei.py
```

Erzeugt `V2/Klara zum Teilen.html`, die ganze App in einer Datei (ca. 150 KB), z. B. für WhatsApp. Dein privater KI-Schlüssel ist **nicht** enthalten. Wer die Datei bekommt, trägt im Profil unter „KI-Verbindung“ einen eigenen Schlüssel ein. Nach Änderungen an der App das Skript neu ausführen.

## Rechtliches

`impressum.html` und `datenschutz.html` sind ausgefüllt. Die Texte ersetzen keine Rechtsberatung. Kommen neue Dienste dazu, muss die Datenschutzerklärung angepasst werden.

## Online stellen

Der API-Schlüssel darf nicht im Browser-Code stehen, sonst kann ihn jeder auslesen. Dafür gibt es `server/worker.js`, einen kleinen Cloudflare Worker, der den Schlüssel geheim hält:

1. Auf [dash.cloudflare.com](https://dash.cloudflare.com) unter *Workers & Pages* einen Worker anlegen und den Inhalt von `server/worker.js` einfügen.
2. Unter *Settings → Variables* das Secret `GEMINI_API_KEY` setzen. Optional `ALLOWED_ORIGIN` auf die Adresse der App setzen.
3. Die App statisch hosten, z. B. mit GitHub Pages: alle Dateien außer `config.local.js` und `server/` hochladen.
4. Die Worker-Adresse in `config.js` eintragen (`proxy: 'https://klara.deinname.workers.dev'`) und hochladen. Dann funktionieren KI und Synchronisierung für alle sofort. Alternativ trägt man sie in der App unter *Profil → KI-Verbindung → Eigener Server* ein.

### Synchronisierung einrichten

1. In Cloudflare unter *Storage & Databases → KV* einen Namespace anlegen, z. B. `klara-sync`.
2. Im Worker unter *Settings → Bindings → Add → KV namespace* diesen Namespace mit dem Variablennamen **`SYNC`** verbinden und neu deployen.
3. In Klara: *Profil → Sichern und synchronisieren → Synchronisierung einrichten*. Danach den Link teilen oder auf dem zweiten Gerät den Code eingeben.

Der kostenlose Cloudflare-Plan reicht dafür: 1.000 Schreib- und 100.000 Lesevorgänge pro Tag.

Danach lässt sich Klara auf dem Handy über *Teilen → Zum Home-Bildschirm* wie eine App installieren.

## Dateien

```
index.html            Gerüst der Seite, lädt CSS und Skripte
impressum.html        Impressum
datenschutz.html      Datenschutzerklärung
bilder/               Fotosammlung nach Kategorien (WebP, Unsplash-Lizenz)
css/style.css         Gestaltung (hell & dunkel)
js/env.js             prüft Speicher/Umgebung (Absicherung fürs Öffnen als Datei)
js/theme.js           Hell/Dunkel-Umschaltung (lädt zuerst, kein Aufblitzen)
js/data.js            Feste Daten: Haltbarkeiten, Preise, Rezepte, Allergene
js/state.js           Hilfsfunktionen, Mengen-Rechnung, Zustand & Speicherung
js/logic.js           Rezept-Logik: Ernährung, Allergene, Sortierung
js/ai.js              Ladekreis, KI-Anbindung, KI-Bilder
js/scan.js            Foto-Erkennung von Vorrat und Einkauf
js/actions.js         Aktionen: Vorrat, Einkauf, Profil, Feedback, Statistik
js/sync.js            Verschlüsselte Synchronisierung, Backup, dauerhafter Speicher
js/views.js           Dialoge und Ansichten (HTML)
js/app.js             Navigation und Start
config.js             Öffentliche Einstellung: Adresse des eigenen Servers
config.example.js     Vorlage für config.local.js (API-Schlüssel nur lokal)
manifest.webmanifest  App-Name und Icons für die Installation
sw.js                 Service Worker (offline nutzbar)
icon-192/512.png      App-Icons (Vorlage: icon.svg)
server/worker.js      Server: hält den KI-Schlüssel geheim und speichert verschlüsselte Sync-Stände
```

Die Skripte sind normale `<script>`-Dateien (keine Module), damit die App auch per Doppelklick ohne Server startet. Die Reihenfolge in `index.html` ist wichtig.

V1 (Ordner `../V1`) ist die ursprüngliche Version vor dem Umbau.
