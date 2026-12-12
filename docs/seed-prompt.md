# Ősfeltöltés generálása (bármelyik AI-chatben futtatható)

Tipp: futtasd részletekben (pl. 30 alapanyag vagy 20 recept egyszerre), és mindig add meg
az előző körök id-jait, hogy a receptek csak létező alapanyagokra hivatkozzanak.

```
Készíts JSON seed adatokat egy magyar étrendtervező apphoz. Három fájl kell:

1. ingredients.json: kb. 150 gyakori magyar bolti alapanyag. Mezők: id (slug), name, aliases
   (szinonimák, ragozott és köznyelvi alakok, pl. "krumpli", "burgonya"), category, default_unit
   (g/ml/db), unit_weight_g (darabos tételnél), density (folyadéknál), shelf_life_days,
   shelf_life_opened_days, storage (fridge/freezer/pantry), is_staple, typical_package_qty,
   kcal_per_100, protein, carbs, fat, avg_price_huf_per_unit (2026-os becslés).

2. recipes.json: kb. 80 hétköznapi recept, legfeljebb 60 perc aktív idővel. Legyen köztük
   magyaros, mexikói (tortilla), olasz, ázsiai, valamint gyors reggelik és nasik. Mezők: id, name,
   servings, active_minutes, total_minutes, equipment (oven/microwave/airfryer/stovetop),
   meal_types, tags, diet_flags, leftover_friendly, max_leftover_days, steps (rövid lépések),
   ingredients: [{ ingredient_id VAGY substitution_group, qty, unit, optional }].
   Csak az ingredients.json id-jait használd. A recepteknek legalább a negyede legyen
   "maradékfelhasználó" (rakott étel, frittata, tortilla-töltelék, leves, sült rizs),
   rugalmas helyettesítő csoportokkal.

3. substitution_groups.json: pl. sajt, levélzöld, főtt köret, hús, zöldség-mix.
   Mezők: id, name, ingredient_ids.

Gondosan ügyelj a mennyiségek és a mértékegységek pontosságára. Csak valid JSON-t adj vissza,
fájlonként külön kódblokkban.
```
