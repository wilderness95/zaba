# Fejlesztési terv – Étrendtervező

Környezet: Windows 11, Node 24.14, npm 11.9, git 2.52. A mappa egyelőre üres (csak `docs/`).

## 1. Mappastruktúra

```
zaba/
├─ src/app/                    # Expo Router képernyők (csak UI)
│  ├─ _layout.tsx              # DB inicializálás, seed, providerek
│  ├─ (tabs)/
│  │  ├─ index.tsx             # „Ma” nézet
│  │  ├─ plan.tsx              # heti terv
│  │  ├─ shopping.tsx          # bevásárlólista
│  │  ├─ pantry.tsx            # készlet
│  │  └─ settings.tsx          # beállítások
│  ├─ pantry/add.tsx           # kézi + szabad szöveges felvitel
│  ├─ products/                # kedvenc termékek lista + szerkesztés
│  └─ recipe/[id].tsx          # recept részletei
├─ src/
│  ├─ domain/                  # TISZTA TypeScript, nincs React/DB függőség → Jest
│  │  ├─ types.ts              # Ingredient, Recipe, PantryItem, Settings, Plan…
│  │  ├─ units.ts              # mértékegység-átváltás (db ↔ g, ml ↔ g)
│  │  ├─ portions.ts           # adagszám (felnőtt + gyerek × 0,5)
│  │  ├─ planner/
│  │  │  ├─ MealPlanner.ts     # interfész (később AI-implementáció is ide jön)
│  │  │  ├─ RuleBasedPlanner.ts
│  │  │  ├─ simulate.ts        # napi készlet-szimuláció (FEFO)
│  │  │  ├─ constraints.ts     # kemény korlátok
│  │  │  ├─ scoring.ts         # pontozás, súlyok
│  │  │  ├─ search.ts          # beam search + lokális javítás
│  │  │  └─ shopping.ts        # kiszerelésre kerekítés, bevásárlólista
│  │  └─ parser/
│  │     └─ textParser.ts      # „2 csirkemell, fél kg krumpli” → tételek
│  ├─ db/
│  │  ├─ schema.ts             # Drizzle séma
│  │  ├─ client.ts             # expo-sqlite kapcsolat (natív + web)
│  │  ├─ migrations/           # drizzle-kit által generált
│  │  └─ repositories/         # interfészek + SQLite implementáció
│  ├─ seed/loadSeed.ts         # JSON → DB (idempotens, felhasználói adatot nem ír felül)
│  ├─ services/                # domain + repository összekötése (pl. cookMeal, replan)
│  └─ ui/                      # közös komponensek
├─ seed/                       # ingredients.json, recipes.json, substitution_groups.json, products.json
├─ docs/
└─ CLAUDE.md
```

Alapelv: **a tervező csak sima objektumokat kap és ad vissza**. A DB-t a `services` réteg olvassa ki,
és ugyanez a réteg menti a terv eredményét. Így a tervező gyorsan, DB nélkül tesztelhető, és később
cserélhető AI-ra.

## 2. Adatbázis

- **Drizzle ORM + expo-sqlite**, migrációk a `drizzle-kit`-tel generálva, `useMigrations` futtatja induláskor.
- Táblák: a specifikáció adatmodellje szerint (`ingredients`, `products`, `pantry_items`, `recipes`,
  `recipe_ingredients`, `substitution_groups`, `meal_plans`, `planned_meals`, `shopping_items`, `settings`).
  A tömbmezők (aliases, steps, equipment, tags) JSON szövegként tárolódnak.
- Minden rekord: UUID (`text` PK), `created_at`, `updated_at`. A seed rekordoknak stabil slug id-ja van
  (pl. `tejfol`), és `source = 'seed' | 'user'` mezőjük, így az újratöltés csak a seed sorokat frissíti.
- Repository interfészek (`PantryRepo`, `RecipeRepo`, `PlanRepo`…) a `src/db/repositories`-ban.

**Web:** az expo-sqlite a weben WebAssembly-vel fut (OPFS tárolás). Ehhez a Metro config kiegészítése
kell (`.wasm` asset), és a dev szervernek COOP/COEP fejléceket kell küldenie. Ezt az 1. lépésben azonnal
kipróbálom, mielőtt bármi más épülne rá.

**B terv, ha a web nem megy stabilan:** a repository interfészek mögé egy `sql.js` (memóriában futó SQLite,
IndexedDB-be mentve) implementáció kerül a webre. A natív oldal változatlan marad, és a domain-kódot nem érinti.

## 3. A szabályalapú tervező

### Belső reprezentáció
- Minden mennyiséget az alapanyag `default_unit`-jára normalizálunk (g / ml / db). Az átváltás
  `unit_weight_g` és `density` alapján történik, és ha nem váltható, az hiba a seedben (teszt is ellenőrzi).
- Készlet = **tételek (lot)** listája: `{ingredientId, qty, expiresDay, opened}`. Felhasználás FEFO szerint
  (a hamarabb lejárót előbb).
- Fűszerek (`is_staple` + szintalapú): mennyiséget nem vonunk le, csak a „van / elfogyott” számít.

