# How TMNT Wave Surf was built — handoff for a new Tales-of-TMNT game

From session webviewgames-1a, 2026-11-11. Everything here is a path on this machine.
This scratchpad (/private/tmp/...) can be wiped: copy anything you want to keep into your worktree.

WT = /Users/eladayzen/UnityProjects/WebViewGames/.claude/worktrees/dawn-patrol
SP = /private/tmp/claude-501/-Users-eladayzen-UnityProjects-WebViewGames/d22a3046-50fb-4219-b910-d1099361e90c/scratchpad

## 1. Repo, branch, structure

- Repo: WebViewGames (git@github.com:eladayzen/WebViewGames.git), worktree WT, branch `claude/dawn-patrol`.
  - Pushed so far: the PROTOTYPE only (commit c809f2d): `WT/DawnPatrol/experiments/wave-levels/`.
  - The shipped game `WT/TmntWaveSurf/` is **NOT committed yet** (Elad hasn't asked). Read it from disk.
    Don't commit it for me. Make your own worktree + branch for your game.
- Game source: `WT/TmntWaveSurf/`
  - `index.html`: the GoBalance contract lives here. It has the rAF shim with `__pumpFrames`, the error bridge,
    `#gb-back` X with the `__gbBack` hook, `#gameover-overlay` + `#restart-button`, and the confirm and quit boards.
    Copy this pattern, but per memory "no cross-game templating", the game itself is designed fresh.
  - `src/main.js`: boot, run state machine (countdown/running/dead/quit), the single rAF loop, dev mount.
  - `src/game/constants.js`: all tuning (PHYS, presets, GAME, RUN, INPUT).
  - `src/game/surf.js`: rider physics, enemies, pickups, shooting, boss.
  - `src/wave/wave.js`: Three.js toon wave plus the ink post-pass shader.
  - `src/input/input.js`: keyboard/pointer/board input.
  - `src/ui/hud.js`, `devPanel.js`, `devUnlock.js` (hold lives for 7 s, then code 2128), `settingsPanel.js` (sensitivity).
  - `src/systems/scoreboard.js`: GoBalance.submitScore / getScoreboard family board.
  - `src/data/avatars.js`, `src/assets/*.webp`.
  - `tools/convert-sprites.py` turns the prototype PNGs into webp. `tools/drive.mjs` is the headless driver.
- Build output: `WT/TmntWaveSurf/dist/` (Vite; `assetsInlineLimit:0`, so sprites stay real files; see `vite.config.js`).
- Shipping to Unity: copy dist into `~/UnityProjects/gobalance/Assets/StreamingAssets/TmntWaveSurf/`.
  - Script: `SP/land_tmntwavesurf.py <dist> [--dry]`. It writes `manifest.txt` (index.html first, every file, no folders)
    and a `.meta` beside every file and folder, keeping old GUIDs. It then verifies the manifest against disk, checks for orphans,
    and checks GUID uniqueness across Assets. Change DEST for your folder.
  - The folder name becomes the permanent save/score key (TmntWaveSurf -> web_tmnt_wave_surf). Pick it once.
  - NEVER commit in gobalance. Ping the lead session **eladayzen-04** before and after copying.
    It commits, wired TmntWaveSurf into the TMNT lobby (gobalance commit 6f5b10d6), and opens the PR that builds the APK.
  - Lobby thumbnail: `SP/thumb_out/TMNT Wave Surf.png` (200x226). Made with the thumbnail-create-from-screenshot skill.

## 2. Build / serve / test

```
cd WT/TmntWaveSurf && npm install && npm run build      # vite 6, three 0.160.0
npx vite preview --port <free>  (or npm run dev)         # ports 5181 and 8140 are taken by other sessions; 8790 = my prototype
VW=1280 VH=720 node tools/drive.mjs steps.json [?dev=1]  # headless, MUTED Chrome against dist/; shots -> shots/<name>.png
PRELOAD=SP/mock.js node tools/drive.mjs ...               # mock window.GoBalance / __gbSensor for scoreboard + board tests
```
Step format (see header of drive.mjs): `{wait}|{eval}|{shot}|{key,up?}|{click}|{press:[x,y],up?}|{log}`.
Example step files: `SP/b.json`..`g.json`, `SP/devsteps.json`. Headless Chrome needs `--use-angle=metal --enable-gpu`
for WebGL (already in drive.mjs). ALWAYS keep `--mute-audio`.

## 3. Art guide

- Style guide PDF: `~/Documents/TMNT/StyleGuides/OneDrive_1_9-6-2026/Tales of TMNT Style Guide/TMNT_2024_SG_REV1.pdf`
  (345 MB, too big for Read; render pages with pymupdf).
  - Rendered pages: `SP/sg/pages/`, `SP/sg/hires/`. Contact sheets: `SP/sg/sheet_*.png`. Extracted text: `SP/sg/text.txt`.
  - Best pages: pp.21–24 are the turtle pose sheets (p.23 Mikey, including skateboard). p.26 is group art, p.29 the palette, p.30 the fonts,
    p.25 villains, p.43 the NYC comp.
- Palette (p.29): #00ff1e green, #00c9ff, #d60f0f, #662d91, #f15a24, #e800a6, #ffd400.
- Look: thick, slightly rough dark-brown/black ink holding lines with varied weight; flat cel colour with 1–2 hard shadow tones;
  dry-brush/pencil grain; thin cyan rim-light on shadow edges. The world is NYC red brick, rooftops, purple graffiti and ooze green.
  Teen proportions: Mikey is shortest (5'6"), Raph tallest (6'2"), lanky with long limbs and big 3-toed feet.
- Style-guide crops used for the DNAs: `SP/sg/cuts/` (style_comp_nyc, style_leatherhead, style_rayfillet, style_scumbug_wingnut,
  mikey_003_kick, mikey_005_stand, mikey_006_skate, mikey_007_crouch).
- Kolbo Visual DNAs (reuse them, no need to recreate):
  - `@tales_tmnt_style`, id **6af2e416f1da97211468d8a9** (style).
  - `@tales_mikey`, id **6af2e4219ad55a89f3ecf6f7** (character).
  - Only Mikey has a character DNA. For another turtle, make one from the matching p.21–24 crops the same way.
- Model: `nano-banana-pro` (generate_image) with BOTH DNA ids. Tag `@tales_mikey` / `@tales_tmnt_style` IN the prompt text.
  ~18.2 credits per image.
- Exact Mikey prompt (4 variations, 1:1, user picked #2):
  > @tales_mikey surfing, drawn in the @tales_tmnt_style art style. Full body, strict side view facing RIGHT, crouched low on
  > a short surfboard in a dynamic surf stance: knees bent, feet apart across the board, arms out for balance, orange bandana
  > tails flying back in the wind, big excited grin. The surfboard is a chunky cartoon board with a bold orange-and-black
  > hazard-stripe graphic. No water, no wave, no scenery: isolated character on a plain solid pure white background, no
  > shadow, no text, game sprite.
- Enemy prompt pattern (DNA style only, plus `reference_images` tagged @Image1/@Image2):
  > @tales_tmnt_style 2D game sprite. <creature description>. Side-on facing left. Thick dark ink holding lines, flat cel
  > color with 1-2 shadow tones. Single isolated character, centered, plain solid white background, no ground, no shadow, no text.
- All generation ids, sessions and credits: `WT/DawnPatrol/.kolbo/production.md`.
- Assets:
  - PNGs: `WT/DawnPatrol/experiments/wave-levels/{mikey_surf,boss,obstacle_a,obstacle_b,projectile,jetski_boss}.png`.
  - Webp: `WT/TmntWaveSurf/src/assets/`.
  - Raw Mikey variations: `SP/mikey/v1..v4`.
  - mikey_surf is a single static frame (side view facing right, crouched on a board). There are NO run-cycle frames.
    A runner needs a new batch-generated run cycle (memory: batch-prompt character sprite sets).
- Cut-out:
  - `SP/cutout_flood.py`: a border flood-fill white key. Use it when the sprite has white inside it (eyes) or a painted ground.
  - Simple sprites: `tools/kolbo-assets/remove_white_bg.py` in the repo.
  - Kolbo removebg is broken.

## 4. Input (GoBalance board — not bobo-host; that's the BoBo Play repo)

- `window.__gbSensor` is a plain global the host rewrites at ~60 Hz. Poll it once per frame; there's no event.
  `x` is lateral lean, roughly -1..1. The `y` sign is Unity-convention (positive = forward); negate it for screen space.
  Prefer lateral only: forward/back is the hard axis on the board (memory: gobalance lean-axis ergonomics).
- My game is ONE hold input: `|x| > press` starts the hold, and it holds until `|x| < release` (hysteresis).
  - Press = lerp(0.60 → 0.15) by player sensitivity 0..100. Release = press × 0.6. Default sensitivity 55 gives press 0.35 / release 0.21.
  - Code: `WT/TmntWaveSurf/src/input/input.js`, `INPUT` in `constants.js`.
- For a "tap to one side" flip: use the same hysteresis but edge-triggered. Fire once when `x` crosses +press (or −press),
  then require it back under release (near centre) before the next flip. Add a ~150–250 ms cooldown.
  Using the sign gives you two directions for free, if you want left vs right to mean different things.
  - Holding centre = `|x| < release`.
- Set `forwardSteeringKeys = false` in the Unity scene config for the game. Otherwise the host also synthesises ArrowLeft/Right from lean.
  If you WANT those keys as your input, leave it on, but don't read both.
- Keyboard fallback: keyed on `e.code` (Unity's synthetic events set `code`): Space / ArrowUp / KeyW = hold.
  Also pointerdown on the canvas. Clear everything on window blur.
- Settings gear → sensitivity: `src/ui/settingsPanel.js`. The host never scales `__gbSensor`; the game must.

## 5. Stack

- Plain JS + Vite. Three.js only for the wave (a toon mesh plus a screen-space ink post-pass).
  Gameplay, sprites and HUD are a 2D canvas (`#fx`) over the WebGL canvas. DOM is used for HUD, boards and buttons.
- ONE document, ONE rAF loop, no iframes. The host injects its SDK only into index.html and pumps rAF only in the top document.
  The prototype's iframe design had to be collapsed for that reason.
- Sprites are single webp images, drawn with ctx.drawImage plus rotate/scale; no sprite sheets.
  Sizing is relative to height (`SPRITE_H_1080 = 205`, so Mikey is 205 px tall at 1080p, scaled by H/1080).
- No parallax layers. The background is procedural in the shader: sky gradient, a NYC skyline silhouette, and the sea.
  For a runner, follow memory "3D env surfaces need real 2D art" and the game-assets-enhancement skill:
  Kolbo-generated layer art with individual sprites, never procedural canvas patterns.
- Landscape, full-viewport canvas, resized from innerWidth/innerHeight every frame. dt is clamped to 0.05.
- webp works on device; no CDN (bundle everything).

## 6. Traps

- dist must be a SINGLE index.html entry. The host pumps rAF only through the shim, so in a WebView a raw rAF never fires.
- `#gameover-overlay` + `#restart-button`: the host synth-clicks restart while the overlay lacks class `hidden`.
  Don't reuse that id for a quit or pause screen.
- manifest.txt is generated at ship time. `rsync --delete` destroys it, and Android won't launch the game.
  New files need fresh .meta files, or GUIDs churn.
- WebGL in headless Chrome needs the angle/gpu flags. Without them it looks like a broken game.
- A Kolbo generate_image can time out client-side yet still be processing. Check get_generation_status before re-firing.
  Shuriken and nunchaku timed out twice, so I drew them in code.
- Shader animation: never multiply a pattern coordinate by uTime (the lip got pointier over minutes). Test at t=3 and t=300.
- Ship the player-facing build with dev tools off. Mine has `DEV_ON_BY_DEFAULT = true` at `TmntWaveSurf/src/main.js:212`,
  on purpose for Elad's testing.
- Elad wants level/look work done on the default look first, verified with headless screenshots and measured numbers,
  not reasoned about. No commit or push unless he asks in that message.
- `pipeline/build-docs/DawnPatrol.md` binds "no jump/weapon/boss"; Elad overrode that in my session.
  Check with him whether your game has a build doc.
