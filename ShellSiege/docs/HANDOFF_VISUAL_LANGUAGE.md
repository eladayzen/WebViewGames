# ShellSiege: visual language handoff (turtles + UI)

Written 30 Nov 2026 by the session that did the UI work. Read this whole file before touching anything.
Worktree: `/Users/eladayzen/UnityProjects/WebViewGames/.claude/worktrees/sewer-swarm/ShellSiege`, branch `claude/sewer-swarm`.
Stack: three.js r185 + Vite 6. Dev server: `npx vite --host 127.0.0.1` -> http://127.0.0.1:5173/ (may need restarting).
Sewer Shred (the style reference game) runs from the `sewer-shred` worktree on port 5190.

## 1. The question for the next session

Elad wants to know which is better for keeping the four turtles on-model, in the Sewer Shred UI world:

- **Route K: create a Kolbo Visual DNA per turtle** (Leo, Raph, Mikey, Donnie) in the Tales of TMNT style, then generate with `@Name`.
- **Route L: build it locally in our own system**, the way this session did: own written style text, reference images passed by hand, plus local cutting
  (PyMuPDF extraction, PIL/cv2 crops) of the real guide art. No Kolbo DNA objects.

Bring back a **measured comparison** (same prompts, same references, credits and results side by side), not an opinion.
"Measure, don't infer" is the house rule.

## 2. Hard locks and standing rules (do not re-litigate)

- **Character style is a hard lock** (boss, 29 Nov). The UI moves toward Sewer Shred, the turtles do not drift.
- **DECIDED by Elad (30 Nov): we keep TWO character styles, and we are building a method that works for both.**
  1. **m1-toddler** (renamed 30 Nov by the pipeline owner; earlier called "M1"): the chunky toddler "babies" sheet. Used by Sewer Shred and the Survivor project.
     NOTE: "M1" now means the Mutant Mayhem TEEN CGI style, and there are two more styles (`classic`, retro 80s/90s). See ~/Documents/TMNT/CharacterPipeline/README.md "Four styles".
  2. **Tales style**: the Tales of TMNT 2024 style guide (teen proportions, thick ink, cel colour). **This is the current focus.**
  Build and prove the per-turtle method on Tales first, then repeat it for M1. Keep each style's references, DNA names and outputs separate
  (suggested names: `RaphTales`, `RaphM1`) so they never mix. Do not use one style's art as a reference for the other.
- **Raphael is always the HUD portrait** (top-left), whichever turtle you play.
- **Never commit, push, or drop anything unless Elad asks in that message.** Approval does not carry forward. Never `git stash` bare in this shared repo.
- Mobile UI: real device is a short landscape phone. Check 915x422 / 844x390 / 740x360 (we have mostly looked at 915x515). No overlapping layers.
- Mute headless browsers (`--mute-audio`).
- Kolbo spend: check credits and tell Elad the cost before generating. Never pass `project_id` unless he names one.
- Do not copy third parties' art into the repo for shipping. The guide is (c) Viacom; it is reference and internal in-game use only.

## 3. Everything learned about Kolbo and style transfer

### 3.1 What moodboards and Visual DNA really are (tested 26 Nov 2026)
- A **moodboard** is a ~50-word master prompt, a one-line style guide, and some images. Nothing deeper.
- A **Visual DNA** is stored text, injected into the prompt when `@name` appears in it, plus up to 4 images passed as references. Also rebuildable by hand.
- DNA names with a space or "(1)" in them will **not** bind to `@name`. Use one clean word.
- Kolbo's MCP instructions require each DNA to be tagged `@Name` inside the prompt text and each reference as `@Image1`, `@Image2`... in the prompt;
  an untagged attachment is silently ignored but still billed. Order is the contract: append references, never insert.

### 3.2 The three methods tried on one UI screen (GPT Image 2.5 Sunburst, 2K, 16:9, 16 credits for 2 images)
| Method | What it is | Result |
|---|---|---|
| A. Kolbo moodboard | auto-generated text from the screenshots | misread the source (yellow buttons, pink/green glows, near-black panels), invented banner text |
| B. Kolbo Visual DNA | stored text + up to 4 images | drifted purple, **leaked a source portrait** into the output |
| **C. Own text + 4-6 screenshots as `reference_images`** | you write the style paragraph yourself | **won**: best fidelity and control |

