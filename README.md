# Klara – Küchenassistent

Prototyp für *Aktuelle Themen 1*: eine Web-App, die aus dem eigenen Vorrat passende Rezepte vorschlägt, damit weniger Lebensmittel im Müll landen. Sie läuft komplett im Browser (kein Build-Schritt, keine Bibliotheken) und ist im reduzierten Apple-Stil gestaltet, mit hellem und dunklem Modus.

## Starten

```bash
python3 -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen. `index.html` lässt sich auch per Doppelklick öffnen. Offline-Modus und Installation als App funktionieren aber nur über `http://`.

**KI-Zugang:** `config.example.js` als `config.local.js` kopieren und einen API-Schlüssel eintragen. Alternativ den Schlüssel in der App unter *Profil → KI-Verbindung* eingeben. Mit *Verbindung testen* lässt sich prüfen, ob es klappt. `config.local.js` steht in `.gitignore` und landet nicht in Git.

## Funktionen

| Bereich | Was passiert |
|---|---|
| **Erster Start** | Fragt Ernährung und Unverträglichkeiten ab und zeigt einen Datenschutz-Hinweis |
| **Tagesfokus** | Einmal pro Tag: Einkaufen ja/nein, Zeit, Lust auf (leicht/herzhaft/süß) |
| **Heute** | Rezepte „Ohne Einkauf“ und „Mit Einkauf“, sortiert nach Vorrat, Ablaufdatum, Zeit, Geschmack und Gelerntem |
| **Wunsch-Suche** | Beim Tippen erscheinen sofort passende eigene Rezepte, „Vorschlagen“ lässt die KI neue erfinden |
| **Rezept** | Fehlende Zutaten auf die Einkaufsliste, mit KI anpassen („vegan“, „für 4 Personen“ …), merken (♡), KI-Bild bzw. passendes Foto |
| **Gekocht** | Bewertung und Aufwand trainieren die Empfehlungen, verbrauchte Mengen werden abgezogen (200 g Feta − 80 g = 120 g) |
| **Vorrat** | Mit Menge eingeben („200 g Feta“), Haltbarkeit wird geschätzt und zählt täglich herunter. Antippen öffnet den Artikel: Menge und Ablaufdatum von Hand ändern, „Aufgebraucht“ oder „Weggeworfen“ |
| **Foto-Scan** | Foto vom Kühlschrank oder Einkauf: Die KI erkennt alles und liest lesbare MHDs, die Liste lässt sich per Häkchen korrigieren und ergänzen |
| **Einkauf** | Liste nach Kategorien, Teilen, Einkauf scannen hakt Gekauftes automatisch ab |
| **Profil** | Ernährung, Unverträglichkeiten, Supermärkte, Lieblingsgerichte, gemerkte Rezepte, Gelerntes |
| **Bilanz** | Unten im Profil: gerettete Lebensmittel, gesparte Euro, Verwertungsquote und Weggeworfenes – pro Monat oder insgesamt |

## Wo KI eingesetzt wird und wo nicht

- **KI (Google Gemini):** Rezepte aus einem Wunsch erfinden, Rezepte anpassen, Lebensmittel und MHD auf Fotos erkennen, Bilder für KI-Rezepte malen. Hier stoßen feste Regeln an ihre Grenzen: freier Text, Bilder, Kreativität.
- **Regeln:** Rezept-Sortierung, Ernährungs- und Allergieprüfung, Haltbarkeit und Kategorien. Diese Ergebnisse sollen nachvollziehbar und erklärbar bleiben.
- **Lernen aus Feedback:** einfache Gewichte. Eine Bewertung von 4–5 macht eine Geschmacksrichtung beliebter, „zu aufwendig“ bevorzugt schnelle Rezepte.
- Auch KI-Rezepte laufen durch die Ernährungs- und Allergieprüfung der App. Ernährungsform und Allergene werden dabei aus den Zutatennamen abgeleitet.

## Datenschutz

Vorrat, Wünsche und Fotos werden für KI-Funktionen an Google gesendet. Alle anderen Daten (Profil, Vorrat, Einkaufsliste, Verlauf) bleiben im `localStorage` des Browsers, auf keinem Server.

## Grenzen des Prototyps

- **Wochenangebote sind Beispieldaten.** Echte Angebote gibt es nicht über eine offene Schnittstelle.
- **KI-Bilder brauchen ein Bild-Kontingent.** In der kostenlosen Stufe von Google AI Studio ist Bildgenerierung gesperrt. Klara zeigt dann ein passendes Foto aus der eigenen Sammlung und versucht es am nächsten Tag wieder.
- **Statistik ist eine Schätzung.** Euro-Werte beruhen auf Durchschnittspreisen (`PRICES` in `js/data.js`). „Gerettet“ heißt: verbraucht, als es höchstens noch 3 Tage hielt.
- **Mengen ohne Zahl** („etwas Petersilie“) lassen sich nicht verrechnen. Der Artikel wird dann ganz oder gar nicht entfernt.
- **Allergieprüfung über Zutatennamen** ersetzt keine eigene Prüfung.
- **Daten sind nur auf einem Gerät.** Es gibt keine Synchronisierung.

## Online stellen

Der API-Schlüssel darf nicht im Browser-Code stehen, sonst kann ihn jeder auslesen. Dafür gibt es `server/worker.js`, einen kleinen Cloudflare Worker, der den Schlüssel geheim hält:

1. Auf [dash.cloudflare.com](https://dash.cloudflare.com) unter *Workers & Pages* einen Worker anlegen und den Inhalt von `server/worker.js` einfügen.
2. Unter *Settings → Variables* das Secret `GEMINI_API_KEY` setzen. Optional `ALLOWED_ORIGIN` auf die Adresse der App setzen.
3. Die App statisch hosten, z. B. mit GitHub Pages: alle Dateien außer `config.local.js` und `server/` hochladen.
4. In der App unter *Profil → KI-Verbindung* die Worker-Adresse als „Eigener Server“ eintragen und das Schlüsselfeld leer lassen.

Danach lässt sich Klara auf dem Handy über *Teilen → Zum Home-Bildschirm* wie eine App installieren.

## Dateien

```
index.html            Gerüst der Seite, lädt CSS und Skripte
css/style.css         Gestaltung (hell & dunkel)
js/data.js            Feste Daten: Haltbarkeiten, Preise, Rezepte, Allergene
js/state.js           Hilfsfunktionen, Mengen-Rechnung, Zustand & Speicherung
js/logic.js           Rezept-Logik: Ernährung, Allergene, Sortierung
js/ai.js              Ladekreis, KI-Anbindung, KI-Bilder
js/scan.js            Foto-Erkennung von Vorrat und Einkauf
js/actions.js         Aktionen: Vorrat, Einkauf, Profil, Feedback, Statistik
js/views.js           Dialoge und Ansichten (HTML)
js/app.js             Navigation und Start
config.example.js     Vorlage für config.local.js (Schlüssel/Server)
manifest.webmanifest  App-Name und Icons für die Installation
sw.js                 Service Worker (offline nutzbar)
icon-192/512.png      App-Icons
server/worker.js      Server, der den KI-Schlüssel geheim hält
```

Die Skripte sind normale `<script>`-Dateien (keine Module), damit die App auch per Doppelklick ohne Server startet. Die Reihenfolge in `index.html` ist wichtig.

V1 (Ordner `../V1`) ist die ursprüngliche Version vor dem Umbau.
