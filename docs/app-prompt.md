# Feladat: Étrendtervező és „hűtő-kiürítő” alkalmazás (React Native, web + mobil)

## Cél
Készíts egy alkalmazást, ami megtervezi helyettem a mindennapi főzést. Megadom, mi van itthon,
és az app ebből egy megadott időszakra étrendet készít. Fontossági sorrendben:
1. **Pazarlásmentesség (a legfontosabb):** minden meglévő és megvásárolt alapanyag elfogyjon,
   semmi ne romoljon meg.
2. Minden napra legyen kész terv, ne kelljen azon gondolkodnom, mit főzzek.
3. Számoljon a maradékokkal: a kiszerelés miatt megmaradó részt (fél tejföl, 3 tortilla)
   és a megmaradt kész ételt is tervezze be a következő napokra.
4. Mondja meg, mit kell még venni, egyetlen bevásárlólistában.
5. Vegye figyelembe a költségkeretet és a kalóriacélt. Ezek másodlagosak a pazarlásmentességhez képest.

**Fontos:** az alkalmazás NEM hív AI-t vagy LLM-et. A tervezés determinisztikus, szabályalapú
algoritmussal történik egy helyi recept- és alapanyag-adatbázisból. Az architektúra viszont
legyen úgy kialakítva, hogy később egy AI-alapú tervező is beköthető legyen egy közös
interfész mögé (pl. `MealPlanner` interfész, `RuleBasedPlanner` implementáció).

## Technológia
- **React Native + Expo**, egy kódbázis, ami fut weben (Expo Web) és telefonon (Android/iOS).
- TypeScript.
- Helyi adatbázis: **SQLite** (`expo-sqlite`, a weben is működő változattal). Ha a weben ez
  problémás, legyen egy adatbázis-absztrakciós réteg (repository pattern), amivel a tárolás cserélhető.
- ORM vagy migrációk: pl. Drizzle ORM. Legyen verziózott sémamigráció.
- Egy felhasználó, egy eszköz, bejelentkezés nélkül. Később jöhet szinkron, ezért minden
  rekordnak legyen UUID-je, `created_at` és `updated_at` mezője.
- Navigáció: Expo Router. A felület magyar nyelvű, mobilra optimalizált, de weben is használható.
- A logika (tervező, mértékegység-átváltás, szövegfeldolgozás) a UI-tól független, unit-tesztelt
  modul legyen (Jest).

## Ősfeltöltés (seed)
- Az app első indításkor JSON seed fájlokból tölti fel az adatbázist:
  `seed/ingredients.json`, `seed/recipes.json`, `seed/substitution_groups.json`, `seed/products.json`.
- A seed formátuma a lenti adatmodellt követi (lásd még: `docs/seed-prompt.md`). A fájlokat később
  én generálom és bővítem, ezért legyen import/újratöltés funkció is (a felhasználói adatokat nem írja felül).
- Kezdésnek készíts 5–10 példareceptet és 30–50 alapanyagot, hogy működjön az app.

## Fő funkciók

### 1. Készlet (hűtő, fagyasztó, kamra)
- Tétel: alapanyag (az alapanyag-szótárból), mennyiség, mértékegység (g, ml, db, csomag),
  lejárati dátum, felbontás dátuma, tárolás helye.
- Az alapanyagokat (só, olaj, liszt, fűszerek) is kövesse. Fűszereknél elég a durva szint
  (van / kevés / elfogyott), ha a pontos mennyiség nem ismert.
- **Háromféle felvitel:**
  1. Kézi űrlap, alapanyag-kereséssel (autocomplete).
  2. Szabad szöveg: pl. „2 csirkemell, fél kg krumpli, 1 tejföl, 3 tojás”. Szabályalapú
     feldolgozó alakítsa át tételekké: számok, törtek („fél”, „másfél”), mértékegységek és
     szinonimák felismerése az alapanyag-szótár alias listája alapján. A felismert tételeket
     jóváhagyás előtt szerkeszthető listában mutassa.
  3. Blokkfotó: OCR (mobilon pl. ML Kit szövegfelismerés, weben Tesseract.js), majd ugyanaz
     a szövegfeldolgozó és jóváhagyó lista. Ez lehet későbbi fázis, de az interfész legyen
     előkészítve.
