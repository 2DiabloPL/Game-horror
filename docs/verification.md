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
