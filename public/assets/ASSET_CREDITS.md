# Zasoby i licencje



Pobrano 10 listopada 2026. Obie tekstury są dołączone do projektu i używane przez generator sceny.



| Zasób | Autor / źródło | Licencja | Plik w projekcie |

|---|---|---|---|

| Concrete030, kolor 1K i normal GL 1K | [ambientCG / Lennart Demes](https://ambientcg.com/view?id=Concrete030) | CC0 1.0 Universal | Assets/Resources/Blackout/Textures/Concrete* |

| Metal032, kolor 1K | [ambientCG / Lennart Demes](https://ambientcg.com/view?id=Metal032) | CC0 1.0 Universal | Assets/Resources/Blackout/Textures/Metal.jpg |



[Warunki ambientCG](https://docs.ambientcg.com/license/) · [Pełna licencja CC0](https://creativecommons.org/publicdomain/zero/1.0/).



Pomieszczenie, rozdzielnia, przewody, rekwizyty i sylwetka zostały zbudowane z geometrii Unity na potrzeby tego projektu. Sześć plików WAV wygenerowano lokalnie skryptem `tools/prepare-project.py` w katalogu zadania; nie zawierają nagrań osób ani zapożyczonych utworów. Font LegacyRuntime jest dostarczany z Unity. Unity i paczki Input System / OpenXR / XR Management zachowują własne warunki licencyjne w Package Managerze; nie są objęte CC0.



Normal map Concrete jest dostarczona jako zasób zapasowy; obecny lekki materiał używa koloru. Nie użyto paczek Kenney: serwis zwracał HTML zamiast archiwów, więc nie dołączono niezweryfikowanych plików.

# Dzwonek na przerwę — nowe zasoby



Pierwotna geometria szkoły, mebli i rekwizytów powstała w `SchoolWorld.cs`. W wersji 0.3.0 część widocznych modeli i materiałów zastąpiono zasobami wymienionymi poniżej. Robocze efekty audio w `Assets/Resources/LessonFive/Audio` zostały syntezowane skryptem `tools/generate-school-audio.py`: źródłowe WAV PCM 24-bit / 48 kHz, deszcz stereo, pozostałe efekty mono. Nie pochodzą z nagrań ani bibliotek zewnętrznych. Scenariusz dostarczył użytkownik w `game_design_document.md`; kopia jest w `docs`. Tekstura betonu pochodzi z wcześniej wymienionego ambientCG Concrete030 (CC0).





## Oprawa 0.3.0 — Poly Haven (12 listopada 2026)



Wszystkie poniższe zasoby mają licencję **CC0 1.0 Universal**. Oficjalne warunki: https://polyhaven.com/license . Metadane pobierania, adresy konkretnych plików i zweryfikowane sumy MD5 są w `Assets/Resources/LessonFive/Art/sources.json`. Użyto FBX oraz map koloru i normalnych 1K, bez skryptów i instalatorów zewnętrznych. Materiały przystosowano do Standard Shader, modele dopasowano do istniejących wymiarów i interakcji.



- School Desk 01 — Ethan Place — https://polyhaven.com/a/SchoolDesk_01

- School Chair 01 — Ethan Place — https://polyhaven.com/a/SchoolChair_01

- Steel Frame Shelves 01 — James Ray Cock — https://polyhaven.com/a/steel_frame_shelves_01

- Portable Generator — James Ray Cock — https://polyhaven.com/a/portable_generator

- Metal Jerrycan — Sean Buckley — https://polyhaven.com/a/metal_jerrycan

- Plastered Wall 03 — Rob Tuytel — https://polyhaven.com/a/plastered_wall_03

- Worn Tile Floor — Dimitrios Savva — https://polyhaven.com/a/worn_tile_floor



W wersji 0.3.0 szkoła nie była importowanym kompletnym budynkiem. Zachowano sprawdzony układ przejść i kolizji; lamperie, elewacja, tablice i oznaczenia są warstwą autorskiej geometrii. Modele Kenney przedstawiono jako alternatywę, ale nie użyto ich w zatwierdzonym wariancie A.



## Campus 0.4.0 — kompletny budynek i postacie



**High School — SINNIK**, [model źródłowy](https://sketchfab.com/3d-models/high-school-598966bbb00c4f12989ae8126b04324d), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Archiwum `high-school.zip` dostarczył użytkownik. SHA256: `fe06735c1a4d7e5cb7c4d6815678902180be64d7806b35c10bef972ca9a9bf91`.

Oryginalne FBX i tekstury: `Assets/Campus/SchoolSource`. Adaptacja: podział skina na statyczne siatki i ruchome skrzydła drzwi, materiały Standard, kolizje, otwór schodowy i przejście na piętro. Dodano schody, wyposażenie, oświetlenie i rozgrywkę. Model nie miał użytkowej wewnętrznej klatki schodowej ani piwnicy; agregat jest w pomieszczeniu technicznym na przyziemiu. Podpis autora i licencji jest również w grze przy wejściu i w menu PC.



**Quaternius — CC0 1.0 Universal**, wybrane pliki darmowych wydań Standard:



- [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html): ciała męskie i żeńskie, włosy; do postaci wykorzystano głowę i dłonie.

- [Modular Character Outfits — Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html): ubrania Male/Female Peasant, bez akcesoriów; przepisano kości i nadano neutralne kolory szkolnych strojów.

- [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html): bezruch, rozmowa, chód, siadanie, siedzenie i wstawanie. Humanoid retargeting i kontroler Animator przygotowane dla tej gry.



Licencje z archiwów zachowano w `Assets/Campus/Characters/Licenses`. 12 postaci dziennych: dyżurny, nauczyciel, 6 uczniów w sali i 4 na korytarzu. Nie są to pełne symulacje AI; używają zapętlonych animacji i dwóch tras chodu. Własne źródłowe audio szkolne zachowano z poprzedniej wersji.


## Port webowy Campus
Wersja webowa używa tych samych modeli, tekstur i audio oraz zachowuje przypisanie autorów powyżej. Modele zostały przekonwertowane do buforów Three.js i GLB. Runtime Unity, jego pakiety i font LegacyRuntime nie są dołączone do portu; etykiety używają lokalnego fontu systemowego przeglądarki. Biblioteki i ich licencje są wskazane w package.json/package-lock.json oraz paczkach npm.


## Budynek z folderu GRA — 27 listopada 2026

Obecny budynek pochodzi z lokalnego pliku `sources/school/School Assets.blend`, dostarczonego do tego zadania. Nie pobrano go z innego serwisu i nie przypisano mu domniemanej licencji CC0. Źródło pozostało niezmienione (SHA256: `8d3ecea2740d4fb8e4290aec65e5b69906b6c701aff0122c38813a8aeefe1914`). Eksporter `tools/export_school_blend.py` zachowuje geometrię i materiały, pomija ukryte prototypy i znaczniki autorskie, naprawia odwrócone powierzchnie w pamięci oraz dodaje funkcjonalne schody/drzwi w danych gry. `buildings/school-assets.glb` zawiera eksport architektury; `school-campus.json` i `school-geometry.bin` zawierają działającą scenę wraz z zadaniami. Poprzednia szkoła SINNIK jest niewidoczna w grze; wcześniejsze informacje o niej opisują pochodzenie starych, zachowanych danych.

Aktualne tło korzysta z rzeczywistych nagrań **CC0 1.0** z Freesound:

- `hallway.wav`: **AMB_School_Hallway_001.wav**, autor **conleec** — https://freesound.org/people/conleec/sounds/159740/
- `school-room.wav`: **SCHOOL CLASSROOM AMBIENCE**, autorka **Elenalostale** — https://freesound.org/people/Elenalostale/sounds/648659/

Użyto publicznych podglądów MP3 wysokiej jakości, fragmentów 10–70 s. Zredukowano basowy pomruk mikrofonu i ograniczono szczyty, zmiksowano do mono 24 kHz oraz przygotowano pętle z przenikaniem 1,5 s. `tools/generate_school_audio.py` pobiera i sprawdza sumy źródeł, a `tools/prepare_school_recordings.py` przetwarza je przez Blender/aud. Metadane i sumy są w `audio/school-sources.json`. Licencja: https://creativecommons.org/publicdomain/zero/1.0/ . Starszy syntetyczny `classroom.wav` z tykaniem i poprzednie syntetyczne tło nie są używane. Pozostałe efekty zachowują wcześniejsze pochodzenie opisane wyżej.



## Aktualna szkoła — 4 grudnia 2026

Budynek, meble, roślinność, radio i latarka pochodzą z dostarczonego przez użytkownika pliku School Assets 6.blend. Wszystkie tekstury szkoły wyodrębniono z jego spakowanych obrazów, bez pobierania lub uzupełniania zasobów. Skrypt tools/school_export.py zapisuje aktywne zasoby w school-campus.json i school-geometry.bin. Wcześniejsze modele szkoły, tekstury oraz dodatkowy plik School Systems przeniesiono poza katalog gry. Powyższe historyczne opisy dotyczą wcześniejszych wersji. Postacie i audio zachowują podane wyżej pochodzenie.


## Rura paliwowa — 5 grudnia 2026

Nowa wskazówka audio/radio/fuel.wav opisuje połączenie Fuel Output z Fuel Input. Wygenerowano ją lokalnie przez Windows SAPI, głosem Microsoft Paulina Desktop (Polish). Nie zawiera nagrania osoby ani pobranego materiału.