- Ha egy ételt megfőztem, a készlet automatikusan csökken.
- Felbontás után a lejárat az alapanyag `shelf_life_opened_days` értéke szerint rövidül.

### 2. Kedvenc termékek (termékkatalógus)
- Olyan termékek, amiket szívesen veszek (pl. tejföl 330 g, tortilla 6 db/csomag).
- Mezők: név, kapcsolt alapanyag, kiszerelés (mennyiség + egység), ár (Ft), kalória és makrók
  (100 g-ra vagy darabra), vonalkód (opcionális), kedvenc jelölés.
- **A kalóriaadat kétféleképpen kerülhet be:** kézzel, vagy az **Open Food Facts** adatbázisból
  (keresés név vagy vonalkód alapján, mobilon vonalkód-szkennelés a kamerával). Ehhez kell
  internet, ez az egyetlen külső hívás, és opcionális.
- A tervező a kedvenc termékeket részesíti előnyben, a bevásárlólistán pedig valódi
  kiszerelésben számol (1 db 330 g-os tejföl). A felesleget előre betervezi a következő napokra.

### 3. Beállítások
- Háztartás: felnőttek és gyerekek száma. **Egy gyerekadag = 0,5 felnőttadag** (a szorzó
  beállítható).
- Tervezett étkezések kiválasztása: reggeli / ebéd / vacsora / nasi.
- Napi főzési idő: alapértelmezés **30–60 perc**, beállítható. Egy nagyobb főzésből lehet több
  napra adag.
- **Maradékétel engedélyezett** (alapból igen): nagyobb adag főzése, amiből másnap ebéd lesz.
- Allergiák, kerülendő alapanyagok, diéták: megadhatók, alapból nincs.
- Konyhai eszközök: alapból sütő, mikró és airfryer van, a lista szerkeszthető. Olyan
  receptet nem ajánl, amihez hiányzó eszköz kell.
- Költségkeret (Ft/hét), opcionális.
- Kalóriacél (kcal/nap/felnőtt), opcionális. **Tűréshatár: ±100 kcal.** Ha a terv ennél
  többel eltér, attól még elfogadható, de jól láthatóan jelezze.
- Tervezési időszak: **alapból 7 nap, minimum 2 nap**, beállítható.

### 4. Étrend generálása (szabályalapú)
**Bemenet:** a készlet, a kedvenc termékek, a receptadatbázis, a beállítások, a kezdőnap
és a napok száma.

**Kimenet napokra bontva:** étkezésenként a recept, az adagszám, a felhasznált hozzávalók
(forrás: készlet / vásárlás / maradék), az elkészítési idő, a kalória és a költség.
Minden nap végén a várható készlet. A végén bevásárlólista és összesítés.

**Kemény korlátok (soha ne sértse meg):**
- Allergia vagy kerülendő alapanyag nem szerepelhet.
- A recepthez szükséges eszköz rendelkezésre áll.
- Egy alapanyagot csak a lejárata előtt tervezhet felhasználni.
- A napi aktív főzési idő a beállított keretben marad.

**Pontozás (puha célok, súlyozva, a súlyok konfigurálhatók):**
1. **Pazarlás (legnagyobb súly):** büntetés minden alapanyagért, ami a lejáratáig vagy
   az időszak végéig nem fogy el. A hamarosan lejáró tételek felhasználása bónuszt kap.
2. Új vásárlások száma és költsége: minél kevesebb új tétel, annál jobb. Ha valamit meg kell
   venni, a kiszerelés teljes mennyiségét lehetőleg használja fel.
3. Költségkeret: büntetés a keret túllépéséért.
4. Kalória: büntetés a ±100 kcal-on túli eltérésért.
5. Változatosság: ugyanaz a recept ne kerüljön egymás utáni napokra (kivéve a tervezett
   maradékot), és ne legyen túl sok azonos fő alapanyag egymás után.

**Algoritmus-javaslat:**
- Szimuláld a napokat időrendben: a készlet a nap elején → a recept felhasznál →
  a megmaradó készlet (és a maradékétel) lesz a következő nap kiindulása.
