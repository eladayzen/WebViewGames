# SkyShred: the New York flight feel, and the Unreal Engine plan

Written 1 Dec 2026 on branch `claude/skyshred-city`. Reference watched: *Spider-Man 2, Swinging Across New York (4K HDR ray tracing, PS5)*, 7:20, 24 frames sampled and studied. Nothing below is built yet except the placeholder canyon (`?env=city`).

---

## Part 1. What makes the Spider-Man swing feel the way it does (from the video)

1. **The world is blurred, the hero is sharp.** At speed the buildings and cars at the screen edges smear into streaks (0:45, 2:36, 6:16) while the character and the centre stay crisp. Speed is read from the edges, not from a number.
2. **Near things pass very close.** Walls, awnings, trees and signs go by within 10 to 30 m of the camera, on both sides. A canyon with a wide empty middle feels slow; one where something is always rushing past feels fast.
3. **Vertical drama.** The route is a series of arcs: dives down into street canyons (street and traffic 100 m below, 1:04, 1:22), then climbs up over the rooftops (top-down views with the helipad, 0:27; skyline 3:49, 4:07). Buildings are *below* you as often as beside you.
4. **Three clear depth layers.** Foreground facade, a mid layer (the avenue, street, taxis, trees), and a far skyline fading into warm haze. The haze colour and the low golden sun tie everything into one picture.
5. **It is full of New York.** Yellow cabs, crosswalks, water towers and roof vents, billboards, fire escapes, brick next to glass, bridges and the river, a dome, landmark silhouettes at the horizon. No two blocks look alike.
6. **Camera language.** Third person, close behind, wide field of view that widens with speed, a roll into turns, a little lag. Wind lines at the edges.
7. **Look.** Warm, slightly desaturated golden hour; glass reflections; long soft shadows.

## Part 2. The plan for our web game (Three.js), in stages

Honest ceiling: the PS5 ray-traced look is out of reach in a phone WebView. The target is a **stylised, high-production-value New York** that fits the Tales look and keeps 30+ fps on the phone. Everything below is measured against that.

### Stage 1: speed and vertical feel (about 2 days; mostly numbers)
- Raise the flight speed in the city (now 26–48 m/s) to about **70–95 m/s**. Clouds are slow by comparison, which is correct: the buildings are what sells speed, so remove the cloud-wall transitions in the city.
- **Buildings below you as well:** tower tops from 120 m under the lane to 100 m over it, so you see rooftops, helipads and water tanks beneath you, then dive into the canyon, then climb out again. Path profile becomes swing-like arcs (±60 m) instead of a straight descent.
- **Near-pass objects** at 12 to 35 m from the lane: awnings, flags, billboards, crane arms, bridges and arches you fly under (the "ring" can be an arch or a gap between two towers).
- **Camera:** field of view widens with speed (70 → 95), roll into turns, slight lag, wind lines at the edges.
- **Edge blur:** one cheap full-screen pass, a radial blur masked to the screen edges plus a little chromatic fringe and vignette. Optional by quality tier (first thing to turn off on a weak phone).

### Stage 2: a real city kit (about 3 days)
- **Modular tower generator** instead of boxes: base, shaft with setbacks, crown (Art-Deco tops, spires, water towers, rooftop machinery), brick tenements with fire escapes, glass towers.
- **Facade art:** 8 to 12 Tales-style tiles (brick + graffiti, glass, posters, storefronts, rooftop) generated with Kolbo and kept local (rule: no art in the build). A window shader adds random lit windows at dusk so a few tiles go a long way. Four tiles are already requested from the Action session.
- **Street life far below:** instanced yellow taxis and lights moving along avenues, crosswalks, trees, steam vents, street signage.
- **Landmarks:** a bridge to fly under or alongside (Williamsburg style), the river, a dome, an Empire State / Chrysler silhouette at the end of avenues. Hero props can be generated as 3D with Kolbo and cleaned up.

### Stage 3: atmosphere and grading (about 2 days)
- Golden-hour sky, height-and-distance aerial perspective (warm haze that thickens with distance), a colour-grade pass, cheap bloom on lit windows and signs, a sky reflection on glass towers.

### Stage 4: performance and acceptance (about 2 days, measured on the phone)
Budgets: under about 150 draw calls and 400k triangles, 30 fps on the target phone through the APK, no stall at the skate entry. Tests: `tools/` scripts that count what is on screen per frame, plus a phone run. Acceptance for the feel (measured, not argued): at least 70% of the time something passes within 40 m on both sides; rooftops visible below the lane in at least half the level; a taxi stream visible on every avenue stretch.

### What I need to decide with you
Realistic vs Tales-stylised facades (my default: stylised, consistent with the art you already approved); how much the player controls height (my default: still rails, paths shaped like swings); whether the skate deck becomes a rooftop or a skybridge.

