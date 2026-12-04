# Campus Web — implementation plan

Approved spec: ../artifacts/port-campus/index.html. User approved the whole scope and native implementation without further questions on 2026-11-26. Source of truth: saved Campus 0.4.0 scene plus its scripts; original GDD only where consistent with Campus.

Goal: recreate school, models, population, gameplay and PC/WebXR controls with simple readable TypeScript modules.
Architecture: offline converter reads original scene/prefabs/mesh data, outputs neutral JSON and model assets. Runtime loads assets through Three.js, with pure gameplay rules. Unity and spike are read-only.
Stack: Vite, TypeScript, Three.js, cannon-es; existing Python/Blender for offline conversion. No engine runtime or public deployment.

## Tasks
- [ ] 1. Export scene: tools/convert_scene.py reads Unity YAML, material/mesh assets, prefab overrides, items/script references. FBX through Blender to GLB. Output public/assets/campus.json, models, textures, audio, credits, conversion report. Validate transforms, stairs and coverage.
- [ ] 2. Pure SchoolRun.ts and node tests: exact 7 phases, phone/seat/flashlight gates, fuel 3.5 s (>60deg, <=15cm), 4 keyed wires, 2 keyed feeds, 2 pulls >=35cm and >=1.8m/s, terminal 70/215/325deg ±22.5deg. Test wrong phases, NaN, duplicates, wrong connections, reset.
- [ ] 3. world/{SceneLoader,SchoolWorld,SceneTypes}.ts, player/{PlayerMovement,PlayerRig}.ts, input/{DesktopInput,VRInput}.ts. Neutral item refs, stable world collisions. No mirrored school; original routes traversable.
- [ ] 4. interactions/{InteractionSystem,GrabSystem}.ts, puzzles/{GeneratorPuzzle,TerminalPuzzle,StarterGesture}.ts. Original PC/VR mechanics, ray occlusion, near-only starter, controller disconnect and reset.
- [ ] 5. game/SchoolGame.ts coordinates effects/{SchoolAudio,SchoolLights,SchoolPopulation,SchoolCutscene}.ts and ui/Hud.ts. Original audio, NPCs, seated body, blackout/fade, flashlight scares, footsteps, glass hit, rain, rescue and finale.
- [ ] 6. Build, rules, conversion audit, full PC route via input/read-only diagnostics, screenshot comparison, cold reset/menu tests, independent final review. Headset checks reported separately.

## Contracts
campus.json stores nodes (string id/parent, local position/quaternion/scale, active, mesh/material refs, colliders, text/lights/scripts), models and coordinate metadata. Reflect Z once and flip triangle winding. Runtime Y-up meters right-handed.
SchoolRun owns progression. SchoolWorld resolves original references/items. Input emits actions/poses; interactions ask rules; effects follow transitions.

## Review focus
Prefab overrides and room offsets cannot apply twice. Steps/floors cannot block stairs/doors. Focus loss/controller disconnect cancels input. NaN/wrong phase never progresses puzzles. Reset restores items, doors, actors/audio with no leaks.

## Rulings
No Git repo: approved separate Blackout-Web folder gives isolation, no commit/worktree. Rendering compared visually, not claimed pixel-identical. Native execution with one fresh final reviewer.
