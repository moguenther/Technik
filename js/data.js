// Klara – Feste Daten: Haltbarkeiten, Rezepte, Allergene, Kategorien

/* =========================================================
   1. Daten
   ========================================================= */
const SHELF = { // Name: [typische Haltbarkeit in Tagen, Icon]
  milch: [4, '🥛'], joghurt: [10, '🥣'], quark: [8, '🥣'], frischkäse: [6, '🧀'], feta: [4, '🧀'], mozzarella: [5, '🧀'],
  parmesan: [30, '🧀'], käse: [14, '🧀'], butter: [21, '🧈'], sahne: [5, '🥛'], hähnchen: [2, '🍗'], hackfleisch: [1, '🥩'],
  steak: [3, '🥩'], fleisch: [2, '🥩'], lachs: [2, '🐟'], fisch: [2, '🐟'], eier: [18, '🥚'], cherrytomaten: [6, '🍅'],
  tomaten: [6, '🍅'], zucchini: [6, '🥒'], paprika: [7, '🫑'], gurke: [5, '🥒'], spinat: [3, '🥬'], feldsalat: [3, '🥗'],
  salat: [4, '🥗'], karotten: [14, '🥕'], kartoffeln: [25, '🥔'], zwiebeln: [25, '🧅'], knoblauch: [30, '🧄'],
  pilze: [4, '🍄'], champignons: [4, '🍄'], beeren: [2, '🫐'], äpfel: [21, '🍎'], apfel: [21, '🍎'], bananen: [5, '🍌'],
  avocado: [4, '🥑'], zitrone: [14, '🍋'], kürbis: [20, '🎃'], tofu: [10, '🧊'], kichererbsen: [365, '🥫'], linsen: [365, '🫘'],
  bohnen: [365, '🥫'], nudeln: [365, '🍝'], reis: [365, '🍚'], haferflocken: [180, '🥣'], mehl: [180, '🌾'], brot: [4, '🍞'],
  kokosmilch: [365, '🥥'], haferdrink: [6, '🥛'], hafermilch: [6, '🥛'], sojamilch: [6, '🥛'], mandelmilch: [6, '🥛'], erdnussbutter: [120, '🥜'],
  schinken: [5, '🥓'], salami: [14, '🥓'], speck: [14, '🥓'], wurst: [5, '🌭'], würstchen: [5, '🌭'], thunfisch: [365, '🥫'], garnelen: [2, '🦐'],
  schmand: [8, '🥣'], skyr: [10, '🥣'], hummus: [6, '🥣'], brokkoli: [5, '🥦'], blumenkohl: [7, '🥦'], lauch: [8, '🥬'], ingwer: [21, '🫚'],
  frühlingszwiebeln: [6, '🧅'], süßkartoffeln: [20, '🍠'], aubergine: [6, '🍆'], radieschen: [5, '🥬'], rucola: [3, '🥬'], sellerie: [14, '🥬'],
  kohl: [14, '🥬'], mais: [365, '🌽'], erbsen: [180, '🫛'], basilikum: [5, '🌿'], petersilie: [5, '🌿'], schnittlauch: [5, '🌿'], kräuter: [5, '🌿'],
  orangen: [14, '🍊'], birnen: [7, '🍐'], trauben: [5, '🍇'], erdbeeren: [2, '🍓'], mango: [5, '🥭'], ananas: [5, '🍍'], kiwi: [10, '🥝'],
  pfirsich: [4, '🍑'], melone: [6, '🍉'], brötchen: [2, '🥐'], toast: [7, '🍞'], tortilla: [30, '🌯'], couscous: [365, '🌾'], quinoa: [365, '🌾'],
  'passierte tomaten': [365, '🥫'], tomatenmark: [180, '🥫'], ketchup: [90, '🍅'], senf: [120, '🍯'], honig: [365, '🍯'], marmelade: [60, '🍓'],
  sojasauce: [365, '🧂'], olivenöl: [365, '🫒'], öl: [365, '🫒'], essig: [365, '🧂'], zucker: [365, '🧂'], salz: [365, '🧂'], schokolade: [180, '🍫'],
  nüsse: [90, '🥜'], mandeln: [90, '🥜'], kaffee: [180, '☕'], tee: [365, '🍵'], wasser: [365, '💧'], saft: [90, '🧃']
};

// Durchschnittspreise für die Statistik: [€ pro kg bzw. Liter, Gramm pro Stück/Packung]
// Grobe Werte aus deutschen Supermärkten – reichen für eine Schätzung, keine exakte Abrechnung.
const PRICES = {
  feta: [10, 200], mozzarella: [8, 125], parmesan: [25, 100], frischkäse: [8, 200], käse: [12, 200], milch: [1.1, 1000],
  haferdrink: [1.9, 1000], joghurt: [2.5, 500], quark: [3, 250], sahne: [4.5, 200], butter: [9, 250],
  eier: [5, 60], hähnchen: [10, 300], hackfleisch: [9, 400], steak: [25, 250], fleisch: [12, 300], lachs: [25, 250], fisch: [18, 250],
  cherrytomaten: [5, 250], tomaten: [3.5, 100], zucchini: [2.5, 300], paprika: [4, 180], gurke: [2, 400], spinat: [8, 200],
  feldsalat: [15, 100], salat: [5, 300], karotten: [1.5, 100], kartoffeln: [1.5, 150], zwiebeln: [1.5, 100], knoblauch: [8, 50],
  champignons: [5, 250], pilze: [6, 250], beeren: [10, 250], äpfel: [2.5, 180], apfel: [2.5, 180], bananen: [1.8, 120],
  avocado: [6, 200], zitrone: [3, 100], kürbis: [2.5, 1000], tofu: [8, 200], brot: [4, 750], kichererbsen: [3, 400],
  linsen: [4, 500], bohnen: [3, 400], nudeln: [2, 500], reis: [2.5, 500], haferflocken: [1.5, 500], mehl: [1, 1000]
};
const PRICE_DEFAULT = [5, 150];

