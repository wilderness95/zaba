# Zaba – étrendtervező és „hűtő-kiürítő” app

A specifikáció: `docs/app-prompt.md`. A fejlesztési terv és az MVP-lépések: `docs/plan.md`.
A seed formátuma és a generáló prompt: `docs/seed-prompt.md`. Expo-specifikus szabályok: `AGENTS.md`.

## Stack
- Expo SDK 58, React Native 0.88, React 19, TypeScript 6 (strict, `noUncheckedIndexedAccess`)
- Expo Router (a route-ok a `src/app/` alatt vannak), React Native Paper (MD3), `@expo/vector-icons`
- expo-sqlite + Drizzle ORM (sync API), migrációk drizzle-kittel
- Jest (`jest-expo` preset)
- Nincs AI- vagy LLM-hívás. A tervező szabályalapú, és a `MealPlanner` interfész mögött cserélhető.

## Parancsok
- `npm run web`: a dev szerver weben (port 8081)
- `npm run typecheck`, `npm test`
- `npm run db:generate`: a `src/db/schema.ts` módosítása után új migrációt generál (`src/db/migrations/`)
- `npx expo install <pkg>`: mindig ezzel telepíts Expo/RN csomagot (SDK-kompatibilis verziót választ)
- `npx expo-doctor`: függőség-ellenőrzés

## Mappastruktúra
- `src/app/`: csak képernyők és layoutok
- `src/domain/`: tiszta TypeScript (típusok, egységek, tervező, szövegfeldolgozó). React- és DB-import TILOS, unit-tesztelt.
- `src/db/`: séma, kliens (`initDb` / `getDb`), migrációk, repository-k
- `src/seed/`: a seed betöltő és validátor. Az adatok a gyökér `seed/*.json` fájljaiban vannak.
- `src/ui/`: közös komponensek, téma
- A tesztek a modul melletti `__tests__/*.test.ts` fájlokban vannak.

## Fontos döntések, buktatók
- **Az adatbázis megnyitása aszinkron:** `initDb()` (a `DbGate` hívja induláskor), utána bárhol `getDb()`.
  Weben a szinkron megnyitás hibát dob, mert a SQLite worker még nem töltődött be.
- **A web SharedArrayBuffert igényel**, ehhez COOP/COEP fejlécek kellenek. A `metro.config.js` minden dev
  szerver válaszra rárakja őket (az `enhanceMiddleware` nem elég, mert a HTML-t korábban szolgálja ki az Expo).
  Éles webes hostingnál ugyanezeket a fejléceket a szervernek kell küldenie.
- **Seed:** a `seed/*.json` módosítása után emeld a `SEED_VERSION`-t (`src/seed/data.ts`). A seed sorok
  `source = 'seed'` jelölést kapnak, és az újratöltés csak ezeket frissíti. A `source = 'user'` sorokhoz nem nyúl.
  A `validateSeed` teszt a hivatkozásokat és a mértékegységeket ellenőrzi.
- Mennyiségek: minden alapanyagnak van `default_unit`-ja (g / ml / db), és az átváltás `unit_weight_g` /
  `density` alapján történik (`src/domain/units.ts`).
- Ha a séma JSON mezői tömbök, Drizzle `mode: 'json'` oszlopokban tárolódnak.
- **OCR:** `src/services/ocr.ts` (natív, ML Kit) és `ocr.web.ts` (Tesseract.js, magyar nyelvi adat CDN-ről).
  Az ML Kit natív modul, az **Expo Go nem tartalmazza**, ezért telefonon csak development buildben
  (`npx expo run:android` / EAS) működik. Expo Go-ban a képernyő ezt kiírja. Lustán töltődik be.
- **Open Food Facts:** `src/services/openFoodFacts.ts`. A keresés a search-a-licious szolgáltatással megy,
  tartalékként a klasszikus `cgi/search.pl` végponttal (ez gyakran 503-at ad). Percenként kb. 10 keresés.
- A tervező súlyai a `src/domain/planner/context.ts` `DEFAULT_WEIGHTS`-ben vannak. A változatossági
  büntetések azért magasak, mert különben a kiszerelés-maradékok miatt ugyanaz a recept nyerne.
- Weben a pressable elemekbe (List.Item, Card onPress) ne tegyél Chipet: ez egymásba ágyazott gombot ad.
  Statikus címkéhez a `src/ui/Tag.tsx`-t használd.
- **Visszavonás:** az adatot módosító felhasználói műveleteket a `useFeedback().withUndo(üzenet, fn)` futtassa
  (`src/ui/Feedback.tsx`). Ez a terv-, bevásárlás- és készlettáblákról pillanatképet készít (`src/services/undo.ts`),
  majd `emitDataChanged()`-del frissíti a képernyőket. Megerősítő dialógus helyett ezt használd.
- **Recept-preferenciák** (kedvenc / nem kért) és az `onboarded` jelző a beállítások JSON-jában vannak. A Beállítások
  képernyő mentéskor ezeket a tárolt értékből veszi, hogy ne írja felül. A kedvenc a tervezőben bónusz (`favorite`
  súly, csak az első főzésre), a nem kért recept kimarad a jelöltek közül.
- **food_log:** minden felhasználás (főzés, „Elfogyott”) és kidobás ide kerül forintértékkel (`src/services/foodLog.ts`).
  Ebből készül a Ma képernyő pazarlásmérlege. Kidobáshoz a `discardPantryItem`-et használd, ne a sima törlést.
- **Saját receptek:** `source = 'user'`, az id `user-` kezdetű (`saveUserRecipe`). Beépített recept „saját változata”
  új user recept lesz, az eredeti pedig a nem kért receptek közé kerül. Tervben szereplő recept nem törölhető, csak kizárható.
- **Adatmentés:** `src/services/backup.ts` (JSON, `format: 'zaba-backup'`, verzió). A seed adat nincs benne. Új tábla
  vagy oszlop esetén a mentést és a visszatöltést is frissíteni kell. Fájlkezelés: `backupFile.ts` / `backupFile.web.ts`.
- **Emlékeztetők:** helyi értesítések, csak telefonon (`notify.ts`, weben `notify.web.ts` üres). Az expo-notifications
  lustán töltődik be. A `ReminderSync` a következő 7 nap reggeli üzenetét ütemezi újra induláskor, adatváltozáskor
  és háttérbe lépéskor.
- **Téma:** a világos és a sötét téma a rendszert követi (`src/ui/theme.ts`). Színt ne írj be fixen, a `useTheme()`-ből vedd.

## Konvenciók
- A UI-szövegek magyarul, a kód, a változónevek és a kommentek angolul.
- Minden MVP-lépés végén fusson le a typecheck, a tesztek és a webes indítás, majd egy commit.
