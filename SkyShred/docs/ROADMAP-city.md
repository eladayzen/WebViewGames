# SkyShred New York: roadmap (2 Dec 2026, branch claude/skyshred-city)

Source: Elad's feedback after the first city prototype (`?env=city`). Every point he made is below, with the phase that handles it.

## The loop he described
1. **Start standing on a high tower.** Jump, dive a few floors past the facade, level out into a glide between the buildings (the "Spider-Man" altitude band, just above and a bit below the skyline).
2. **Glide through the city**, with turns: the route takes real left and right corners between buildings. Sometimes lower buildings are *below* you.
3. **Drop to the road** (the moment he liked): he lands on a street, which turns just as the route turns. He is low on energy.
4. **Road run:** survive without hitting cars, picking up energy. Lean left/right only.
5. **Launch:** at the end of the road section the energy boosts him up, high again, back to tower height. Repeat with a new district.

## His points, and where they go
| # | Point | Phase |
|---|---|---|
| 1 | No sky furniture in the city (no clouds, islands, zeppelins) | **Done 2 Dec** (clouds and cloud wall off in the city) |
| 2 | The first moment, seeing the *ends* of the city, looks bad | Phase 1 |
| 3 | Buildings below me sometimes | Phase 2 |
| 4 | Exciting left/right turns between buildings | Phase 2 |
| 5 | Looks best high up; weaker close to the ground; the drop is a cool moment | Phases 2, 4 (low flight becomes the road run, not free flying) |
| 6 | Landing on the road, energy, cars, reach the end, boost up | Phases 4, 5 |
| 7 | Start on a high tower, dive a few floors, glide | Phase 3 |
| 8 | Roads below that also turn, that I can land on | Phases 2, 4 |
| 9 | A roadmap | this file |

## Phases (each ends with something measured, not argued)

**Phase 1: a city with no edge** (about 2 days)
Build the city as a global street grid (avenues and cross streets), covering all directions, plus a ring of distant skyline silhouettes and haze so the horizon is never empty. Start the camera from the top of a tower, not above the edge of the carpet.
*Done when:* from the highest point, in every direction, no screenshot shows the end of the buildings; 60 fps desktop.

**Phase 2: the route, with real corners and buildings below** (about 3 days)
Invert the generator: city grid first, then the flight route as waypoints along streets (rounded corners), then buildings fill the blocks. Lateral width per street (the avenue is wide, a side street is tight). A height profile that dips into canyons and rises over low blocks, so lower rooftops are below the lane. Camera roll and swoop at each corner.
*Done when:* a leg has at least 4 corners (mixed left/right), the lane never touches a wall (automated check along the whole route), and rooftops are below the lane for at least a third of the route.

**Phase 3: the opening on a tower** (about 2 days)
Start on a tower top: standing pose, the jump, the dive down the facade for a few floors, level out into the glide. The facade passing close is the speed cue.
*Done when:* the opening takes 6 to 9 seconds from the first frame to level glide, with no stall.

**Phase 4: the road run** (about 4 days; replaces the skate deck in the city)
He drops to a street, which follows the route's turns. Cars drive in lanes as obstacles; lean left/right to dodge. Energy pickups along the road fill a meter. Hits cost energy and speed. A short, readable section (about 15 to 25 s).
*Done when:* a headless bot with human-like steering clears it about 70 to 85% of the time, the HUD shows the meter, and the entry and exit are smooth.

**Phase 5: the launch** (about 2 days)
At the end of the road he boosts up to tower height, with the height tied to the energy collected (never zero, so a bad run is still playable). Camera swoop, speed lines, back into the glide in a new district.
*Done when:* the full loop (tower, glide, road run, launch, glide) plays through twice without a stall.

**Phase 6: combat and rings in the city** (about 2 days)
Drones and rings sit in the canyons and between towers; rings can be gaps and arches.

**Phase 7: the look** (about 5 days)
Tales-style facade tiles (generated, kept local), props, landmarks (bridge, river, a recognisable skyline), golden-hour grade, edge blur and speed lines.

**Phase 8: phone and landing** (about 3 days)
Draw-call and triangle budgets (the city is at about 370 draw calls today, target under 150), a phone run through the APK, then one batched Unity drop.

## Decisions I am making by default (say if you disagree)
- Energy is both a meter and the launch height; a bad road run still launches you, just lower.
- Free low flying stays possible in the glide, but the design keeps you at the high band and uses the road run for the "close to the ground" moments.
- Side streets are narrow (about 9 m each side of the centre), the avenue wide; the lane limits follow.

## Status, 2 Dec 2026 (second pass, after re-thinking the plan)
Changed approach: **the city is now built grid-first and the route is carved out of it** (`src/city.js`), instead of rows of buildings laid along the route. That one change gives no visible edge, real 90-degree corners and rooftops below the lane. The road run **reuses the skate mode** (the street is the deck) instead of being a new mode.
Built and measured (headless desktop, `tools/citycheck.mjs`, `tools/cityrun.mjs`, `tools/city.mjs`):
- Phases 1, 2, 3 and first versions of 4 and 5: tower start (standing, jump, dive), 4 corners per leg, a low district, drop to the street, road run with cars + energy meter, boost back up, next leg mirrored.
- Lane clearance: 0 intersections on 3 legs; nearest wall 46 to 50 m from the lane centre; walls on both sides for about 47% of the route; rooftops below the lane for about 20%.
- A full leg takes about 66 s on autopilot, 60 fps, no errors; one dip to about 33 fps for a moment when the next leg's city is built.
- Look: golden-hour sun and sky dome (horizon = fog colour), sun in the glass, one post pass (edge speed blur, glow, vignette, grade; `?post=0` turns it off).
Not done: energy does not change the launch height yet (points only); road is straight (no corner inside the road run); landmarks, river, bridges; facade art; phone test and draw-call trimming; road difficulty tuned only against the autopilot (0 crashes: too easy for a bot, unknown for a person).
