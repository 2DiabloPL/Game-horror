# Campus presentation fixes

Goal: correct imported prop dimensions, replace the broken phone label with a real screen and draw/stow control, improve audible school atmosphere.
Authorization: user request 2026-11-27; existing docs/implementation-plan.md records native implementation without further questions. Work in the existing isolated Blackout-Web folder (no Git repository).
Design: keep original school layout and five mathematics lessons in room 204. T toggles phone; E remains compatible with initial phone interaction; Q stows. A textured physical phone rises into view, with a sleeve/hand on desktop; VR keeps physical grip. Screen texture replaces the oversized WorldLabel. Correct prop mesh selection and compensate Unity centimeter mesh transforms against meter-based converted vertices. Morning corridor ambience, classroom sound by proximity, bell at school entry and lesson transition; silence daytime loops at blackout.

- [x] Regression: imported generator bounds below 3m and each source node loads only its named submesh. Observe failing test, fix SceneLoader via shared PropModels helper, run tests.
- [x] Phone: separate SchoolPhone presentation, graphic canvas screen, desktop animation and shortcut, hide on cutscene, clean reset, preserve VR pickup. Verify draw/stow, repeated input, reset and interaction in browser.
- [x] Audio: generate local seamless corridor track, positional morning sources, audible bell, stop at transition/reset. Verify active audio source diagnostics.
- [x] Run npm test/build, inspect actual game screenshots and console, update verification notes.

Ruling: existing original lesson content remains unchanged; no invented subjects or hours. Canvas rendering uses Three.js materials rather than adding a DOM UI library. Existing Tailwind menu conventions retained.


Verification 2026-11-27: npm test 10/10 PASS; npm run build PASS. Regression first failed on whole generator duplication (4 meshes vs 1), then passed with named part and unit correction. Generator measured 1.6209 x 1.3 x 1 m. Phone reset test first failed on restored legacy label, then passed after explicitly hiding legacy scene children in SchoolPhone.reset.
Browser: tools/playtest-phone.cjs PASS after final fix (T draw/stow, Q, rapid toggle, E compatibility, reset, classroom/hallway loops). Full tools/playtest-campus.cjs PASS (complete route, classroom/night, fuel, wires, feed, generator, terminal, exit, reset, pointer lock menu), elapsed 117.3 s. In-app browser console no errors/warnings. Visual screenshots checked for phone open/closed and service room/generator.
Independent read-only review: no high-severity findings. Reported desktop-to-VR hold/pose issues rejected against actual wiring: sessionChanged invokes desktop.pause which releases hand 2, and unheld XR phone recomputes hip pose each update. Rejected audio-buffer retry behavior predates this change and is low priority. Actual legacy phone reset issue found during final lifecycle check and fixed with regression test.
Limitation: no physical headset or subjective speaker/headphone listening test. New corridor ambience is locally synthesized (tools/generate_school_audio.py); existing bell/classroom recordings reused. UI menu retains existing Tailwind conventions; in-world phone uses Three.js/canvas, no new component library.
