#!/usr/bin/env python3
"""Baut js/i18n-en.js aus tools/i18n/: en.json (Texte), dig.json (Texte mit Zahlen, # = Zahl),
food.json (Lebensmittel: deutsch -> {en, pl, alt}), manual.json (Handarbeit, hat Vorrang) und rules.js (Muster)."""
import json, pathlib, re
D = pathlib.Path(__file__).parent / 'i18n'
def load(n, default):
    p = D / n
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else default
exact = load('en.json', {})
# Zahlen-Vorlagen nur, wenn sie nicht von den Mustern in rules.js (Einzahl/Mehrzahl) besser erledigt werden
SKIP = re.compile(r'^# (Dose|EL|TL|Monat|Prise|Scheiben|Stück|Tag|Tage|Woche|Zehe|Zehen|großer|kleine|kleine Dose|mittelgroße|reife|Min\.)$|^# Min\.|^# Zutat|^# Stück')
for k, v in load('dig.json', {}).items():
    if not SKIP.search(k) and k.count('#') == v.count('#'):
        exact[k] = re.sub(r'#\s*€', '€#', v)
exact.update(load('manual.json', {}))
# Einheitliche Schreibweise: britisches Englisch, Hauptwörter mitten im Satz klein
FIX = [(r'(?<=[a-z,;] )(Pantry|Shopping list|Impact|Recipes|Profile)\b', lambda m: m.group(1).lower()), (r'\bSavory\b', 'Savoury'), (r'\bsavory\b', 'savoury'), (r'ecogniz', 'ecognis'), (r'\bcolor', 'colour'), (r'\bflavor', 'flavour'), (r'\bfavorite', 'favourite'), (r'\bFavorite', 'Favourite'), (r'\bzucchini', 'courgette')]
FIX = FIX[:-1]
def fix(v):
    for rx, to in FIX: v = re.sub(rx, to, v)
    return v
exact = {k: fix(v) for k, v in exact.items()}
food = {}
for de, x in load('food.json', {}).items():
    for w in [x.get('en'), x.get('pl'), *(x.get('alt') or [])]:
        w = (w or '').lower().strip()
        if w and w not in food and w != de.lower():
            food[w] = de.lower()
food.update(load('food_manual.json', {}))
rules = (D / 'rules.js').read_text(encoding='utf-8')
out = f'''// Klara – Englische Texte (erzeugt mit tools/i18n_build.py aus tools/i18n/, nicht von Hand bearbeiten)
{rules}
const I18N = {{ exact: {json.dumps(exact, ensure_ascii=False, indent=0)}, rules: RULES, frag: FRAG }};
// Englische Lebensmittelnamen -> deutsche Namen (für Haltbarkeit, Preise, Allergene und Einkaufskategorien)
const EN_FOOD = {json.dumps(food, ensure_ascii=False)};
'''
(pathlib.Path(__file__).parent.parent / 'js' / 'i18n-en.js').write_text(out, encoding='utf-8')
print(f'{len(exact)} Texte, {len(food)} Lebensmittel-Wörter')
