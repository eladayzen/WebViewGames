# ShellSiege style DNA (UI look)

Source: 26 screenshots of a PS4 TMNT roguelike with the same camera angle and loop (Elad's folder "PS TMNT Look pics", 26 Nov 2026).
These are **reference only**. We take the *rules* of the look, never their art, logo or icons.
Status: draft for review. Nothing here is built yet.

## The look in one line

Night-time comic book: a deep indigo-violet world, with **electric blue slanted panels**, **hot orange buttons** and
**glowing magenta/cyan accents**, lettered in **italic brush caps**.

## Colour

| Role | Observed | Use for |
|---|---|---|
| World / background | deep indigo to violet, near black at the edges, vignette | every screen behind a panel |
| Panel fill | bright azure gradient (lighter top edge, deeper blue bottom) | choice cards, menus, detail boxes |
| Panel outline | thick dark navy line plus a thin bright inner highlight | all panels |
| Primary action | orange-to-yellow gradient, dark outline, italic caps | CONFIRM, PLAY, NEW RUN |
| Secondary action | cyan-blue, same shape | RESUME RUN, SAVE SLOTS |
| Victory | yellow banner ribbon, orange outline | LEVEL CLEAR title |
| Stats / ledger | swamp green panel | lifetime stats, run summary |
| Danger | red screen-edge vignette, orange ground rings | low hp, slam telegraphs |
| Accents | magenta and violet glow, cyan sparks | power effects, selected glow |
| Per-turtle wash | Leo blue, Raph red, Donnie purple, Mikey orange behind the portrait | turtle cards |

## Shapes

- **Slanted slabs.** Panels are parallelograms with angled cut corners (about 8 to 12 degrees), never rounded rectangles.
- **Selected state.** The chosen card gets a brighter border, a gold arrowhead tab above it, and its icon bulges out past the left edge.
- **Category tab.** A small tab on the card's top-right corner names the group (NINJA, FLEX, HEX). We would use WEAPON, TURTLE, SKILL.
- **Level tag.** A small "LV1" chip at the icon's bottom-left. We would use it for stack counts.
- **Diamond / hex icon frames** for skills in a row; empty ones shown as dark outlined diamonds.
- **Speech bubble** with a spiked tail and a name tab, for dialogue.
- **Title ribbon.** Screen titles sit on a skewed banner at the top-left.

## Type

- Display: heavy italic comic/brush caps, dark stroke, slight skew. Card titles are the same face, smaller.
- Body: a small plain sans on the panel, one line.
- Numbers: white with a dark outline, floating (damage numbers).
- Footer prompts: tiny italic caps with a button glyph (REROLL, BACK, SELECT).

## Layout patterns we can borrow

1. **Pick one (their "Choose your turtle power").** Three wide banner cards stacked on the left, a detail box on the right,
   reroll and select in the footer. Maps to our weapon pick and the level-end skill pick.
2. **Run slots (their "New run / Resume run").** A card with art, the run time, a row of skill diamonds, and an orange
   NEW RUN or cyan RESUME RUN button. Maps almost one to one to our four slots.
3. **Run summary (their "First victory" and "Lifetime stats").** A ribbon title, a rows ledger, a reward block.
   Maps to our death summary and level-clear stats.
4. **HUD.** A round portrait top-left with small round ability icons beside it, a boss bar top-centre, currency top-right.
5. **Ground telegraphs.** Glowing orange rings with a bright core. Already close to what we do for the slammer.
6. **Level select.** Four columns with a lock icon and "BEAT PREVIOUS CHALLENGE". Not needed for us (no level select).

## What does not carry over

- Their screens are TV-sized. Ours is a **short landscape phone** (915x422, 844x390, 740x360): fewer rows, bigger touch targets,
  no stacked layers. Three stacked banner cards is too tall; we would lay the cards in a row.
- No controller prompts (A/B/X). Touch only.
- Their logo, character art, icons and music stay theirs.

## How we would build it

All of the above is CSS: gradients, `clip-path` for the slanted cuts, borders, text-stroke, and one italic display font.
No generated art is needed for the first pass. The existing floor paintings and icons stay.
Tokens go on `:root` (colours, slant angle, outline width) so the whole look can change in one place.

## Status, 29 Nov 2026

**Built on cut-out sprites (Kolbo method C, then local cutting):** the pick screen (`src/look-sprites.css`) and the in-game HUD
(`src/look-hud.css`, `src/look-hud-sprites.css`). Sprites are in `public/ui/`. The HUD portrait is always Raphael. Each look file has
one `<link>` in `index.html`; delete it to go back one step. The approved HUD frame, the empty template and the cutting script are in
`art-candidates/hud/`. Approval board: Figma file "ShellSiege UI look: style test" (pages "Page 1" and "Layout pass").

**Decided by Elad:** no "?" on the pick screen (arrows only); no PICK or SHUFFLE buttons; headline "Select a weapon ability" above the
cards and "Tilt right or left to select" below; Leo icon painted like the reference; tier names dropped from save slots; HUD top-right
shows the kills count; lamp stands and inside walls and pillars removed from the board for now (`?props=1` restores them).

**Open:** death screen, level clear and pause/quit still CSS-only; ability icons still flat; sprite edges slightly rough.

**PIVOT (29 Nov, feedback from the boss):** the PlayStation references look good but are "a bit off" for what we want. Pull the UI closer
to the UI world of **Sewer Shred**. The TMNT character style (toddler / TMNT_M1 look) is a **hard lock**. The comic-night palette above
is therefore under review: it is the PlayStation look, and the sprites cut from it may be replaced.


## Status, 30 Nov 2026 (Direction 2)

Elad rejected the Sewer Shred direction as too close to that game and asked for something older and cooler: Donnie sends Raphael into the
Technodrome's time-and-dimension machine, and they jump through places clearing enemies. **Direction 2 = Technodrome chrono terminal**
(`src/look-d2.css`, loaded last after `look-ss.css`; delete its one `<link>` in `index.html` to go back): chamfered steel panels with a cyan
edge light, Chakra Petch italic caps (SIL OFL, `public/fonts/`), Tales palette (cyan #35e0ff, magenta #e800a6, yellow #ffd400, hazard orange
#f15a24). Mock-ups: FigJam board "GameDesigns-TMNT" (17 screens) and the design file page "Flow screens (Direction 2)".

**Built in the game (CSS plus small DOM/JS changes):** in-run HUD (Raph in a chrono ring = room progress, room plate, level tag, kills pill,
Donnie comm panel, ability circles), pause, quit, slots (incl. all-full with delete), level travel strip (level 1 uses the Technodrome shot
`public/ui/lv01-technodrome.jpg`), weapon/skill pick, the roll dial, run summary, level clear. Level names live in `src/core/story.js`.
**Added later the same day:** title screen (`showTitle` in `ui/lobby.js`), first-time fight explainer (`ui/explainer.js`, once per device, `?explain=1` forces it),
the time-jump screen between rooms (`ui/travel.js`, replaces the door map), Donnie's line and a warp backdrop on level travel (also the level-traveling
transition after a clear), (a shuffle button was tried and removed again on Elad's say-so: the pick is two cards with small left/right arrows). After a pick the chosen card stays big in the centre in the new style and fades; the old fly-to-tray and the burn effect are gone.
**Still not built:** the pause "restart room" button; delete keeps the existing tap-twice confirm (restyled).
Also fixed: NEW GAME crashed (a `let kills` used before its declaration in `main.js`).
