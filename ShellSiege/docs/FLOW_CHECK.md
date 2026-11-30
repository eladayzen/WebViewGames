# Flow check against the Figma flow chart (30 Nov 2026)

Chart: FigJam board "GameDesigns-TMNT" (EXJS0ZEyZsui1cP8V00oO1), the original nodes at the top. Each step below was run in the real game at 915x515
(Chrome, a clean browser, then a second visit with the saved slot), not just read in code.

| Chart step | In the game | Checked |
|---|---|---|
| Enter game from lobby | title screen (`showTitle`) | yes |
| All slots empty -> Start new game | no slot list: straight to a new slot | yes |
| Existing slots list (level reached, skill icons; delete when all full) | `showSlots`; delete = tap twice; "all full" banner | yes (1 slot, 4 slots) |
| Level 1 -> Level travel to show potential (advanced levels, then back to level 1) | `levelTravel({from: 4, to: 1, enter: true})` | yes |
| Enter level | ENTER LEVEL button; the strip waits for it (new in this pass) | yes |
| Existing slot -> Enter level | the same screen, already on the slot's level, button immediately | yes (second visit) |
| Room start | banner + level tag; first-time fight explainer once | yes |
| Giveaway: choose / shuffle new weapon | pick of two with small left/right arrows (NO shuffle, Elad 30 Nov), AFTER the room banner (new order); the chosen card is big in the centre, then its icon circle flies out, the card shrinks away, the whole build stack (weapons + skills) arrives in the middle and the icon lands in its socket with a ring pulse (designed on the Figma page "Build stack beat (Direction 2)"; no tray, no burn); `?choice=off` brings back the wheel | yes |
| Fight (+ explain, Donnie's drops, temporary weapon) | fight phase, explainer, Donnie box and comm | yes (box not re-tested) |
| Lose -> Run summary -> Back to room 1 | "BACK TO ROOM 1" button, comforting title, summary; restarts room 1 of the same level | yes |
| Middle room win -> Room traveling -> Next room | time-jump screen, then the next ROOM START | yes (4 jumps) |
| Last room win -> celebration + stats -> Character level up -> Level traveling -> Enter level | confetti + stats, permanent skill pick, level-clear sheet, level travel with the star, ENTER LEVEL, next level | yes |

Changes made in this pass: giveaway moved after room start (core/run.js, core/transition.js, tests), ENTER LEVEL on every level travel, existing
slots go through ENTER LEVEL, the death button reads BACK TO ROOM 1, the giveaway default is the pick with shuffle, and every level has its own
definition in core/breeds.js (name, roster per room, boss, room looks). Only five floor paintings exist, so each level still uses all five.

Not in the chart / not done: pause "restart room"; separate delete-confirm dialog (tap twice is the confirm); a per-level environment (needs new paintings).