Important caveat: this test was on **UI screens, not characters**. It says nothing yet about whether a per-turtle DNA beats method C for **character
consistency**. That is exactly the open question. Do not assume the UI result transfers.

### 3.3 Models and costs (checked 29 Nov)
- Image: `gpt-image-2.5-sunburst`, 2K: about 8 credits per image. Other options in the Kolbo skill: `nano-banana-pro`, `gpt-image-2`, and for edits
  `nano-banana-pro/edit` and `gpt-image/1.5-image-to-image` (better when the pose really changes).
- SFX: `elevenlabs-sfx-v3` is about 1 credit a clip. Older SFX models cost 4 to 7. (Not relevant to look work, but it is cheap.)
- Reference images must be **URLs**: `upload_media` first. Flatten transparent PNGs onto a real white RGB background before uploading, or the
  alpha comes back noisy.
- `edit_image removebg` was broken in July. Use local keying (`tools/kolbo-assets/remove_white_bg.py` in the repo) for white backgrounds.
- `generate_image` `num_images` gives variations in one call. Always pass an explicit `model`.

### 3.4 Safety filter (this cost us two flagged, uncharged images)
Combat-looking screenshots or wording are flagged as sensitive ("throwing a star at an enemy" plus a boss-fight reference, twice). Fix: use calm base
images (menus, HUD empties, character stills) and neutral wording ("cartoon", "friendly", no fight verbs). Flagged images were not charged.

### 3.5 The empty-template route (what produced the HUD frame)
Instead of asking Kolbo to invent a whole HUD, make a **clean empty template** (`art-candidates/hud/HUD-empty.png`), have Kolbo paint the styled
frame onto it, then cut the pieces locally with `art-candidates/hud/cut.py` (colour-key to alpha, bbox crops). Mask colours must not appear in
the art, otherwise the outline is eaten (colour-key outline loss was one of our bugs).

## 4. What the local route (Route L) already has

### 4.1 The Tales of TMNT 2024 style guide, extracted
Source PDF: `~/Documents/TMNT/StyleGuides/OneDrive_1_9-6-2026/Tales of TMNT Style Guide/TMNT_2024_SG_REV1.pdf` (62 pages, 345 MB, too big for Read).
**Use the extracted library instead:** `~/Documents/TMNT/StyleGuides/_extracted/Tales_of_TMNT_2024/` (outside the repo, 118 PNGs, 191 MB, plus all
62 pages as JPGs). Its `README.md` has the style rules and `palette.json` the colours. Layout:

- `characters/{leo,raph,mikey,donnie}/<who>_NN_<pose>.png`: 7 transparent poses each, 600 to 2800 px tall, exact extractions (pages 21 to 24).
- `lettering/heroes/` (4 graffiti names), `lettering/villain_tags/` (12), `villains/` (5 plus `bio_posters/`), `group/` (3), `icons/` (17 + a green
  street-sign plate), `heads_circle/` (square and circle head crops), `patches/` (29), `logo/`, `pages/p01..p62.jpg`.
- How it was extracted: PyMuPDF `page.get_images(full=True)` plus each image's soft mask (`smask`) gives transparent PNGs at full resolution.
  Pages 7 to 10 art is baked into the page background and **cannot** be extracted. Pages 32 and 33 icons are vector, so they were cropped from 3x
  page renders and keyed off the paper (faint specks remain).
- The library is exactly the reference set a Kolbo per-turtle DNA would need (up to 4 images per DNA). It was built so other agents can use it.