const MARKETS = ['REWE', 'EDEKA', 'ALDI', 'LIDL', 'Kaufland', 'Penny', 'Netto', 'Alnatura'];

// Beispieldaten: echte Wochenangebote gibt es nicht über eine offene Schnittstelle
const OFFERS = [
  { name: 'Zucchini', market: 'REWE', discount: '−35 %', price: '0,89 € / kg' },
  { name: 'Hähnchenbrustfilet', market: 'EDEKA', discount: '−28 %', price: '3,99 € / 500 g' },
  { name: 'Cherrytomaten', market: 'ALDI', discount: '−40 %', price: '0,99 € / 250 g' },
  { name: 'Feta', market: 'REWE', discount: '−25 %', price: '1,49 € / 150 g' },
  { name: 'Kichererbsen (Dose)', market: 'LIDL', discount: '−20 %', price: '0,69 € / 400 g' },
  { name: 'Lachsfilet', market: 'EDEKA', discount: '−30 %', price: '4,49 € / 300 g' },
  { name: 'Champignons', market: 'Kaufland', discount: '−30 %', price: '1,29 € / 400 g' },
  { name: 'Rote Linsen', market: 'Alnatura', discount: '−15 %', price: '1,99 € / 500 g' }
];

// Grundvorrat: zählt nie als fehlende Zutat
const PANTRY = ['wasser', 'öl', 'salz', 'pfeffer', 'oregano', 'gewürze', 'brühe', 'essig', 'zucker', 'zimt', 'knoblauch', 'zwiebeln', 'nudeln',
  'spaghetti', 'kräuter', 'paprikapulver', 'currypulver', 'chilipulver', 'chiliflocken', 'kreuzkümmel', 'kümmel', 'kurkuma', 'muskat', 'muskatnuss',
  'thymian', 'rosmarin', 'lorbeerblatt', 'backpulver'];

const DIETS = ['vegan', 'vegetarisch', 'pescetarisch', 'omnivor']; // von streng nach offen
const DIET_LABEL = { vegan: 'Vegan', vegetarisch: 'Vegetarisch', pescetarisch: 'Pescetarisch', omnivor: 'Alles' };
const MOODS = { leicht: 'Leicht', herzhaft: 'Herzhaft', suess: 'Süß' };
const MOOD_ICON = { leicht: '🥗', herzhaft: '🍲', suess: '🥞' };
const RATING = { 1: '😕', 2: '😐', 3: '🙂', 4: '😋', 5: '🤩' };

// Ernährung & Allergene werden aus den Zutatennamen abgeleitet.
// Schreibweise: '^ei' = Wort beginnt so, 'wein$' = Wort endet so, sonst reicht es, wenn der Text vorkommt.
// not = Wörter, die nur so aussehen (Butternut ist keine Butter) – sie werden vor der Prüfung entfernt.
const DAIRY = ['milch', 'käse', 'feta', 'mozzarella', 'parmesan', 'sahne', 'butter', 'joghurt', 'jogurt', 'quark', 'schmand', 'fraîche', 'fraiche', 'ricotta',
  'mascarpone', 'skyr', 'gouda', 'emmentaler', 'halloumi', 'pecorino', 'cheddar', 'camembert', 'gorgonzola', 'gruyère', 'padano', '^brie$', 'raclette',
  '^ghee', 'molke', 'kefir', 'burrata', 'rahm', 'tzatziki', 'yogurt', 'yoghurt', 'laktose', 'kasein', 'casein', 'crème', 'pesto'];
const NOT_DAIRY = ['butternut', 'butternuss', 'butterbohne', 'buttersalat', 'butterkohl', 'kakaobutter', 'sheabutter', 'milchsäure'];
const FISH = ['lachs', 'fisch', 'forelle', 'kabeljau', 'dorsch', 'scholle', 'seezunge', 'heilbutt', 'barsch', 'pangasius', 'tilapia', 'karpfen', 'hecht', 'sardelle', 'sardine',
  'makrele', '^hering', 'matjes', 'dorade', 'zander', 'anchovi', 'kaviar', 'surimi', 'worcester', 'dashi', '^aal$', '^tuna', 'bouillabaisse'];
