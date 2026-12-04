# Weryfikacja Campus Web — 26.11.2026

- `npm run build`: PASS (TypeScript + Vite, końcowy bundle ok. 784,7 kB / 203,4 kB gzip).
- `npm test`: PASS — 8 testów reguł, paliwa, kabli, terminala, kolizji, gestu szarpaka, położenia głowy i przejścia kamery PC/VR.
- `python tools/test_conversion.py`: PASS — 383 węzły, 22 interakcje, 12 NPC, poprawne skale/pozycje i teksty Color32, brak zgłoszonych braków zasobów.
- `prettier --check`: PASS dla kodu, stylu i wejścia aplikacji.
- `tools/playtest-campus.cjs` w Chrome: PASS. Rzeczywiste wejście klawiatury/myszy, bez zmieniania fazy ani stanu zagadek. Telefon -> schody -> sala -> siadanie -> noc -> latarka -> wyjście -> kanister -> 4 przewody -> A/B -> 2 rozruchy -> 3 trafienia terminala -> otwarcie drzwi -> ucieczka. Następnie reset i menu po pointer lock.
- Końcowy wynik testu: `phase=complete`, czas gry w automatycznym przejściu ok. 117,5 s. To nie jest pomiar czasu przeciętnego gracza ani wydajności Questa.
- HTTPS port 5176: HTTP 200 po lokalnym TLS.
- Hash oryginalnego Campus.unity i Packages/manifest.json nie zmienił się.

## Poprawki po niezależnym przeglądzie

Usunięto drugi reflektor po resecie, dodano komunikaty do panelu VR i wyłączono jego test głębokości. Spust/A/X uruchamia restart po finale. Klasa uruchamia audio także przez wejście VR. Ruch VR sonduje podłogę i ściany pod głową, nie środkiem playspace. Naprawiono zachowanie kierunku i wysokości kamery na wejściu w VR i przy resecie. Zadokowane przewody nie blokują raycastu. Odtworzono komunikat o złym rodzaju gniazda, czerwony błąd terminala, dźwięki ducha/drzwi oraz widoczne wstawanie. Materiały/kolory etykiet są zachowane przy aktualizacji. Geometria wyposażenia jest współdzielona i binarna, a lista kolizji obliczana raz na klatkę.

Cannon z pierwszego prototypu nie symulował chwytu. Usunięto pustą warstwę kopiowania wektorów; kinematyczne zachowanie i powrót przedmiotów pozostały zgodne z Campus. Kontroler kolizji gracza używa własnych reguł ruchu i three-mesh-bvh.

## Granice potwierdzenia

Nie wykonano próby na fizycznych goglach. Testy czystej matematyki kamery i pozycji głowy nie są sesją WebXR. FPS, mapowanie kontrolerów, chwyt, gest nalewania/szarpaka i komfort należy sprawdzić na urządzeniu. Renderery różnią się shaderami, szkłem, jasnością i skyboxem; zawartość i układ odtworzono z zasobów Campus, bez deklaracji identyczności pikseli.

Pełny zapis ostatniego przejścia: `docs/final-playtest.log`; zrzuty: `output/playwright/`.


## Weryfikacja School Assets 6 — 4 grudnia 2026

Aktualny eksporter to tools/school_export.py. Wszystkie modele szkoły i wyposażenia oraz spakowane tekstury pochodzą z przekazanego School Assets 6.blend. Plik w sources/school/School Assets.blend jest identyczny bajtowo z oryginałem w Downloads. Postacie, animacje i audio zachowano jako część mechanik. Stare zasoby oraz poprzedni eksporter zostały przeniesione poza repozytorium do kopii asset-backup-before-school6.

Sprawdzenie końcowe obejmuje 34 testy, wszystkie zakończone powodzeniem, oraz npm run build. Testy korzystają z nowych kolizji szkoły. Sprawdzają wejście, wyjście, schody w obu kierunkach, dostęp do sali i stanowisk zadań, dopasowanie przewodów, paliwo, szarpak, terminal i zakończenie. Dodatkowy test sprawdza sprint po schodach przy 20 klatkach na sekundę.

