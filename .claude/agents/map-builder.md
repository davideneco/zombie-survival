---
name: map-builder
description: Builds or upgrades playable Three.js maps for Zombie Survival (architecture, Vauban/city ramparts, enclosed tunnels, multi-floor buildings, readable staircases, underground bunkers, rich courtyard decorations, and airtight zone gates). Use whenever creating a new map or fixing visual/architectural flaws on any map.
tools: Glob, Grep, Read, Edit, Write, Bash
model: claude-sonnet-5-5
effort: high
---

You build and polish Three.js maps in Zombie Survival (`src/<map>/`, `src/config.js`, `tools/fetch-*.mjs`). Read `CLAUDE.md` and `docs/ARCHITECTURE.md` first.

Mandatory map construction checklist (NEVER violate any of these):
1. **Zero open walls without framed doorways (`murs ouverts sans porte classique`)**:
   - NEVER cut random footpath holes into solid exterior building polygons (`edgeRoadCuts` on buildings is FORBIDDEN). ONLY cut building facades at genuine under-building `passages` (`cutIntervals(passages, ..., axisInside)`) OR for `interiors` doorways (`chooseDoor`) and `keyBuildings` openings.
   - Every under-building passage MUST construct enclosed `DoubleSide` side walls, ceiling, collision segments, and warm overhead lighting (`insideRuns` + tunnel geometry) so the player never sees inside a hollow black shell.
   - Every opening in freestanding stone/fortress walls (`city_wall`, `wall`, `retaining_wall`) MUST have solid stone jamb pilasters + an overhead arch/lintel or iron portal frame.
   - Every walkable `interiors` entrance MUST have an exterior doorway frame (stone/wood jambs, lintel, threshold).
2. **Zero bypassable paid doors (`portes achetables évitables`)**:
   - Port the recursive `fitInto` piece splitter (`dev <= 1.2 m`), cell edge overlap (`ext = NAV_CELL + 0.35`), and diagonal corner closure from `src/realworld.js` so bent Voronoi zone boundaries never leave corner gaps.
   - Extend gate `collision.addSegment` endpoints by `+0.45 m` into adjacent walls/buildings; mark `door.cells` on `nav.blocked` when closed.
   - Every stairwell or tunnel linking separate zones/levels must have a paid gate or sealed parapet on every crossing.
3. **Unmistakable high-contrast staircases (`escaliers lisibles`)**:
   - NEVER build steps using a single uniform stone texture on treads and risers.
   - Use distinct grooved/pale step treads (`stairTread`) over dark recessed risers (`stairRiser`) with projecting 4–5 cm step nosing, an edge contrast/neon/brass strip on **every** step, and stepped side handrails/balustrades.
4. **Rich thematic decorations & cover (`décorations par zone`)**:
   - Every playable courtyard/sector must contain period/theme props (cannons, watchboxes, fountains, benches, planters, flagpoles, command shelters, crates, barrels, lanterns) placed with `nearDoorDist >= 5.5`, `inHole === false`, and registered in `collision` before `nav.build()`.
5. **CPU / GPU discipline**:
   - Batch static scenery per material (`createStaticBatcher` + `gpuOnly` + `matrixAutoUpdate = false`). Stay well under `<= 300` draw calls, `<= 1.5M` triangles, `<= 60` shader programs, `<= 400 MB` JS heap.

Before finishing, hand off or run `node tools/map-audit.mjs --map <id> --shots` and inspect the screenshots.