---

## Part 3. Moving the whole game to Unreal Engine

### The decision that comes first (not a detail)
GoBalance is a **Unity** app. Our web games run inside it in a WebView and read the balance board through the native bridge. **An Unreal game cannot run inside that WebView or inside the Unity app.** So "move to Unreal" means one of:
1. **A separate Unreal app** that talks to the board itself (we would need the board's Bluetooth/sensor protocol or an SDK from the GoBalance team), shipped as its own app or launched from the main one.
2. **Streamed** (Unreal runs in the cloud, video to the phone): the best graphics, but latency, server cost and connectivity make it a poor fit for a balance game.
3. **Unity-native** (not Unreal): rebuild in Unity with URP, inside the product, with NYC assets from the Unity Asset Store. Much simpler to ship than 1 or 2 and still a big graphics step up. Listed so the decision is made with all options in view.

Everything below assumes option 1. The first milestone exists to answer these questions cheaply.

### What Unreal gives us, and the limits to check
- Gives: much better lighting, reflections and post effects; Niagara VFX; Fab marketplace assets (New York and generic city kits, props, traffic); strong tools for cinematic cameras; spline-based flight paths.
- **Mobile limits to verify early:** the headline features (Nanite, Lumen, virtual shadow maps, Epic's *City Sample*) are PC and console class. On phones we get the mobile renderer: baked or simple lighting, strict triangle and texture budgets, larger app size (often 200 MB+). So the "much higher graphics" claim depends on the target device list. If the target is high-end phones only, it works with care; if the product's players have mid-range phones, Unreal quality shrinks to roughly what a good Unity URP build gives.
- **Assets:** search Fab for New York / Manhattan kits and check each for mobile-readiness, polygon counts, texture sizes and that its licence allows use in a shipped game (the Fab standard licence generally does; verify each item). Photogrammetry streaming (Cesium) is a possible route; its data terms must be checked before relying on it.
- **IP:** all TMNT / Viacom art and characters stay internal; the same "no art in the repo" rules apply to the Unreal project.

### What has to be rebuilt (the systems list)
| Web game today | Unreal equivalent |
|---|---|
| Path legs and sections (`path.js`) | Spline actors with section data tables; gates and rings as trigger volumes |
| Glide controller (lean left/right, speed, camera) | Pawn with a spline-follow component and a custom camera rig (FOV, roll, lag) |
| Auto-aim and lock-on, guns and missiles | Gameplay ability component; Niagara tracers and explosions |
| Drones, enemy fire, shield | AI with a state machine (shoot / flee), projectile pool |
| Skate mode: dive, flip, deck, ship-stuff, scrap into the bag | Animation Blueprint states, a Niagara debris system with a magnet to a socket |
| HUD and screens (Action look) | UMG widgets (portrait ring, plate, circle abilities, comm panel) |
| Donnie (a recoloured rig today) | A proper Donnie character with a cel-shaded material and outline post-process in the Tales style |
| Board sensor via bridge | A plugin or native module that reads the board; keyboard and touch stand-ins for development |

### Milestones (small team, all estimates need checking)
- **M0, 2 weeks: feasibility spike.** A mobile-renderer Unreal project, a NYC kit on a spline, a placeholder Donnie flying through it, measured on 2 or 3 real phones. Decide: Unreal (separate app), Unity-native, or stay web.
- **M1, 3 weeks:** the flight loop, camera, rings, and the HUD.
- **M2, 3 weeks:** combat: lock-on, drones, enemy fire, shield.
- **M3, 3 weeks:** skate mode, the dive and flip, ship-stuff and scrap.
- **M4, 3 weeks:** levels, audio, effects pass, polish, and the new Donnie look.
- **M5, 2 weeks:** board integration, packaging, store and release steps.
Roughly 4 to 5 months for a small team from a decision to a shippable version, versus weeks of iteration in the web game. The web game stays valuable either way: it is the playable design spec for feel, pacing and level layouts.

### My recommendation
1. Finish the web New York prototype (Part 2, Stages 1 to 3) to lock the *feel* and the level design, because it is cheap to change.
2. In parallel, run **M0** (the Unreal spike) with the same level on a spline, to get real phone numbers and answer the GoBalance integration question with the product team.
3. Decide at the end of M0, with numbers, between Unreal, Unity-native or staying web.

### Questions for the GoBalance side before M0
- Which phones and minimum specs do we target?
- Can a non-Unity app read the board (is there an SDK or documented protocol), or must games live inside the Unity app?
- Is a separate app acceptable for distribution and for the lobby?
- Who owns the Fab / Epic accounts and licences?