const CRUSTACEANS = ['garnele', 'shrimp', 'scampi', 'crevette', 'krabbe', 'hummer', 'languste', 'krebs', 'krill', 'meeresfrücht', 'surimi', 'bouillabaisse'];
const MOLLUSCS = ['muschel', 'calamar', 'kalmar', 'tintenfisch', 'oktopus', 'octopus', 'pulpo', 'sepia', 'austern', '^schnecke', 'vongole', 'meeresfrücht'];
const NOT_MOLLUSCS = ['austernpilz', 'austernseitling', 'muschelnudel'];
const EGG = ['^ei$', '^eier', 'hühnerei', 'vollei', 'rührei', 'spiegelei', 'eigelb', 'eiweiß', 'eiklar', 'mayonnaise', '^mayo$', 'remoulade', 'aioli', 'hollandaise', 'omelett', 'baiser',
  'biskuit', 'spätzle'];
const NOT_EGG = ['eiertomate', '(?:erbsen|soja|weizen|milch|pflanzen|reis)eiweiß'];
const FOOD_KINDS = {
  meat: { words: ['hähnchen', 'hühnchen', 'hühner', '^huhn', 'geflügel', '^rind', 'schwein', 'fleisch', '^hack$', 'speck', 'schinken', 'wurst', 'würst', 'salami',
      '^lamm', '^pute', '^ente$', '^enten', '^gans$', '^gänse', '^kalb', 'chorizo', '^mett$', 'prosciutto', 'pancetta', 'gulasch', 'frikadelle', '^leber', 'bacon',
      'steak', '^schnitzel', 'kaninchen', '^hirsch', '^reh$', 'mortadella', 'gelatine', 'schmalz'],
    not: ['fleischtomate', 'fruchtfleisch', 'kürbisfleisch', 'fleischersatz', 'hühnerei', 'blumenkohlsteak', 'selleriesteak', '^rinde$'] },
  fish: { words: [...FISH, ...CRUSTACEANS, ...MOLLUSCS], not: NOT_MOLLUSCS },
  animal: { words: [...DAIRY, ...EGG, 'honig'], not: [...NOT_DAIRY, ...NOT_EGG, 'honigmelone'] }
};
// Die 14 kennzeichnungspflichtigen Allergene der EU (LMIV, Anhang II), danach häufige Unverträglichkeiten.
// Auch Produkte, in denen das Allergen meistens versteckt ist, zählen mit (Brühe → Sellerie, Curry → Senf): lieber einmal zu viel warnen.
// free = "…frei" oder "ohne …" im Namen hebt die Warnung auf, plant = vegane Varianten sind unbedenklich
const ALLERGIES = {
  gluten:   { label: 'Gluten',   words: ['nudel', 'pasta', 'spaghetti', 'penne', 'fusilli', 'tagliatelle', 'linguine', 'rigatoni', 'makkaroni', 'farfalle', 'lasagne',
      'gnocchi', 'ravioli', 'tortellini', 'spätzle', 'ramen', '^udon', 'mehl', 'brot', 'brötchen', 'baguette', 'toast', 'ciabatta', 'fladen', 'brezel', 'zwieback',
      'tortilla', 'wrap', '^naan', '^pita', 'burgerbun', 'couscous', 'bulgur', 'weizen', 'dinkel', 'roggen', 'gerste', 'graupen', 'grieß', 'hafer', 'müsli',
      'panier', 'seitan', 'teig', 'crouton', 'croûton', 'keks', 'cracker', 'sojasauce', 'sojasoße', 'bier$', 'malz', 'kuskus', 'grünkern', 'emmer$', 'einkorn', 'kamut', 'panko', 'brösel',
      'pizza', 'pfannkuchen', 'pancake', 'waffel', 'knödel', 'maultasche', 'strudel', 'kuchen', 'bagel', 'croissant'],
    not: ['reisnudel', 'glasnudel', 'zucchininudel', 'linsennudel', 'kichererbsennudel', 'linsenpasta', 'buchweizen', 'maismehl', 'reismehl', 'mandelmehl',
      'kichererbsenmehl', 'kokosmehl', 'kartoffelmehl', 'linsenmehl', 'kernmehl', 'maistortilla', 'reiswaffel', 'maiswaffel'] },
  nuesse:   { label: 'Nüsse',    words: ['nuss', 'nüsse', 'mandel', 'cashew', 'pistazie', 'marzipan', 'nougat', 'nutella', 'macadamia', 'pekan', 'pinien', 'kaschu', 'pesto'], free: 'nuss|nüsse', not: ['muskatnuss', 'kokosnuss', 'butternuss'] },
  milch:    { label: 'Milcheiweiß', words: DAIRY, not: NOT_DAIRY, plant: true },
  eier:     { label: 'Eier',     words: [...EGG, 'pfannkuchen', 'pancake', 'waffel', 'knödel', 'maultasche', 'brioche', 'quiche', 'tiramisu', 'frikadelle', 'tortellini', 'ravioli', 'carbonara'],
    not: [...NOT_EGG, 'reiswaffel', 'maiswaffel'], free: 'ei|eier', plant: true },
  erdnuesse: { label: 'Erdnüsse', words: ['erdnuss', 'erdnüsse', 'peanut', '^satay', '^saté'], free: 'erdnuss|erdnüsse' },
  soja:     { label: 'Soja',     words: ['soja', 'tofu', 'edamame', 'tempeh', '^miso', 'tamari'] },
  fisch:    { label: 'Fisch',    words: FISH, not: ['tintenfisch'], plant: true },
  krebstiere: { label: 'Krebstiere', words: CRUSTACEANS, plant: true },
  weichtiere: { label: 'Weichtiere', words: MOLLUSCS, not: NOT_MOLLUSCS, plant: true },
  sellerie: { label: 'Sellerie', words: ['sellerie', 'brühe', 'bouillon', 'suppengrün', 'suppengemüse', 'suppengewürz', 'fond$', '^maggi'] },
  senf:     { label: 'Senf',     words: ['senf', 'dijon', 'mostrich', 'mayonnaise', '^mayo$', 'remoulade', 'vinaigrette', 'curry'] },
  sesam:    { label: 'Sesam',    words: ['sesam', 'tahin', 'hummus', 'gomasio', 'halva', 'dukkah', 'zatar', 'za.atar', 'furikake'] },
  sulfite:  { label: 'Sulfite',  words: ['wein', 'balsamico', '^sekt$', 'prosecco', 'champagner', '^cidre', 'rosine', 'sultanine', 'trockenobst', 'trockenfrücht',
      'getrocknete aprikose', 'getrocknete feige', 'getrocknete tomate', 'meerrettich', 'sulfit'], not: ['schwein', 'weintraube'], free: 'sulfit|sulfite|schwefel' },
  lupine:   { label: 'Lupinen',  words: ['lupine'], free: 'lupinen?' },
  laktose:  { label: 'Laktose',  words: DAIRY, not: NOT_DAIRY, free: 'laktose|milch', plant: true },
  fruktose: { label: 'Fruktose', words: ['apfel', 'äpfel', 'birne', 'honig', '^mango', 'agave', 'traube', 'banane', 'dattel', 'rosine', '^feige'], not: ['mangold'] },
  histamin: { label: 'Histamin', words: ['tomate', 'spinat', 'käse', 'parmesan', 'wein', 'essig', 'salami', 'thunfisch', 'sauerkraut', 'avocado', 'sojasauce', 'sojasoße'], not: ['schwein'] }
};

