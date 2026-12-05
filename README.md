<div align="center">

# 🔔 Kwintesencja Tematu

**Po piątej lekcji szkoła pogrąża się w ciemności. Znajdź drogę na zewnątrz.**

Pierwszoosobowy horror w przeglądarce na PC.

![PC](https://img.shields.io/badge/PC-przeglądarka-172522?style=for-the-badge)
![Silnik](https://img.shields.io/badge/Three.js-TypeScript-697f70?style=for-the-badge)

[Uruchom grę](#-szybki-start) · [Sterowanie](#-sterowanie) · [Wskazówki](#-wskazówki-do-zagadek)

</div>

---

## 🏫 O grze

Zaczynasz w zwykłej szkole. Sprawdzasz plan lekcji w telefonie, trafiasz do sali i czekasz na koniec zajęć. Kiedy gaśnie światło, musisz odnaleźć potrzebne przedmioty, przywrócić zasilanie i wydostać się z budynku.

- **Zwiedzaj szkołę** i szukaj drogi, korzystając z planu lekcji w telefonie.
- **Reaguj na ciemność i dźwięki** — latarka, krótkofalówka i szkolne odgłosy pomagają zorientować się w sytuacji.
- **Rozwiązuj zagadki przez interakcję z obiektami**: chwytaj, przenoś i podłączaj elementy.
- **Graj na PC** w przeglądarce, bez instalowania osobnego klienta.

> [!NOTE]
> Docelowa wersja będzie dostępna na PC. Tryb VR i podgląd kamer nie będą dostępne.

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

| Akcja | Klawisz |
| --- | --- |
| Ruch i rozglądanie | `WASD` i mysz |
| Bieg / skok | `Shift` / `Spacja` |
| Chwyt i interakcja | `E` |
| Użycie / odłożenie | LPM / `Q` lub PPM |
| Plan lekcji w telefonie | `T` |
| Latarka | `F` |
| Powtórzenie komunikatu / pauza | `R` / `Esc` |

W menu jest też tryb **PC bez blokady myszy**. Pozwala rozglądać się strzałkami lub przytrzymanym środkowym przyciskiem myszy. Przełącznik **Postprocessing** reguluje efekty obrazu i zapamiętuje ustawienie w przeglądarce.

## 🧩 Wskazówki do zagadek

<details>
<summary>Pokaż wskazówki (spoilery)</summary>

Połącz rurę od **Fuel Output** do **Fuel Input**. Dopasuj przewody **L1, N, PE i L2** do gniazd i podłącz oba końce kabla **A–B**. Następnie dwukrotnie uruchom agregat. Po zhakowaniu terminala w portierni użyj dźwigni przy wyjściu.

</details>

Źródła i licencje wykorzystanych zasobów: [`public/assets/ASSET_CREDITS.md`](public/assets/ASSET_CREDITS.md).
