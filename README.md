# Dzwonek na przerwę

Gra horror w szkole na PC i w przeglądarce obsługującej WebXR.

## Uruchomienie

Potrzebujesz Node.js 22.12 lub nowszego, npm i Chrome albo Edge. W katalogu projektu uruchom:

```powershell
npm ci
npm run dev
```

Otwórz **http://localhost:5175**. W PowerShell, jeśli `npm.ps1` jest blokowany, zamień `npm` na `npm.cmd`. Serwer zatrzymasz przez Ctrl+C.

## Komendy

```powershell
npm run dev          # Gra na PC, port 5175
npm run dev:https    # Lokalny HTTPS dla WebXR, port 5176
npm test             # Testy gry
npm run build        # Sprawdzenie TypeScript i budowa do dist/
npm run contest      # Budowa i serwer podglądu Vite
```

Podgląd po zbudowaniu:

```powershell
npx vite preview --host 0.0.0.0 --port 4173
```

Na goglach VR otwórz sieciowy adres HTTPS pokazany przez `npm run dev:https`. Komputer i gogle muszą być w tej samej sieci. Testowy certyfikat lokalny może wymagać zaakceptowania w przeglądarce gogli.

## Sterowanie

- PC: WASD, Shift, Spacja, mysz; E chwyta lub używa, LPM używa, Q lub PPM odkłada.
- T wyjmuje telefon, F przełącza latarkę, Esc otwiera menu.
- VR: lewy drążek porusza, prawy obraca, spust chwyta i używa, A/X przełącza latarkę, B/Y skacze.
- F8 / DEV otwiera notatki lokalizacji w trybie deweloperskim.
- W menu przełącznik **Postprocessing: ON/OFF** steruje efektami obrazu. Ustawienie zapamiętuje przeglądarka. W VR efekty ekranowe są wyłączone dla wydajności i poprawnego renderowania obu oczu.

Połącz rurę Fuel Output z Fuel Input, przewody L1, N, PE i L2 z odpowiadającymi gniazdami, a kabel A i B z odpowiednimi końcami. Następnie obróć dźwignię agregatu dwa razy. Po zhakowaniu terminala na biurku portierni użyj dźwigni przy wyjściu.

## Scena i efekty

Model źródłowy jest w `sources/school/School Assets.blend`, a zasady eksportu w `tools/school_export.py`. Przy zmianie modelu lub eksportera `npm run dev` i `npm run build` odświeżają `public/assets/school-campus.json` i geometrię. Wymaga to Blendera 5.2; ścieżkę do programu można ustawić zmienną `BLENDER_EXECUTABLE`. Bez zmian sceny gotowy eksport wystarcza do gry.

Intensywność efektów można regulować w `src/effects/AtmosphereConfig.ts`. Warstwa obrazu używa modułów Three.js dostarczonych z zainstalowaną wersją: GTAO, Bloom, Afterimage i lekki shader z ziarnem, winietą oraz aberracją. Dodatkowe paczki `postprocessing`, `n8ao`, `three-good-godrays` i `three.quarks` nie są zależnościami projektu.

Licencje zasobów: `public/assets/ASSET_CREDITS.md`.
