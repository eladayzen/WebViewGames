# TmntSurvivor reference art

Source material and the raw generator output, kept so the shipped assets in
`../assets/` can be rebuilt rather than re-invented. Nothing here is loaded by
the game.

## Where the look came from

Official TMNT style-guide patch art (`TMNT_M1_SG_PATCH_007`-`011`) in
`~/Documents/TMNT/tmnt babies/`, plus `Survivor art camera.jpeg` in the same
folder for the camera. **The camera is the important one**: the world is seen
from above but the characters are drawn flat, from the side. That is why there
is one drawing per character instead of eight, and why nothing in
`src/systems/sprites.js` ever sets `rotation`.

## Previews

| file | what |
|---|---|
| `characters-side-view.jpg` | the first static set, with a row at actual game scale |
| `characters-walk-cycles.jpg` | all five 4-frame cycles, aligned |
| `street-and-decals.jpg` | the road tile and the four decals, as generated |
| `leo-idle-and-shuriken.jpg` | the 2-frame idle with the launcher, and the star |
| `leo-armed-walk.jpg` | the armed walk, four frames plus an onion skin of all four |
| `foot-shooter-recolour.jpg` | the grunt and the shooter variant, side by side and at game scale |

## Rebuilding an asset

All four scripts live in `../../tools/kolbo-assets/`.

    # character: strip -> aligned frames -> one sheet
    python3 slice_strip.py walk_leo_raw.png /tmp/f_ 4
    python3 pack_sheet.py  /tmp/f_ 4 ../assets/turtle_leo_walk.webp

    # the idle is the same pipeline with a different frame count
    python3 slice_strip.py idle_leo_raw.png /tmp/i_ 2
    python3 pack_sheet.py  /tmp/i_ 2 ../assets/turtle_leo_idle.webp

    # a single cutout (eyes survive: this floods in from the border rather
    # than keying every near-white pixel, which remove_white_bg.py does)
    python3 cutout_flood.py in.png out.png 256

    # the road tile
    python3 seamless_tile.py road_raw.png ../assets/road_tile.webp 512

`seamless_tile.py` prints the edge mismatch next to the natural difference
between two adjacent interior columns. The tile is seamless when those two
numbers are about equal; claiming it by eye is how a grid of lines ships.

## Matching a new clip to an existing one

Every generation renders the character at its own exposure. Leo's armed walk
came back 10 points more saturated and 11 brighter than his idle at an
identical hue -- invisible side by side on a sheet, obvious when the two
clips ALTERNATE, which is exactly what they do every time the player starts
or stops. So a new clip is matched to the one it will alternate with:

    python3 match_palette.py aleo_0.png ileo_0.png out_0.png

It scales saturation and value by one global gain each, measured over every
opaque coloured pixel, and leaves hue alone. It took the skin from 72/71 to
64/63 against the idle's 62/60, and the mask from 79/87 to 70/78 against
73/81 -- a mismatch of 2-3 points instead of 10.

Only do this between clips of the SAME character. Matching different turtles
to each other would flatten the variation that makes them look hand-painted,
and two turtles' skins are never adjacent on screen anyway.

## Making an enemy variant

The shooter is the grunt sheet with its wraps moved from crimson to amber.
No generation, no credits:

    python3 recolor_hue.py ../assets/foot_ninja_walk.webp out.png 0 38

Only the saturated wrap moves -- the charcoal body is below the saturation
floor and is left byte-identical, so the two variants still read as the same
character doing a different job.

**Not a runtime tint.** Pixi's tint multiplies, so it can only darken, and
the Foot is already near-black with one bright sash that is the only thing
making him readable against the street. Any tint dark enough to mark a
variant also takes the sash out.

## Checking a new clip lines up with the old one

Measure, do not eyeball. Two numbers decide it:

- **the weapon band** -- the bbox of the middle third of each frame. Across
  Leo's armed walk it is 33-205, 33-204, 33-204, 36-202 out of 209px, so the
  launcher is locked to within 3px and does not swim while he walks.
- **the head and weapon centres as a fraction of cell width**, compared
  between the two clips. Leo's head sits at 0.449 idle / 0.453 walk and the
  weapon at 0.582 / 0.568, so nothing jumps sideways at the swap. Feet differ
  by more (0.513 / 0.470) and should: the walk splays its legs.

## Still open

The other three turtles are on their ORIGINAL empty-handed walk cycles and
have no idle, which is why `IDLE_SHEETS` in `src/systems/sprites.js` lists
Leo alone. They are not reachable in a single-player run -- seat 0 is always
Leo -- but each needs an armed walk and an idle before co-op can use them.