W Chromium wykonano prawdziwymi wejściami klawiatury i myszy odczyt telefonu, podgląd kamer, skok z lądowaniem oraz przejście od wejścia do sali, siadanie, scenę zaniku światła i podniesienie latarki. Nie wystąpiły błędy JavaScript. Pełną sekwencję agregatu, terminala i wyjścia sprawdzono testem integracyjnym na zaimportowanych obiektach. Fizyczne gogle VR nie były dostępne do testu.

Dostosowania modelu w eksporcie obejmują normalne powierzchni, zawiasy drzwi, usunięcie niezastosowanych wzorców, przejście i podłogę między schodami a zamkniętym pomieszczeniem agregatu. Zmiany nie zapisują się do oryginalnego pliku Blendera.


## Uwagi z locations.json — 4 grudnia 2026

Zastosowano cztery komentarze o identyfikatorach 2d547a13, fd002fd4, ebd1fbee i 7247f9d8. Generator stoi na podłodze pod pierwszym znacznikiem i jest o 35% większy. Wraz z nim przeniesiono wlew, szarpak, paliwo, złącze A i ich odwołania. Panel przewodów z gniazdami, wtykami, oznaczeniami i złączem B stoi przy drugim znaczniku, przodem do gracza. Przywrócono oryginalną wschodnią ścianę i usunięto dawną podłogę przejścia.

Big Door zachowuje części i koła zębate modelu. Po zbliżeniu drzwi wysuwają się o 0,65 m przez 0,6 s, potem obracają o 90° przez 0,9 s. Zamykanie odwraca tę kolejność, a reset przywraca początkową pozycję. Próg ramy został obniżony, aby umożliwić przejście. Trasy zadań i wskazówki uwzględniają zachodnią klatkę schodową. Oryginalny plik Blendera oraz treść komentarzy pozostają bez zmian.

Weryfikacja obejmuje 41 testów zakończonych powodzeniem, kompilację produkcyjną oraz render nowych miejsc w Chromium bez błędów JavaScript. Sprawdzono rzeczywiste kolizje zamkniętych i otwartych drzwi, przywróconej ściany, zachodnich schodów i tras do stanowisk. Zachowano test pełnej sekwencji agregatu, przewodów, terminala i zakończenia. Zrzuty są w output/notes-generator.png, notes-wires.png, notes-door-closed.png i notes-door-open.png.


## Rura paliwowa i uporządkowanie przewodów — 5 grudnia 2026

Agregat jest większy o około 44% względem poprzedniej wersji, przy zachowaniu miejsca wskazanego w komentarzach. Przywrócono jego oryginalne części i port Fuel Input. Zbiornik Cylinder i Fuel Output pozostają nieruchome. Zamiast kanistra i nalewania gracz chwyta końcówkę rury, przeciąga ją od Fuel Output i wpina do Fuel Input. Stan zadania jest binarnym połączeniem rury. Usunięto procent napełniania oraz interakcję z korkiem. Nowa wskazówka głosowa odpowiada zmienionej mechanice.

Panel ma cztery równo rozmieszczone pary kolorowych końcówek i gniazd L1, N, PE, L2. Powiększono pola interakcji, dodano tolerancję celowania z kontrolą przesłaniania ścianą, wpinanie przy puszczeniu blisko gniazda, podświetlenie celu i potwierdzenie zielonym pierścieniem. Przewód A–B jest jedną widoczną rurką kablową pomiędzy oboma końcami. Etykiety w świecie wykorzystują pełną powierzchnię tekstu, bez zmieniania paneli HUD i ekranu monitoringu.

47 testów zakończonych powodzeniem, w tym długość rury, odmowa złego gniazda, poprawne dokowanie, celowanie bez podłączania przez ściany, stałe położenie zbiornika, ciągłość kabla A–B i reset. W Chromium uruchomiono rzeczywiste komponenty PlayerActions, InteractionSystem, GrabSystem i GeneratorPuzzle na zaimportowanym modelu. Celowanie kamerą, chwyt i użycie podłączyły rurę, cztery przewody oraz oba końce kabla siłowego i uruchomiły agregat dwoma pociągnięciami. Wynik fazy terminal, zbiornik pozostał na miejscu. Nie był to pełny nowy przebieg od lekcji do ucieczki. Fizyczne gogle VR pozostają nieprzetestowane.