- Kiindulásnak elég egy mohó választás előretekintéssel, vagy egy beam search (pl. a 20 legjobb
  részleges terv). Ezt kövesse egy lokális javítás (két nap receptjének cseréje, egy recept
  lecserélése), ha az javít a pontszámon.
- A recepteknek legyen rugalmas hozzávalója (opcionális vagy helyettesíthető tétel, pl.
  „bármilyen sajt”, „maradék zöldség”), mert ez sokat segít a maradékok eltüntetésében.
- Mértékegység-átváltás (db ↔ g, ml ↔ g) az alapanyag-szótár `unit_weight_g` és
  `density` mezői alapján.
- Legyen gyors, mobilon is legfeljebb néhány másodperc alatt fusson le.

**Összesítés:** teljes költség, napi kalória (célhoz képest), új vásárlások, a terv végén
maradó készlet (ideálisan csak a tartós alapanyagok), figyelmeztetések, pl.
„A brokkoli lejár, mielőtt felhasználható lenne”.

### 5. Bevásárlólista
- A hiányzó tételek a kedvenc termékek kiszerelésére kerekítve, ezek híján az alapanyag
  szokásos kiszerelésére.
- Kategóriák szerint csoportosítva, becsült végösszeggel.
- Kipipálható. Ami ki van pipálva, az bekerül a készletbe (az ár módosítható).

### 6. „Ma” nézet (kezdőképernyő)
- A mai étkezések a hozzávalókkal és a lépésekkel.
- Gombok:
  - **Megfőztem:** levonja a készletből, a többletadagot maradékként rögzíti.
  - **Csere:** alternatív recepteket ajánl a mai napra, és újratervezi a hátralévő napokat.
  - **Kihagyom:** újratervezi a hátralévő napokat.
  - **Maradt belőle X adag:** a maradék bekerül a tervbe.
- Lejárati figyelmeztetések.

### 7. Újratervezés
- Ha változik a készlet, a hátralévő napok újragenerálhatók. A megfőzött és a zárolt
  (lakattal jelölt) étkezések nem változnak.

## Adatmodell (minimum)
- **Ingredient:** id, name, aliases[], category, default_unit, unit_weight_g, density,
  shelf_life_days, shelf_life_opened_days, storage, is_staple, typical_package_qty,
  kcal_per_100, protein, carbs, fat, avg_price_huf_per_unit
- **Product:** id, ingredient_id, name, package_qty, unit, price_huf, kcal_per_100,
  protein, carbs, fat, barcode, favorite
- **PantryItem:** id, ingredient_id, product_id?, qty, unit, expires_at, opened_at, location
- **Recipe:** id, name, servings, active_minutes, total_minutes, equipment[], tags[],
  meal_types[], diet_flags[], steps[], leftover_friendly (bool), max_leftover_days
- **RecipeIngredient:** recipe_id, ingredient_id | substitution_group, qty, unit, optional (bool)
- **SubstitutionGroup:** id, name (pl. „sajt”, „levélzöld”), ingredient_ids[]
- **MealPlan:** id, start_date, days, status, score, summary_json
- **PlannedMeal:** id, plan_id, date, meal_type, recipe_id, servings, is_leftover_of?,
  locked, status (planned/cooked/skipped)
- **ShoppingItem:** id, plan_id, ingredient_id, product_id?, packages, qty, cost_huf, checked
- **Settings:** adults, children, child_portion_ratio, meal_types[], cooking_minutes_min/max,
  allow_leftovers, allergies[], excluded_ingredients[], diets[], equipment[],
  weekly_budget_huf?, kcal_target?, kcal_tolerance (100), default_plan_days (7), min_plan_days (2)

## MVP sorrend
1. Projektváz (Expo, TypeScript, SQLite, migrációk, seed betöltés)
2. Alapanyag-szótár, készlet és kedvenc termékek (kézi felvitel)
3. Beállítások
4. Szabályalapú tervező + unit-tesztek + bevásárlólista
5. „Ma” nézet: Megfőztem / Csere / Kihagyom / Maradt
6. Újratervezés
7. Szabad szöveges felvitel
8. Open Food Facts keresés és vonalkód-szkennelés
9. Blokkfotó (OCR)

Később: AI-alapú tervező a `MealPlanner` interfész mögött, több eszköz közötti szinkron,
lejárati értesítések.