### 4.2 The style rules (from the guide, pages 21 to 26)
Thick dark ink holding line, varying weight, a little rough. Flat cel colour with 1 to 2 shadow tones and a thin teal/cyan rim light. Orange-tan
plastron, dark brown shell. Mid-green skin (#4a8a2a to #6aa83a), warmer olive on Donnie. Big white eyes with a black pupil. Teen proportions (Mikey
5'6" smallest, Donnie 5'9", Leo 5'10", Raph 6'2" widest). Per turtle: Leo blue mask/two katanas/"L"; Raph red mask/two sai/"R"; Mikey orange
mask/nunchucks/braces and grin/"M"; Donnie purple mask/round glasses/bo staff/"D". Dynamic foreshortened poses. Brand world is NYC graffiti on red
brick and torn paper posters. Palette: ooze green #00ff1e, cyan #00c9ff, red #d60f0f, purple #662d91, orange #f15a24, magenta #e800a6, yellow #ffd400.

### 4.3 What is already built from it in the game
- `public/ui/head-{leo,raph,mikey,donnie}.png`: 256 px circle discs, cut from the poses (leo_05_sword_lunge, raph_01_hero_sai_stance,
  mikey_03_nunchaku_front, donnie_03_staff_stance). Raph and Mikey were recut on 30 Nov: Raph on cream-yellow, Mikey on sky blue (the old red-on-red and
  orange-on-orange had no contrast), heads moved higher, Mikey about 20% smaller. Cut from the **full-pose PNGs**, not the square crops, because the
  squares have a hard bottom edge once the head is moved up. Disc colours: Leo (60,130,230), Donnie (150,90,210) unchanged.
- CSS wires them to the ability slots (`.slot[data-key="leo"]` etc.), the pick-screen icons, and the HUD portrait (`#hp-wrap::before` = Raph, always).
- Non-turtle abilities still use flat icons inside round plates. The guide has a pizza box, pizza burst and impact flash in `icons/` that would suit.

## 5. The UI direction (pivot of 29 Nov)

The boss said the PlayStation references look good but are "a bit off"; pull the UI toward **Sewer Shred**. Measured from the running Sewer Shred game:
- Font **Bangers** (SIL OFL, bundled in `public/fonts/`), white lettering with a thick ink outline (#0c140f) and a hard offset shadow.
- Dark-green gradient panels (#23412d to #12231a), 4px ink border, hard drop shadow.
- Lime gradient primary button (#a6ff7a to #4fd43a) with ink text; yellow tag (#ffcf3a); dark navy round buttons; white speech bubble; halftone dots on a teal-night sky.
- It is flat and ink-outlined, so **CSS carries it; painted sprites are not needed**.

Implementation: `src/look-ss.css`, linked **last** in `index.html`. Order: `style.css`, `look.css`, `look-hud.css`, `look-ss.css`, `look-d2.css` (the sprite CSS files and sprites were deleted 1 Dec; see bdf1dc1). Tokens swapped there (`--slant: 0deg`, `--comic: Bangers`). The PlayStation version is kept: commit
`bdf1dc1` and the unlinked files. To compare, re-link or `git show bdf1dc1`.

Gotcha: the browser serves stale CSS. Fix: `fetch('/src/look-ss.css',{cache:'reload'})` then reload with cache ignored (chrome-devtools
`navigate_page type=reload ignoreCache=true`) or bump a `&v=NN` on the URL.

## 6. Trials log (what was tried, what happened)

1. **PS4 TMNT reference study** (26 screenshots) -> `docs/STYLE_DNA.md` (comic-night look: indigo, azure slanted slabs, orange buttons).
2. **Kolbo method test** on one screen: moodboard vs DNA vs own text (section 3.2). Own text won.
3. **Concept frames** for the pick screen, HUD, level clear etc. in `art-candidates/ui-concepts/`; approval board in Figma
   ("ShellSiege UI look: style test", pages "Page 1" and "Layout pass"). Both pages were updated 29 Nov. A legacy core-game screenshot is kept on the board
   for comparison on purpose (Elad wanted it; it was accidentally overwritten once and restored).
4. **HUD reference frame** via the empty-template route, then **local sprite cutting** to `public/ui/*` (`card.png`, `ribbon.png`, `btn-orange.png`,
   `hud-*.png`...). Worked, but the sprite edges were slightly rough, and then the boss pivoted away from this look.
5. **Pivot to Sewer Shred**: studied the running game, rebuilt in CSS (`look-ss.css`). Faster, cleaner, no credits.
6. **Style guide extraction** (section 4.1) and **circle head icons** (section 4.3).
7. **Contrast fix** for Raph and Mikey discs (30 Nov).
8. Bugs along the way, so you do not repeat them: head crop centring was off; a pick-card icon collapsed to 0 size (fixed with an explicit 104 px box);
   colour-key outline loss when the mask colour matched the art; preview sheet clipped; SFX list frame fill; wrong tool-name casing.
9. **SFX pilot** (separate track, committed in `bdf1dc1`): `src/audio.js`, clips in `public/sfx/`, `elevenlabs-sfx-v3`. Music is parked ("regular rock music" does not fit).

## 7. Suggested experiment for the next session

Goal: decide Route K vs Route L for **per-turtle character consistency in the Sewer Shred UI world**, with numbers.

1. Style is settled (section 2): work on **Tales** now, M1 later with the same method. Pick up to 4 Tales references per turtle from the extracted library.
   The method you leave behind must be repeatable for M1 (write it as a short recipe, not a one-off).
2. **Route L baseline**: for one turtle (suggest Raph, since he is the HUD face), write one style paragraph + 4 references as `reference_images`
   (method C), generate the same 3 targets: (a) bust portrait, (b) in-game pose on the Sewer Shred panel look, (c) a new pose not in the guide.
3. **Route K**: create one Visual DNA for the same turtle (clean one-word name, e.g. `RaphTales`; no spaces), same text, same 4 images, same 3 targets
   with `@RaphTales`. Also test the **leak risk** (section 3.2: a DNA once leaked a source portrait) by checking for copied pixels.
4. Score each output on: face and mask colour correct, proportions and line weight on-model, props correct, no source leak, no safety flag, credits spent.
5. Only if K wins or ties on consistency, create the other three DNAs. Tell Elad the credit total before each batch.
6. Either way, feed the winners back into the UI: a Raph portrait that needs no cutting, circle icons for non-turtle abilities from the guide's `icons/`.

Cost guide: 8 credits per 2K image, so the six-image A/B above is about 48 credits. Check `check_credits` first.

## 8. State of the work (uncommitted, as of 30 Nov)

Uncommitted in this worktree: `src/look-ss.css`, `index.html` link changes, `public/fonts/`, `public/ui/head-*.png` (recut), plus scratch
(`shots/`, `art-candidates/*` raw files). Last commit is `bdf1dc1`. **Do not commit unless Elad asks.**

Not yet done or verified:
- Pause, quit, death and level-clear screens in the Sewer Shred look; the Donnie strip; low-health state; ally-timer wedge on the circle slots (still square-shaped).
- Pick-card tag sits at the bottom and overlaps the card's dark bar; the hint line touches the cards.
- Sizes 844x390 and 740x360 unchecked.
- Raphael as a pick choice (code handles it, not seen on screen).
- Figma board not updated for the pivot or the circle icons.
- Non-turtle ability icons.

## 9. Where things are

| What | Where |
|---|---|
| Sewer Shred look CSS | `ShellSiege/src/look-ss.css` |
| Style DNA (PS look, plus 29 Nov status and pivot) | `ShellSiege/docs/STYLE_DNA.md` |
| Circle heads | `ShellSiege/public/ui/head-*.png` |
| HUD template and cutter | `ShellSiege/art-candidates/hud/` |
| Screenshots | `ShellSiege/shots/board/` (latest: `25-heads-recolor.png`) |
| Guide library | `~/Documents/TMNT/StyleGuides/_extracted/Tales_of_TMNT_2024/` |
| Memory notes | `~/.claude/projects/-Users-eladayzen-UnityProjects-WebViewGames/memory/` (`project_shellsiege_ui_pivot`, `reference_kolbo_style_methods`, `project_tales_of_tmnt_style`, `reference_kolbo_sfx_v3`) |
| Related skills | `ui-look-from-references`, `kolbo-mcp-basics`, `kolbo` |
| Other agents | Survivor look-pass agent is fully separate (own worktree, toddler TMNT_M1 sheet); talk to it by message only |
