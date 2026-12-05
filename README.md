<div align="center">

# 🔔 Dzwonek na przerwę

**Po piątej lekcji szkoła pogrąża się w ciemności. Znajdź drogę na zewnątrz.**

Pierwszoosobowy horror w przeglądarce — na komputerze i w goglach VR.

![PC](https://img.shields.io/badge/PC-przeglądarka-172522?style=for-the-badge)
![VR](https://img.shields.io/badge/VR-WebXR-385f55?style=for-the-badge)
![Silnik](https://img.shields.io/badge/Three.js-TypeScript-697f70?style=for-the-badge)

[Uruchom grę](#-szybki-start) · [Sterowanie](#-sterowanie) · [Tryb VR](#-tryb-vr)

</div>

---

## 🏫 O grze

Zaczynasz w zwykłej szkole. Sprawdzasz plan lekcji w telefonie, trafiasz do sali i czekasz na koniec zajęć. Kiedy gaśnie światło, musisz odnaleźć potrzebne przedmioty, przywrócić zasilanie i wydostać się z budynku.

- **Zwiedzaj szkołę** i szukaj drogi, korzystając z telefonu oraz podglądu kamer.
- **Reaguj na ciemność i dźwięki** — latarka, krótkofalówka i szkolne odgłosy pomagają zorientować się w sytuacji.
- **Rozwiązuj zagadki przez interakcję z obiektami**: chwytaj, przenoś i podłączaj elementy.
- **Graj na PC lub w VR** z tym samym przebiegiem rozgrywki.

> [!NOTE]
> Gra uruchamia się lokalnie w przeglądarce. Nie trzeba instalować osobnego klienta.

## 🚀 Szybki start

Potrzebujesz **Node.js 22.12+**, npm oraz aktualnej przeglądarki Chrome lub Edge.

```bash
git clone https://github.com/2DiabloPL/Game-horrorvr.git
cd Game-horrorvr
npm ci
npm run dev
```

Otwórz **http://localhost:5175** i wybierz **Graj — PC**. W PowerShell, jeśli system blokuje `npm.ps1`, użyj `npm.cmd` zamiast `npm`. Serwer zatrzymasz skrótem `Ctrl+C`.

## 🎮 Sterowanie

| Akcja | PC | VR |
| --- | --- | --- |
| Ruch i obrót | `WASD` i mysz | Lewy i prawy drążek |
| Bieg / skok | `Shift` / `Spacja` | — / `B` lub `Y` |
| Chwyt i interakcja | `E` | Spust |
| Użycie / odłożenie | LPM / `Q` lub PPM | Spust / puszczenie chwytu |
| Telefon | `T`, potem LPM do zmiany kamery | Telefon w grze |
| Latarka | `F` | `A` lub `X` |
| Powtórzenie komunikatu / pauza | `R` / `Esc` | — |

W menu jest też tryb **PC bez blokady myszy**. Pozwala rozglądać się strzałkami lub przytrzymanym środkowym przyciskiem myszy. Przełącznik **Postprocessing** reguluje efekty obrazu i zapamiętuje ustawienie w przeglądarce.

## 🥽 Tryb VR

Uruchom lokalny serwer HTTPS:

```bash
npm run dev:https
```

Na goglach otwórz sieciowy adres HTTPS pokazany w terminalu (port `5176`). Komputer i gogle muszą być w tej samej sieci. Przeglądarka gogli może poprosić o zaakceptowanie lokalnego certyfikatu. Tryb VR używa WebXR; efekty ekranowe są w nim wyłączone dla wydajności i poprawnego obrazu dla obu oczu.

> [!IMPORTANT]
> Projekt ma obsługę WebXR, ale rozgrywka nie została jeszcze sprawdzona na fizycznych goglach. Mapowanie kontrolerów i komfort warto zweryfikować na docelowym urządzeniu.

## 🧩 Wskazówki do zagadek

<details>
<summary>Pokaż wskazówki (spoilery)</summary>

Połącz rurę od **Fuel Output** do **Fuel Input**. Dopasuj przewody **L1, N, PE i L2** do gniazd i podłącz oba końce kabla **A–B**. Następnie dwukrotnie uruchom agregat. Po zhakowaniu terminala w portierni użyj dźwigni przy wyjściu.

</details>

## 🛠️ Dla rozwijających projekt

| Polecenie | Działanie |
| --- | --- |
| `npm run dev` | Lokalny serwer gry na porcie `5175` |
| `npm run dev:https` | Lokalny serwer HTTPS dla WebXR na porcie `5176` |
| `npm test` | Testy mechanik gry |
| `npm run build` | Sprawdzenie TypeScript i budowa w `dist/` |
| `npm run contest` | Budowa i serwer podglądu Vite |

Scena szkoły pochodzi z pliku [`sources/school/School Assets.blend`](sources/school/School%20Assets.blend). Eksporter [`tools/school_export.py`](tools/school_export.py) odświeża geometrię przy zmianie sceny; do ponownego eksportu potrzebny jest **Blender 5.2**. Ścieżkę do niego można wskazać przez `BLENDER_EXECUTABLE`. Bez zmian modelu gotowy eksport wystarcza do uruchomienia gry.

Efekty obrazu można dostroić w [`src/effects/AtmosphereConfig.ts`](src/effects/AtmosphereConfig.ts). Projekt korzysta z **Three.js**, **TypeScript** i **Vite**.

Źródła i licencje wykorzystanych zasobów: [`public/assets/ASSET_CREDITS.md`](public/assets/ASSET_CREDITS.md).