const SHOP_CATS = [
  ['Obst & Gemüse', 'apfel äpfel banane zitrone orange beere avocado tomate gurke zucchini spinat salat paprika karotte möhre kartoffel zwiebel knoblauch pilz champignon kürbis ingwer lauch brokkoli kohl kräuter basilikum petersilie mais'],
  ['Kühlregal', 'milch haferdrink joghurt quark sahne butter käse feta mozzarella parmesan eier tofu hummus'],
  ['Fleisch & Fisch', 'hähnchen huhn fleisch rind hack steak schwein wurst schinken speck lachs fisch thunfisch garnele'],
  ['Vorrat', 'nudel pasta spaghetti reis mehl hafer müsli linsen kichererbsen bohnen couscous quinoa tortilla wrap kokos brühe passierte dose'],
  ['Gewürze & Öle', 'öl essig salz pfeffer zimt curry sojasauce senf ketchup pesto honig'],
  ['Brot & Snacks', 'brot brötchen toast baguette nüsse mandel chips schokolade keks'],
  ['Getränke', 'wasser saft tee kaffee limo cola bier wein']
].map(([name, words]) => [name, words.split(' ')]);

// Eigene Fotosammlung im Ordner bilder/ (Unsplash-Lizenz, Dateien: <Kategorie>-<Nummer>.webp).
// Kategorie: [Anzahl Fotos, Ernährung (Fleisch-Fotos nie bei vegetarischen Rezepten), Wörter im Titel, falls die KI keine Kategorie nennt]
// Wörter ohne Zeichen = Gerichtsart (geht vor), + = Hauptzutat, ~ = Beilage oder Zutat (zählt zuletzt)
const PHOTOS = {
  'pasta-tomate': [3, 'vegan', '~spaghetti napoli arrabbiata tomatennudeln tomatenpasta'],
  'bolognese': [2, 'vegan', 'bolognese hackfleischsoße'],
  'pasta-sahne': [3, 'vegan', 'sahnenudeln carbonara alfredo rahmnudeln käsenudeln sahnesoße'],
  'pasta-pesto': [3, 'vegan', 'pesto'],
  'pasta-gemuese': [3, 'vegan', '~pasta ~nudel ~penne ~fusilli ~tagliatelle ~linguine ~rigatoni ~farfalle spätzle'],
  'lasagne': [3, 'vegan', 'lasagne cannelloni'],
  'gnocchi': [3, 'vegan', 'gnocchi schupfnudel'],
  'risotto': [3, 'vegan', 'risotto graupotto'],
  'reispfanne': [3, 'vegan', '~reis paella nasi'],
  'curry': [5, 'vegan', 'curry masala korma'],
  'fleischcurry': [3, 'omnivor', 'hähnchencurry hähnchen-curry chicken-curry fleischcurry rindercurry'],
  'linsengericht': [3, 'vegan', '~linse dal dhal'],
  'cremesuppe': [3, 'vegan', 'suppe cremesuppe kürbissuppe kartoffelsuppe'],
  'tomatensuppe': [3, 'vegan', 'tomatensuppe gazpacho'],
  'gemuesesuppe': [3, 'vegan', 'gemüsesuppe minestrone nudelsuppe brühe'],
  'bohneneintopf': [2, 'vegan', 'eintopf bohneneintopf'],
  'gulasch': [3, 'omnivor', 'gulasch ragout schmortopf'],
  'chili': [2, 'vegan', 'chili'],
  'salat': [3, 'vegan', 'salat'],
  'nudelsalat': [3, 'vegan', 'nudelsalat pastasalat'],
  'kartoffelsalat': [2, 'vegan', 'kartoffelsalat'],
  'bowl': [3, 'vegan', 'bowl quinoa'],
  'gemuesepfanne': [3, 'vegan', '~pfanne ~gemüse wok ~brokkoli'],
  'asia-nudeln': [3, 'vegan', 'asia-nudeln asianudeln wok-nudeln mie-nudeln glasnudel'],
  'ramen': [3, 'vegan', 'ramen udon pho'],
  'ofengemuese': [3, 'vegan', 'ofengemüse ~blech ratatouille ~kürbis ofenmöhren'],
  'auflauf': [2, 'vegan', 'auflauf gratin überbacken'],
  'ofenkartoffeln': [3, 'vegan', '~kartoffel pommes wedges'],
  'kartoffelpueree': [2, 'vegan', 'kartoffelpüree kartoffelbrei stampf püree'],
  'ruehrei': [2, 'vegetarisch', 'rührei scramble'],
  'omelett': [2, 'vegetarisch', 'omelett frittata tortilla española'],
  'spiegelei': [2, 'vegetarisch', 'spiegelei'],
  'shakshuka': [3, 'vegetarisch', 'shakshuka'],
  'pizza': [2, 'vegan', 'pizza calzone'],
  'quiche': [3, 'vegan', 'quiche tarte'],
  'flammkuchen': [2, 'vegan', 'flammkuchen fladen focaccia'],
  'burger': [2, 'omnivor', 'burger'],
  'veggieburger': [2, 'vegan', 'veggieburger veggie-burger gemüseburger'],
  'sandwich': [3, 'vegan', 'sandwich ~toast panini stulle'],
  'avocadotoast': [3, 'vegan', 'avocadotoast avocado-toast avocadobrot avocado-brot'],
  'bruschetta': [3, 'vegan', 'bruschetta ~brot crostini'],
  'wrap': [2, 'vegan', 'wrap burrito quesadilla'],
  'tacos': [2, 'vegan', 'taco enchilada'],
  'fischfilet': [3, 'pescetarisch', '+fisch +kabeljau +forelle +dorade'],
  'lachs': [3, 'pescetarisch', '+lachs'],
  'garnelen': [3, 'pescetarisch', '+garnele +shrimp +scampi'],
  'haehnchen': [2, 'omnivor', '+hähnchen +hühnchen +pute'],
  'haehnchenpfanne': [2, 'omnivor', 'hähnchenpfanne hähnchen-pfanne geschnetzeltes'],
  'steak': [3, 'omnivor', '+steak +rind +schwein ~filet'],
  'hackbaellchen': [3, 'omnivor', 'hackbällchen frikadelle köttbullar'],
  'schnitzel': [2, 'omnivor', 'schnitzel cordon'],
  'wurst': [2, 'omnivor', '+wurst +würstchen'],
  'tofu': [2, 'vegan', '+tofu +tempeh'],
  'gefuelltes-gemuese': [2, 'vegan', 'gefüllte'],
  'bratlinge': [2, 'vegan', 'bratling puffer rösti frikadellen'],
  'falafel': [2, 'vegan', 'falafel'],
  'couscous': [2, 'vegan', 'couscous bulgur taboulé'],
  'hummus-dip': [3, 'vegan', 'hummus dip aufstrich'],
  'teigtaschen': [2, 'vegan', 'gyoza maultasche ravioli tortellini teigtasche'],
  'knoedel': [2, 'vegan', 'knödel klöße'],
  'zucchini': [2, 'vegan', '~zucchini'],
  'pilzpfanne': [2, 'vegan', '~pilz ~champignon'],
  'pfannkuchen': [3, 'vegan', 'pfannkuchen pancake'],
  'crepes': [3, 'vegan', 'crêpe crepe'],
  'waffeln': [3, 'vegan', 'waffel'],
  'porridge': [3, 'vegan', 'porridge haferbrei oats grießbrei'],
  'muesli-joghurt': [3, 'vegan', 'müsli ~joghurt granola parfait'],
  'smoothie': [3, 'vegan', 'smoothie shake'],
  'ruehrkuchen': [3, 'vegan', 'kuchen bananenbrot'],
  'torte': [2, 'vegan', 'torte'],
  'apfelkuchen': [3, 'vegan', 'apfelkuchen strudel'],
  'schokokuchen': [2, 'vegan', 'schokokuchen schokoladenkuchen brownie'],
  'muffins': [3, 'vegan', 'muffin cupcake'],
  'kekse': [3, 'vegan', 'keks cookie plätzchen'],
  'obstsalat': [3, 'vegan', 'obstsalat ~obst ~früchte'],
  'schokocreme': [2, 'vegan', 'schokocreme mousse pudding ~schoko'],
  'dessert': [3, 'vegan', 'dessert panna ~quark ~creme'],
  'eis': [2, 'vegan', 'eiscreme sorbet nicecream'],
  'crumble': [2, 'vegan', 'crumble streusel'],
  'french-toast': [3, 'vegan', 'french ritter'],
  'milchreis': [2, 'vegan', 'milchreis']
};
// Die Einzeldatei zum Teilen hat keinen Bilder-Ordner und lädt die Fotos von der Website
const IMG = id => `${window.KLARA_BUILD ? 'https://moguenther.github.io/Technik/' : ''}bilder/${id}.webp`;

