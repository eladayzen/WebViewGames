# Quick test: does TMNT Rooftop Run look better as retro pixel art?

Written 2026-12-02. This is a brief for a session (new or this one) to run a fast, cheap look test. It is not the full pixel version; that is `PIXEL_SESSION_BRIEF.md`.

## The question

Is a pixel-art look promising enough to be worth building properly? The answer should come from something Elad can see and, if possible, play, in a few hours of work and little or no art spending.

## What not to do

- Do not change the game's rules or levels. This test is about the look only.
- Do not build a new renderer. That is the full version.
- Do not touch the main branch of work. Use a separate branch off `claude/tmnt-night-vibe` (for example `claude/tmnt-pixel-test`) so the gameplay work is not disturbed.
- Do not drop anything into gobalance. This is browser-only.

## The test, in three passes

Stop after any pass if the answer is already clear.

### Pass 1: pixel filter on the existing game (no art, about an hour)

Draw the current three.js game small and scale it up with hard pixels:

- Render to a low-resolution target (try 320 x 180 and 426 x 240) and scale to the screen with nearest-neighbour filtering.
- Reduce colours to a fixed palette of 24 to 32 (a small shader step, with optional ordered dithering).
- Turn off soft effects that fight the look: bloom, fog gradients, smooth shadows.
- Drive it from a URL switch, for example `?pixel=1`, so both looks can be compared on the same run by reloading.

This gives a playable "pixel-ish" game. It will not look like hand-made pixel art, but it shows whether the game reads at low resolution: can you still see the turtle, the crates and the roof edges?

### Pass 2: one mock-up frame of the real target (cheap, needs cost approval)

- Take one screenshot of the game mid-run.
- Use Kolbo to produce two or three pixel-art versions of that exact frame in different eras: arcade 1989, 16-bit console (Turtles in Time), and a modern chunky style.
- State the credit cost and get Elad's OK before generating.
- Downscale each result to the target grid and snap to a palette so it is honest pixel art, not a soft imitation.

This shows the look a real pixel version would aim for. It is a picture, not playable.

### Pass 3: sprites in the real game (only if 1 and 2 look good)

- Replace only the turtle, one enemy and the crate with flat pixel sprites (camera-facing planes) inside the Pass 1 filter.
- A 6-frame run cycle and one jump frame are enough.
- Leave buildings and backgrounds as they are.

This is the nearest thing to the real version without building it.

## What to hand back to Elad

- A link with the switch, so he can play both looks: `http://localhost:8170/?pixel=1` and without it.
- One side-by-side image: current look, filter look, and the mock-up frames.
- Three sentences: what read well, what broke, and a recommendation to go ahead or drop it.

## Things to watch for

- **Readability on a tablet at arm's length.** The player stands on a board, far from the screen. Small pixel characters may be harder to read, not easier.
- **Speed.** At 13 metres per second, low resolution can make scrolling look jittery. Snap the camera to whole pixels and check.
- **The preview server** binds IPv6 only: use `localhost`, not `127.0.0.1`.
- **House rules** are in `PIXEL_SESSION_BRIEF.md` (no commits to gobalance, no push without Elad asking, Kolbo cost confirmation, nothing kept in /tmp).
