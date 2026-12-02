# Brief for a new session: the pixel-art version of TMNT Rooftop Run

Written 2026-12-02 by the session that built the three.js version. Read this first. It is meant to be enough to start without the old conversation.

## The goal

Build a second version of the same game in a full retro pixel-art style, so Elad can play both and decide which is better. Same rules, same levels, same feel of control. Only the look and the sound differ.

**Do not start until Elad says the gameplay is fun.** The gameplay plan is in `FUN_PLAN.md` next to this file. A pixel version of a boring game answers nothing.

A quick look test comes first and can be run at any time: see `PIXEL_QUICK_TEST.md`. Build the full version below only if that test looked promising.

**The game must be easy.** The balance board is hard to control. Read section 0 of `FUN_PLAN.md` before changing anything that affects how the game plays or how clearly things read on screen.

## The one idea that makes this cheap

The rules of the game do not draw anything:

- `src/game/world.js` generates the level from a seed. It is pure data.
- `src/game/runner.js` moves the turtle and reports events through hooks.
- `src/game/constants.js` holds every tuning number.
- `tools/sim.mjs` plays the game headless with a bot, with no browser.

So the pixel version is **a new renderer on the same game**, not a second game. It must import the rules, never copy them. If the rules are copied, the two versions drift apart and the comparison stops being fair.

## Folder structure to set up

```
WebViewGames/
  shared/tmnt-run-core/        the rules, used by both versions
    game/                      world.js, runner.js, constants.js
    input/                     input.js (keyboard + balance board)
    systems/                   scoreboard.js, audio engine
    ui/                        devUnlock.js, settings logic
  TmntRooftopRun/              the three.js version (exists)
    src/render/                scene.js, turtle.js  (3D only)
  TmntRooftopRunPixel/         the pixel version (new)
    src/render/                canvas 2D renderer, sprite sheets
    src/assets/                pixel art
    docs/STYLE.md              the pixel style guide
```

Moving the rules into `shared/tmnt-run-core` is the first job, and the three.js version must still build and pass the bot afterwards. Check whether the old session already did this move before doing it again.

`TmntRooftopRunPixel` is a new folder name, so it gets its own save data and its own lobby tile. Never rename `TmntRooftopRun`: its folder name is its permanent save key.

## What the renderer has to provide

The three.js renderer returns this, and `main.js` calls only these. A pixel renderer with the same list drops straight in:

- `resize()`, `frame(dt, state)`, `ready`: lifecycle and the per-frame draw.
- `burst(x, y, kind)`, `smash(...)`, `bonk(x, y)`, `shake(amount)`: effects triggered by game events.
- `screenOf(x, y)`: world position to screen pixels, used by pop-up text.
- `resetCamera()`: called on respawn and restart.

This list will grow during the gameplay work (combo, toys, zones). Read the current `main.js` for the real list at the time you start.

## Pixel rules to hold to

- **One internal resolution**, drawn to a small canvas and scaled up by whole numbers only, with smoothing off (`image-rendering: pixelated`). Suggested: 320 x 180 for landscape. Confirm the screen shape with Elad first.
- **One pixel size everywhere.** No sprite is ever scaled by a fraction or rotated freely. Mixed pixel sizes are what makes fake pixel art look fake.
- **A fixed palette**, 24 to 32 colours, written down in `STYLE.md`. Danger and reward each own a colour that backgrounds never use.
- **World units to pixels is a constant** (for example 12 pixels per metre), and the camera snaps to whole pixels.
- **Frame animation only**: run 6 to 8 frames, jump, double jump, slash, stomp, hurt. Advance run frames by distance travelled, not by time.
- **Parallax in layers** with whole-pixel offsets.
- **Sound to match**: chip-style effects and music, behind the same audio interface.

## Art sources

- The `TMNTArtGen` skill and the shared CharacterPipeline cover four TMNT styles. The `classic` (retro) style is the nearest starting reference for a pixel look.
- The `kolbo` and `kolbo-mcp-basics` skills cover generation. AI image models do not produce true pixel grids: generate at high resolution, then downscale to the target grid, snap to the palette, and clean by hand or script. Budget for that cleanup step.
- Every Kolbo spend needs Elad's cost confirmation first.
- Every art and audio file needs its source recorded. The gobalance gatekeeper holds any drop with unrecorded art.

## Rules of the house

- The game runs inside a Unity WebView on a balance board. Never edit the Unity side.
- Never commit in gobalance. Drops go through the gobalance gatekeeper session (`eladayzen-80` as of 2026-12-02). Message it before shipping with the commit hash and the dist path. It rebuilds from a clean checkout, so the dist must come from a pushed commit with a clean tree.
- Do not commit or push unless Elad asks.
- Never keep files that matter in /tmp.
- The bot must lose 0 lives across 20 seeds before any drop: `node tools/sim.mjs 20 240`.
- Elad plays on keyboard in the browser first (left, right or Space to jump), then on the board in a build.
- Read `../GOBALANCE_SDK.md` and `../brief-for-webgames.md` for the host rules, and the memory note "Dropping a web game into GoBalance" for the traps.

## First tasks for the new session, in order

1. Read `FUN_PLAN.md`, this file, and `src/main.js` of the three.js version.
2. Confirm with Elad: screen shape, internal resolution, and which TMNT era the pixel look should echo (arcade 1989, SNES Turtles in Time, or Game Boy).
3. Move the rules to `shared/tmnt-run-core` if not already done; prove the three.js version still builds and the bot still passes.
4. Write `STYLE.md` and get one hero frame approved: the turtle, one roof, one enemy, on one screen.
5. Build the canvas renderer with flat coloured boxes first, so the game is playable before any art exists.
6. Replace boxes with sprites, zone by zone.
7. Put both versions side by side for Elad.