const RECIPES = [
  { id: 'r1', title: 'Zucchini-Feta-Pfanne mit Cherrytomaten', desc: 'Angebratener Feta, geschmorte Tomaten und frischer Knoblauch.',
    time: 15, mood: 'herzhaft', kcal: 380, price: '1,95 €', img: 'zucchini-1',
    ing: [['Zucchini', '1 mittelgroße'], ['Feta', '150 g'], ['Cherrytomaten', '200 g'], ['Knoblauch', '2 Zehen'], ['Olivenöl & Oregano', '2 EL']],
    steps: ['Zucchini in Scheiben schneiden, Knoblauch fein hacken.', 'Zucchini in Olivenöl 4–5 Min. scharf anbraten.',
      'Tomaten halbieren und mitbraten, bis sie aufplatzen.', 'Feta darüberbröckeln, mit Oregano, Salz und Pfeffer würzen, 2 Min. schmelzen lassen.'] },
  { id: 'r2', title: 'Zitronen-Hähnchen mit Pfannengemüse', desc: 'Zartes Hähnchen mit Zucchini, Tomaten und frischer Zitrone.',
    time: 20, mood: 'leicht', kcal: 420, price: '3,10 €', img: 'haehnchenpfanne-2',
    ing: [['Hähnchenbrust', '300 g'], ['Zucchini', '1 Stück'], ['Cherrytomaten', '150 g'], ['Zitrone', '½ Stück'], ['Zwiebeln', '1 kleine']],
    steps: ['Hähnchen in Streifen schneiden, mit Salz, Pfeffer und Zitrone marinieren.', 'In Öl 5–6 Min. goldbraun braten, herausnehmen.',
      'Zucchini und Zwiebeln anbraten, Hähnchen und Tomaten unterheben.'] },
  { id: 'r3', title: 'One-Pot Tomaten-Pasta', desc: 'Pasta mit Cherrytomaten, Zwiebeln und Kräutern – alles in einem Topf.',
    time: 15, mood: 'herzhaft', kcal: 460, price: '1,40 €', img: 'pasta-tomate-2',
    ing: [['Nudeln', '200 g'], ['Cherrytomaten', '250 g'], ['Zwiebeln', '1 Stück'], ['Knoblauch', '2 Zehen'], ['Feta', '50 g']],
    steps: ['Zwiebeln und Knoblauch hacken, Tomaten halbieren.', 'Nudeln, Gemüse, 450 ml Wasser und Salz in einen Topf geben.',
      '10–12 Min. köcheln lassen, mit Feta verfeinern.'] },
  { id: 'r4', title: 'Kichererbsen-Bowl mit Röst-Zucchini', desc: 'Geröstete Kichererbsen und mediterranes Gemüse auf Feldsalat.',
    time: 20, mood: 'leicht', kcal: 410, price: '1,80 €', img: 'bowl-2',
    ing: [['Kichererbsen (Dose)', '1 Dose'], ['Zucchini', '1 Stück'], ['Cherrytomaten', '150 g'], ['Feldsalat', '80 g'], ['Olivenöl & Gewürze', '2 EL']],
    steps: ['Kichererbsen mit Öl und Kreuzkümmel 10 Min. in der Pfanne rösten.', 'Zucchini scharf anbraten, Tomaten halbieren.',
      'Alles auf Feldsalat anrichten.'] },
  { id: 'r5', title: 'Shakshuka mit Feta', desc: 'Pochierte Eier in würziger Tomatensauce mit Schafskäse.',
    time: 15, mood: 'herzhaft', kcal: 390, price: '1,75 €', img: 'shakshuka-1',
    ing: [['Eier', '3 Stück'], ['Cherrytomaten', '300 g'], ['Feta', '80 g'], ['Zwiebeln', '1 Stück'], ['Knoblauch', '1 Zehe']],
    steps: ['Zwiebeln und Knoblauch anschwitzen, Tomaten 6 Min. sämig einkochen.', 'Mulden formen, Eier hineingeben.',
      'Feta darüberbröckeln und 5 Min. stocken lassen.'] },
  { id: 'r6', title: 'Zimt-Apfel-Porridge', desc: 'Cremige Haferflocken mit karamellisierten Äpfeln.',
    time: 10, mood: 'suess', kcal: 340, price: '0,95 €', img: 'porridge-1',
    ing: [['Äpfel', '1 großer'], ['Haferflocken', '60 g'], ['Haferdrink', '200 ml'], ['Zimt', '1 Prise']],
    steps: ['Apfel würfeln und mit Zimt kurz andünsten.', 'Haferflocken und Haferdrink zugeben, 3 Min. cremig rühren.'] },
  { id: 'r7', title: 'Lachs auf Feldsalat und Zucchini', desc: 'Kross gebratener Lachs mit frischem Feldsalat.',
    time: 18, mood: 'leicht', kcal: 450, price: '4,20 €', img: 'lachs-2',
    ing: [['Lachsfilet', '200 g'], ['Feldsalat', '100 g'], ['Zucchini', '1 kleine'], ['Zitrone', '½ Stück'], ['Olivenöl', '2 EL']],
    steps: ['Lachs trocken tupfen, auf der Hautseite 4–5 Min. braten, kurz wenden.', 'Zucchini mitbraten und auf Feldsalat mit Zitrone anrichten.'] },
  { id: 'r8', title: 'Kürbis-Kokos-Suppe', desc: 'Samtige Suppe aus Hokkaido mit Kokos und Ingwer.',
    time: 25, mood: 'herzhaft', kcal: 290, price: '1,60 €', img: 'cremesuppe-1',
    ing: [['Hokkaido-Kürbis', '½ Stück'], ['Kokosmilch', '200 ml'], ['Zwiebeln & Knoblauch', 'je 1'], ['Gemüsebrühe', '400 ml']],
    steps: ['Kürbis würfeln, mit Zwiebeln anrösten.', 'Mit Brühe und Kokosmilch 15 Min. weich kochen.', 'Fein pürieren, mit Muskat und Salz abschmecken.'] },
  { id: 'r9', title: 'Kürbis-Risotto mit Feta', desc: 'Cremiges Risotto mit geröstetem Kürbis und würzigem Feta.',
    time: 28, mood: 'herzhaft', kcal: 430, price: '2,30 €', img: 'risotto-2',
    ing: [['Hokkaido-Kürbis', '300 g'], ['Risotto-Reis', '180 g'], ['Feta', '80 g'], ['Zwiebeln', '1 Stück'], ['Gemüsebrühe', '500 ml']],
    steps: ['Kürbis würfeln, Zwiebeln in Öl anschwitzen.', 'Reis zugeben, glasig dünsten, nach und nach Brühe angießen.',
      '18–20 Min. unter Rühren garen, mit Feta verfeinern.'] },
  { id: 'r10', title: 'Hähnchen-Fajitas', desc: 'Würzige Hähnchenstreifen mit Gemüse in warmen Tortillas.',
    time: 20, mood: 'herzhaft', kcal: 490, price: '3,40 €', img: 'haehnchenpfanne-1',
    ing: [['Hähnchenbrust', '300 g'], ['Tortilla-Wraps', '4 Stück'], ['Zucchini', '1 Stück'], ['Cherrytomaten', '150 g'], ['Zwiebeln', '1 Stück']],
    steps: ['Hähnchen und Zucchini in Streifen schneiden, mit Paprikapulver scharf anbraten.', 'Tomaten und Zwiebeln kurz mitschmoren.',
      'In warme Tortillas füllen und aufrollen.'] },
  { id: 'r11', title: 'Bauern-Omelett mit Feta', desc: 'Fluffiges Omelett mit Tomaten, Zucchini und Feta.',
    time: 12, mood: 'herzhaft', kcal: 340, price: '1,50 €', img: 'omelett-1',
    ing: [['Eier', '3 Stück'], ['Cherrytomaten', '100 g'], ['Zucchini', '½ kleine'], ['Feta', '60 g'], ['Zwiebeln', '½ Stück']],
    steps: ['Zwiebeln und Zucchini anbraten, Tomaten halbieren.', 'Eier verquirlen, darübergießen, bei milder Hitze stocken lassen.',
      'Feta darüberbröckeln und zusammenklappen.'] },
  { id: 'r12', title: 'Rotes Linsen-Curry mit Spinat', desc: 'Cremiges Curry mit Kokosmilch, Linsen und frischem Spinat.',
    time: 25, mood: 'herzhaft', kcal: 470, price: '1,70 €', img: 'linsengericht-3',
    ing: [['Rote Linsen', '150 g'], ['Kokosmilch', '200 ml'], ['Spinat', '100 g'], ['Currypaste', '1 EL'], ['Zwiebeln', '1 Stück']],
    steps: ['Zwiebeln anschwitzen, Currypaste kurz mitrösten.', 'Linsen, Kokosmilch und 300 ml Wasser zugeben, 15 Min. köcheln.',
      'Spinat unterheben, bis er zusammenfällt, mit Salz abschmecken.'] },
  { id: 'r13', title: 'Gemüse-Reispfanne mit Tofu', desc: 'Knuspriger Tofu mit Paprika, Karotten und Sojasauce.',
    time: 20, mood: 'herzhaft', kcal: 440, price: '1,90 €', img: 'reispfanne-3',
    ing: [['Reis', '150 g'], ['Tofu', '200 g'], ['Paprika', '1 Stück'], ['Karotten', '2 Stück'], ['Sojasauce', '2 EL']],
    steps: ['Reis kochen.', 'Tofu würfeln und in Öl knusprig braten.', 'Gemüse dazugeben, mit Reis und Sojasauce durchschwenken.'] },
  { id: 'r14', title: 'Ofengemüse mit Kräuterquark', desc: 'Geröstete Kartoffeln und Gemüse mit kühlem Kräuterquark.',
    time: 40, mood: 'herzhaft', kcal: 420, price: '1,60 €', img: 'ofengemuese-1',
    ing: [['Kartoffeln', '500 g'], ['Paprika', '1 Stück'], ['Zucchini', '1 Stück'], ['Quark', '250 g'], ['Olivenöl & Kräuter', '3 EL']],
    steps: ['Ofen auf 220 °C vorheizen, Gemüse und Kartoffeln würfeln.', 'Mit Öl, Salz und Kräutern 30 Min. rösten.',
      'Quark mit Kräutern, Salz und Pfeffer verrühren und dazu servieren.'] },
  { id: 'r15', title: 'Bananen-Pancakes', desc: 'Fluffige Pancakes mit reifen Bananen – perfekt für braune Bananen.',
    time: 15, mood: 'suess', kcal: 380, price: '0,90 €', img: 'pfannkuchen-1',
    ing: [['Bananen', '2 reife'], ['Eier', '2 Stück'], ['Mehl', '100 g'], ['Milch', '150 ml']],
    steps: ['Bananen zerdrücken, mit Eiern, Mehl und Milch verrühren.', 'Kleine Pancakes in Butter von beiden Seiten goldbraun backen.'] },
  { id: 'r16', title: 'Griechischer Bauernsalat', desc: 'Knackige Gurke, Tomaten, Paprika und Feta.',
    time: 10, mood: 'leicht', kcal: 320, price: '2,20 €', img: 'salat-2',
    ing: [['Gurke', '1 Stück'], ['Cherrytomaten', '200 g'], ['Paprika', '1 Stück'], ['Feta', '100 g'], ['Olivenöl & Oregano', '2 EL']],
    steps: ['Gemüse grob schneiden.', 'Mit Öl, Oregano, Salz und Pfeffer anmachen, Feta darüberbröckeln.'] },
  { id: 'r17', title: 'Spaghetti Bolognese', desc: 'Der Klassiker mit Hackfleisch und langsam geköchelter Tomatensauce.',
    time: 35, mood: 'herzhaft', kcal: 620, price: '2,60 €', img: 'bolognese-1',
    ing: [['Hackfleisch', '250 g'], ['Nudeln', '250 g'], ['Passierte Tomaten', '500 g'], ['Karotten', '1 Stück'], ['Zwiebeln', '1 Stück']],
    steps: ['Zwiebeln und Karotten fein würfeln, mit dem Hack krümelig braten.', 'Tomaten zugeben, 20 Min. köcheln lassen.',
      'Nudeln kochen und mit der Sauce servieren.'] },
  { id: 'r18', title: 'Avocado-Toast mit Spiegelei', desc: 'Geröstetes Brot, cremige Avocado und ein Ei obendrauf.',
    time: 10, mood: 'leicht', kcal: 410, price: '1,80 €', img: 'avocadotoast-3',
    ing: [['Brot', '2 Scheiben'], ['Avocado', '1 Stück'], ['Eier', '2 Stück'], ['Zitrone', '½ Stück']],
    steps: ['Brot rösten, Avocado mit Zitrone, Salz und Pfeffer zerdrücken.', 'Spiegeleier braten und auf die Avocado-Brote legen.'] },
  { id: 'r19', title: 'Joghurt-Bowl mit Beeren', desc: 'Joghurt mit Beeren, Haferflocken und etwas Honig.',
    time: 5, mood: 'suess', kcal: 300, price: '1,60 €', img: 'muesli-joghurt-3',
    ing: [['Joghurt', '250 g'], ['Beeren', '100 g'], ['Haferflocken', '30 g'], ['Honig', '1 TL']],
    steps: ['Joghurt in eine Schale geben.', 'Mit Beeren, Haferflocken und Honig toppen.'] },
  { id: 'r20', title: 'Pilz-Rahm-Pasta', desc: 'Gebratene Champignons in cremiger Sauce mit Parmesan.',
    time: 20, mood: 'herzhaft', kcal: 560, price: '2,10 €', img: 'pasta-sahne-1',
    ing: [['Nudeln', '200 g'], ['Champignons', '250 g'], ['Sahne', '150 ml'], ['Parmesan', '30 g'], ['Zwiebeln', '1 Stück']],
    steps: ['Nudeln kochen.', 'Pilze und Zwiebeln kräftig anbraten, mit Sahne ablöschen.', 'Nudeln unterheben, mit Parmesan bestreuen.'] },
  { id: 'r21', title: 'Chili sin Carne', desc: 'Würziges Bohnen-Chili mit Mais und Paprika.',
    time: 30, mood: 'herzhaft', kcal: 480, price: '1,50 €', img: 'chili-2',
    ing: [['Kidneybohnen', '1 Dose'], ['Mais', '1 kleine Dose'], ['Paprika', '1 Stück'], ['Passierte Tomaten', '400 g'], ['Zwiebeln', '1 Stück']],
    steps: ['Zwiebeln und Paprika anbraten, mit Chili und Kreuzkümmel würzen.', 'Tomaten, Bohnen und Mais zugeben, 20 Min. köcheln.',
      'Mit Reis oder Brot servieren.'] }
];