### Pszeudokód
```
plan(input):
  servings = adults + children * childRatio
  slots = for day in 0..N-1, for mealType in settings.mealTypes → (day, mealType)
  beam = [ initialState(pantry, lockedMeals) ]

  for slot in slots:
    next = []
    for state in beam:
      if state.hasLeftoverFor(slot):            # tervezett maradék (pl. másnapi ebéd)
        next.push(state.eatLeftover(slot)); continue
      for recipe in topCandidates(state, slot, K=8):
        s = state.clone()
        cookServings = servings
        if allowLeftovers && recipe.leftoverFriendly && dayCookingTimeAllows:
          maybe also branch with cookServings = servings * 2 → leftover for next lunch
        resolved = resolveIngredients(recipe, s.pantry)   # helyettesítő csoport → a leghamarabb lejáró tag
        missing → s.buy(roundUpToPackage(missing))        # kedvenc termék kiszerelése, a felesleg lot lesz
        s.consume(resolved)                               # FEFO
        if violatesHardConstraints(s, slot): skip
        s.score += incrementalScore(s, recipe)
        next.push(s)
    beam = bestBy(next, partialScore, width=20)
    expireLots(beam, day)                                 # a lejárt tételek pazarlásnak számítanak

  best = bestBy(beam, finalScore)
  best = localImprove(best, timeBudget=1.5s)              # recept csere / két nap felcserélése, teljes újraszimulálással
  return { meals, shoppingList: best.purchases, pantryByDay, summary, warnings }
```

### Kemény korlátok
Allergia vagy kizárt alapanyag, hiányzó eszköz, lejárt alapanyag felhasználása, a napi aktív főzési idő
túllépése (a maradékevés 0 perc), az étkezési típus egyezése.

### Pontozás (alacsonyabb = jobb, a súlyok konfigurálhatók)
| Tag | Súly (kezdő) | Mit büntet / jutalmaz |
|---|---|---|
| Pazarlás | 100 | a lejárt vagy az időszak végén maradó romlandó mennyiség × egységár (Ft-érték) |
| Lejárat közeli bónusz | −20 | olyan tétel felhasználása, ami 2 napon belül lejár |
| Vásárlás | 10 | új tétel darabszáma + költsége |
| Költségkeret | 5 | a keret feletti Ft |
| Kalória | 3 | a ±100 kcal-on túli eltérés naponta |
| Változatosság | 2 | ugyanaz a recept vagy fő alapanyag egymás utáni napokon |

Az `is_staple` tételek (pl. liszt, olaj) nem számítanak pazarlásnak, ha az időszak végén megmaradnak.

### Tesztek (Jest)
Kis, kézzel írt fixture-ökkel:
- Egy lejáró tejföl → a terv felhasználja.
- A kiszerelés felesleget a terv későbbi napokon elhasználja.
- Allergén alapanyag soha nem szerepel.
- A maradék megjelenik a másnapi ebédben.
- A gyerekadag 0,5-tel számol.
- 7 napos tervnél 80 recepten a futásidő 2 mp alatt van.

## 4. MVP lépések és ellenőrzés

| # | Elkészül | Így ellenőrzöd |
|---|---|---|
| 1 | Expo projekt (TS strict, Expo Router, tabok), Drizzle + expo-sqlite natívan és weben, migráció, seed betöltés 30–50 alapanyaggal és 8 recepttel, CLAUDE.md, git | `npx expo start --web` → a „Receptek” szám kiírva a Ma oldalon, újratöltés után is megmarad |
| 2 | Alapanyag-szótár, készlet (lista helyek szerint, kézi felvitel autocomplete-tel, szerkesztés, törlés, lejárat jelzése), kedvenc termékek CRUD | Felveszel egy tejfölt lejárattal, megjelenik, piros, ha közel a lejárat |
| 3 | Beállítások képernyő (háztartás, étkezések, főzési idő, eszközök, allergiák, keret, kalória, napok) | Az értékek mentődnek és visszatöltődnek |
| 4 | Domain: egységek, adagok, tervező + tesztek; „Terv készítése” gomb, heti nézet, bevásárlólista (kipipálás → készlet) | `npm test` zöld; a terv minden napra ad ételt, és a lista kiszerelésben számol |
| 5 | „Ma” nézet: Megfőztem / Csere / Kihagyom / Maradt X adag | A „Megfőztem” után a készlet csökken |
| 6 | Újratervezés (a megfőzött és zárolt étkezések megmaradnak) | Készletváltozás után új terv, a múlt napok változatlanok |
| 7 | Szabad szöveges felvitel + jóváhagyó lista | „2 csirkemell, fél kg krumpli, 1 tejföl” → 3 helyes tétel |
| 8 | Open Food Facts keresés név és vonalkód alapján, szkennelés mobilon | Egy valódi vonalkód kitölti a kalóriát |
| 9 | Blokkfotó OCR (natív: ML Kit, web: Tesseract.js) | Egy blokkfotóból jóváhagyó lista lesz |

Minden lépés végén: `npm run typecheck`, `npm test`, a webes indítás, egy rövid „mit próbálj ki” leírás,
és (ha kéred) egy commit.

## 5. Nyitott kérdések (a te döntésed)

1. **Vásárlás ütemezése:** egy bevásárlás az időszak elején, vagy hosszabb tervnél (6+ nap) legyen egy
   második, félidei bevásárlás is a friss áruknak? *Javaslat: alapból egy, opcionálisan félidei.*
2. **Alapértelmezett étkezések:** mit tervezzen alapból? *Javaslat: ebéd + vacsora; a reggeli és a nasi
   bekapcsolható, és azokhoz egyszerű, 0–10 perces receptek kellenek.*
3. **Maradék felhasználása:** a maradékétel mindig a másnapi ebéd legyen, vagy bármelyik étkezés
   a `max_leftover_days` napon belül? *Javaslat: bármelyik ebéd vagy vacsora a határidőn belül, a másnapi ebéd előnyben.*
4. **UI-könyvtár:** *Javaslat: React Native Paper (kész, egységes komponensek, weben is jól megy).*
   Alternatíva: saját minimalista komponensek.
5. **Git:** inicializáljam a repót, és MVP-lépésenként commitoljak?
6. **Android emulátor vagy telefon:** most csak weben tesztelünk, vagy telepítsük az Expo Go-t a telefonodra
   is (ez a legegyszerűbb, emulátor nem kell)?
