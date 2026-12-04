# Game-horrorvr — Dzwonek na przerwę

Gra horror w szkole, uruchamiana w przeglądarce na PC lub w VR.

## Co trzeba mieć na komputerze

- **Node.js 22.12 lub nowszy** wraz z **npm**.
- **Chrome lub Edge** do grania na PC.
- **Git**, jeśli pobierasz projekt komendą poniżej. Możesz też pobrać ZIP z GitHuba i go rozpakować.
- Do VR: gogle z przeglądarką obsługującą WebXR, np. Meta Quest.

**Blender jest potrzebny tylko do edycji szkoły. Python służy do dodatkowych narzędzi. Do grania wystarczy Node.js i przeglądarka — Unity nie jest potrzebne.**

## Pierwsze uruchomienie

Otwórz PowerShell w folderze, do którego chcesz pobrać projekt:

```powershell
git clone https://github.com/LordTricker/Game-horrorvr.git
cd Game-horrorvr
npm ci
npm run dev
```

Repozytorium jest prywatne — Git może poprosić o zalogowanie na konto z dostępem. Jeśli masz już projekt na komputerze, otwórz terminal w jego folderze i zacznij od `npm ci`.

Wejdź na **http://localhost:5175** i kliknij **Graj — PC**. Jeśli blokada myszy nie działa, wybierz **PC bez blokady myszy**.

Zostaw terminal otwarty podczas gry. **Ctrl+C** zatrzymuje serwer.

## Najważniejsze komendy

Wykonuj je w głównym folderze projektu, gdzie znajduje się `package.json`.

```powershell
npm ci               # Instalacja paczek: pierwszy start i po aktualizacji zależności
npm run dev          # Uruchomienie na PC: http://localhost:5175
npm run dev:https    # Uruchomienie HTTPS do testów VR: port 5176
npm test             # Testy automatyczne
npm run build        # Sprawdzenie kodu i utworzenie gotowej gry w dist/
```

Podgląd gotowej wersji po `npm run build`:

```powershell
npx vite preview --host 0.0.0.0 --port 4173
```

Otwórz **http://localhost:4173**. Folder `dist/` można umieścić na hostingu statycznym z HTTPS.

Pobranie aktualizacji z GitHuba (po zapisaniu własnych zmian):

```powershell
git pull
npm ci
```

## Uruchomienie na goglach VR

1. Podłącz komputer i gogle do tej samej sieci Wi-Fi/LAN.
2. Na komputerze uruchom `npm run dev:https`.
3. W przeglądarce gogli otwórz adres sieciowy pokazany przez Vite, np. `https://192.168.1.10:5176`.
4. Zaakceptuj lokalny certyfikat, jeśli przeglądarka na to pozwala, i wybierz tryb VR w grze.

IP komputera sprawdzisz komendą `ipconfig` — szukaj adresu IPv4 aktywnego połączenia. Gdy strona jest niedostępna, sprawdź, czy zapora Windows zezwala Node.js na połączenia w sieci prywatnej.

HTTPS używa lokalnego certyfikatu do testów. Działanie i wydajność na fizycznych goglach wymagają jeszcze sprawdzenia.

## Sterowanie

- **WASD** — ruch, **Spacja** — skok, **Shift** — sprint, **mysz** — rozglądanie.
- **E** — interakcja/chwyt, **LPM** — użycie lub podłączenie, **PPM lub Q** — odłożenie.
- Przy zbiorniku chwyć końcówkę rury z **Fuel Output**, podejdź z nią do **Fuel Input** na agregacie i kliknij LPM. Zbiornik pozostaje na miejscu. W VR zbliż końcówkę do portu.
- Małe przewody dopasuj kolorami i oznaczeniami L1, N, PE, L2. Zielony pierścień potwierdza połączenie. Kabel siłowy ma końce A przy agregacie i B przy rozdzielni.
- **T** — telefon z celem zadania, **F** — latarka, **Esc** — menu.
- Bez blokady myszy: strzałki lub przeciąganie środkowym przyciskiem myszy.
- **VR:** lewy drążek — ruch, prawy — obrót, spust — chwyt/interakcja, A/X — latarka, B/Y — skok.
- **F8 / DEV** — notatki miejsc; zapis w `dev-notes/locations.json`. Działa lokalnie przez `npm run dev` lub `npm run dev:https`.

## Edycja lub podmiana szkoły

Podmień jeden plik w folderze projektu: **`sources/school/School Assets.blend`**. Zachowaj dokładnie tę nazwę. Przy uruchomionym `npm run dev` gra automatycznie wyeksportuje nowy model i odświeży stronę. `npm run build` także wykona eksport, jeśli plik się zmienił. Nie trzeba ręcznie uruchamiać polecenia Blendera ani podmieniać plików w `public/assets`.

Eksport wykonuje nowy skrypt `tools/school_export.py`. Korzysta wyłącznie z geometrii i spakowanych tekstur pliku szkoły. Niezależne dane zadań są w `sources/school/gameplay.json`. Poprzedni eksporter i dodatkowy plik School Systems zostały wycofane. Blender 5.2 jest potrzebny podczas zmiany modelu. Ścieżkę można ustawić przez `BLENDER_EXECUTABLE`. Gotowy eksport w repozytorium pozwala grać bez Blendera.

Eksport pomija niezastosowane wzorce mebli oraz powtarzające się skrzydła drzwi. Zachowuje schody autora, naprawia normalne powierzchni i stosuje zatwierdzone położenia z `dev-notes/locations.json`. Agregat oraz panel przewodów są przeniesione do znaczników. Wejście do części technicznej prowadzi przez wysuwane i obracane drzwi Big Door. Poprzednie wschodnie przejście jest zamknięte. Nie zapisuje zmian do źródłowego pliku Blendera. Postacie, ich animacje oraz dźwięki pozostają częścią mechanik gry.

## Najważniejsze foldery

- `src/` — kod gry.
- `public/assets/` — modele, dźwięki i dane gry. Autorzy i licencje: `public/assets/ASSET_CREDITS.md`.
- `sources/school/` — źródłowy plik szkoły w Blenderze.
- `tools/` — narzędzia eksportu i testów.
- `dist/` — gotowa gra po `npm run build`.

## Gdy coś nie działa

- **Nie znaleziono `npm`:** zainstaluj Node.js i otwórz ponownie terminal.
- **Brak paczek lub błąd instalacji:** sprawdź `node --version` i uruchom `npm ci`.
- **Port 5175 jest zajęty:** zatrzymaj poprzedni serwer przez Ctrl+C albo użyj `npm run dev -- --port 5177` i otwórz adres z terminala.
- **PowerShell blokuje `npm.ps1`:** użyj `npm.cmd` zamiast `npm`, np. `npm.cmd run dev`.
- **Gra nie działa po otwarciu `index.html`:** uruchom ją przez `npm run dev`.
