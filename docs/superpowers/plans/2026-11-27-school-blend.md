# School Assets building import and local generator sound

User scope 2026-11-27: no generator clatter outside its room; normal school sound at start; open Desktop/GRA/School Assets.blend, export and use it as the actual school building.

Design: source is a different, meter-scaled school with basement (0.02m), ground (3.34m), first floor (7.14m) and top floor (10.97m). Preserve original .blend unchanged. Export visible architecture/materials, excluding hidden prototype assets and yellow authoring placeholders. Add functional U stairs in its stairwell openings. Import actual triangle collisions. Replace old architecture completely and move classroom, generator, office, exits, NPCs, lights and trigger volumes into the new layout. Keep existing puzzle rules. Main entry on east side; classroom 204 in first-floor right wing; generator in basement right wing. No extra design approval needed: direct user request and existing native execution authorization.

- [x] Export building GLB plus neutral scene buffers from Blender, record original file hash and architecture names.
- [x] Create new campus data by remapping gameplay objects, add stairs/entry door/approach, preserve collision openings. Test import scale, spawns, stairs and room access.
- [x] Remove mechanical hits/tonal rumble from school ambience. Gate engine by powered state and generator room, including async first frame. Test silence at spawn/outside.
- [x] Run unit/build, full playable PC route against real collision meshes, source/game screenshots and console checks. Review focused changes, record limitations.


Rulings and evidence:
- Recalculated inward source slab normals in memory before export. Imported geometry tests initially landed on slab undersides; corrected tests now land on native floor surfaces.
- Stairs use 16cm tread slabs instead of solid blocks to preserve headroom between stacked flights. Real collision tests cover both stairwells and all four levels.
- Main exit hinge is at the entrance landing height (base 2.33575m, center 3.73575m), rather than the higher corridor floor.
- Regression exposed a preexisting movement gap: a 30cm shelf plinth passed below the 33cm horizontal ray despite the 26cm maximum step. A failing movement test reproduced it; lowest ray now sits 2cm above allowed step height and the test passes.
- Real movement/geometry tests pass for entry, classroom, generator, office, stair ascent/descent, source replacement and generator room bounds. Generator gain unit test proves zero before power and outside the room.
- Independent read-only review found no high/medium issue in import or audio gating. Source inspected: all 76 exported meshes have no modifiers. Original SHA256 remains 8d3ecea2740d4fb8e4290aec65e5b69906b6c701aff0122c38813a8aeefe1914.
- Browser walk uses keyboard/mouse input and read-only diagnostics; no stage/position mutation. Earlier runs exposed entrance step assumptions and overly tight shelf waypoints. Paths and navigation regression updated before final full run.


Final verification 2026-11-27:
- npm test: 16/16 PASS; npm run build PASS.
- Final real-input browser walkthrough: all four stages PASS. Complete new school route, classroom/blackout/night, flashlight, both ground/first traversal directions, basement route, fuel, four wires, both supply plugs, two pulls, terminal, main exit, completion and reset. Final in-game elapsed 384.2283s.
- Actual engine gain after leaving GeneratorRoom: 0 (stage 3). Positive gain while powered inside room and zero/no engine at spawn verified in the same run. Daytime loops stop at night.
- Final audio refinement replaces the temporary synthetic school murmur with actual CC0 school recordings: conleec 159740 (hallway) and Elenalostale 648659 (classroom). Verified full MP3 SHA256, decoded locally with Blender/aud, prepared 58.5s mono loops, high-pass/peak limiting/crossfade. Attribution and processing metadata in assets/audio/school-sources.json and ASSET_CREDITS.md.
- After audio replacement: browser phone/start/reset/audio-loop test PASS; final build PASS. In-app browser refreshed; no warnings/errors observed.
- Original Desktop/GRA/School Assets.blend SHA256 unchanged. No physical headset verification or deployment.


Aktualizacja po kolejnym zgłoszeniu: silnik/cough, drzwi, kroki, tętno, oddech, deszcz, syrena/flicker i obie pętle nagrań wyłączone w SchoolAudio.play przed załadowaniem. Dzwonek i dźwięki interakcji pozostają. ShiftLeft/ShiftRight daje sprint PC 7.2 m/s zamiast 2.4; puszczenie i pauza przywracają normalny ruch. Sala 204, agregat i dyżurka na parterze y=3.34 w trzech sąsiednich pomieszczeniach; zaktualizowane strefy, światła, znaki, telefon i opisy. Trasy przeliczone po prawdziwych kolizjach.

Weryfikacja: 19/19 npm test, npm run build PASS. Pełne przejście wejście → lekcja → pobudka → wyjście → paliwo/przewody/rozruch → terminal → ucieczka/reset PASS, 181.6766 s czasu gry. Przeglądarka testuje prawdziwe wejścia klawiatury, również Shift. Dodatkowy test T/Q/E/reset po korekcie opisów: PASS, audioLoops=[]. Log pełnego testu: shell 333a0782-5747-469a-8151-3b1d513ebff0, końcowy przebieg zakończony 16:59:47 UTC. Oryginalny blend zachował SHA256.
