# Indító prompt (ezt másold be a Claude Code-ba a projektmappában)

```
Egy étrendtervező alkalmazást fogunk építeni ebben a mappában. A teljes specifikáció itt van:
docs/app-prompt.md (a seed formátumhoz lásd még: docs/seed-prompt.md). Olvasd el mindkettőt.

Első lépésként NE írj még kódot. Készíts egy tervet, és várd meg a jóváhagyásomat:
1. Mappastruktúra (Expo Router app, a UI-tól független logikai modul a tervezőnek,
   adatbázis-réteg, seed).
2. Adatbázisséma (Drizzle) és a repository interfészek, külön kitérve arra, hogyan fut
   az expo-sqlite a weben, és mi a B terv, ha nem megy.
3. A szabályalapú tervező pszeudokódja: napi szimuláció, kemény korlátok, pontozás,
   beam search + lokális javítás, maradékkezelés, kiszerelésre kerekítés.
4. Az MVP lépései (a specifikáció „MVP sorrend” fejezete alapján), mindegyikhez:
   mit kell elkészíteni, és hogyan ellenőrzöm, hogy működik.
5. Nyitott kérdések, amikről nekem kell döntenem.

A jóváhagyás után lépésenként haladunk. Minden MVP-lépés végén:
- fusson le a typecheck és a unit-tesztek,
- az app induljon el weben (npx expo start --web),
- röviden írd le, mit lehet most kipróbálni,
- és csak utána kezdd a következő lépést.

Hozz létre egy CLAUDE.md fájlt is a projekt fő döntéseivel (stack, mappastruktúra, parancsok,
konvenciók: TypeScript strict, magyar UI-szövegek, angol kód- és változónevek).

Környezet: Windows 11, PowerShell. Ha valamit telepíteni kell (Node, Expo CLI, Android emulátor),
előbb kérdezz.
```
