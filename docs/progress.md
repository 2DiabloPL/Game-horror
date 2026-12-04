# Execution ledger — docs/implementation-plan.md
Approved spec, native execution. Sources read-only. All tasks pending.
Preflight: converter -> world -> interactions: string IDs avoid 64-bit precision loss.
Preflight: rules -> puzzles -> effects: pure SchoolRun gates all progression.
Preflight: input -> movement/grabs: explicit meter-space hand poses and handedness.
Ruling: no Git repo; new isolated folder, no commits.

Task 1: source conversion complete (383 nodes, 46 building meshes, 22 items, 12 NPCs, 5 prop FBXs, 2 assembled character GLBs with six clips). Conversion tests pass. Ruling: raw geometry buffers for exact Unity meshes/FBX props; GLB for animated characters. Geometry is not approximated.
Task 2: SchoolRun complete, four progression/fuel/wiring/terminal tests RED then GREEN.

Task 3: original entrance -> stairs -> classroom route passed through real keyboard input in Chrome. Source floor height 4.4 m preserved. Character clips loaded and visually inspected. TextMesh Color32 packed rgba needs normalization; pending after active gameplay test to avoid HMR reset.

Task 4: complete. Full original puzzle sequence passes through actual input. Task 5: complete. Imported models, six clips, day/night, smooth sit/stand, original audio, fear events, terminal flash, fuel stream/sparks, finale and VR HUD implemented. Task 6: complete. Independent review corrections applied; final build, 8 tests, conversion audit, formatting, full PC playthrough + reset/pointer-lock pass. Physical headset validation remains explicitly unperformed.
Ruling: unused Cannon bodies removed after review; grabbing was kinematic in source. Three vectors preserve behavior, BVH drives movement collisions. Asset prop JSON moved to tools/cache and packed in shared geometry.bin, reducing shipped assets 49.82 -> 23.69 MB. No model detail reduction.
Original Campus.unity and Packages/manifest.json hashes unchanged.
