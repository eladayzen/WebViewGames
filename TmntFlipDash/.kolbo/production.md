# TMNT Flip Dash — Kolbo production log (2026-11-11)

Model: nano-banana-pro (routes to nano-banana-pro/edit with DNAs). Raw downloads were processed by
tools/cut_sprites.py and tools/cut_backgrounds.py into src/assets/*.webp.

## Visual DNAs
- @tales_donnie — 6af471f574545dff60f3d611 (NEW; character; style-guide p.24 crops DON_001/003/006/005)
- @tales_tmnt_style — 6af2e416f1da97211468d8a9 (existing, from the TMNT Wave Surf session)

## Generations (Kolbo session 6af469dfce7f929894671630)
| asset | gen id | credits | notes |
|---|---|---|---|
| run sheet x2 (21:9) | 6af4720974545dff60f3d651 | 36.4 | #2 used (on-model); frame 4 dropped (turns to camera) -> 5-frame cycle |
| donnie_ball | 6af4725769ba08cc8f44ec10 | 18.2 | |
| donnie_hurt | 6af4725664afd7b99a475eaa | 18.2 | |
| mouser | 6af4729d64afd7b99a475fc5 | 18.2 | |
| foot | 6af4729d063c46d2565e9a94 | 18.2 | |
| drone | 6af4729d69ba08cc8f44ece6 | 18.2 | |
| pizza | 6af4729d74545dff60f3d81c | 18.2 | |
| bld0 tenement | 6af4736f69ba08cc8f44f107 | 18.2 | |
| bld1 art-deco tower | 6af4736f063c46d2565e9eda | 18.2 | ground line trimmed |
| bld2 water-tower warehouse | 6af4736f74545dff60f3dbef | 18.2 | |
| bld3 pizza-sign apartment | 6af4736f69ba08cc8f44f10c | 18.2 | baked shadow trimmed |
| tex_brick | 6af473b574545dff60f3dc9e | 18.2 | centre crop mirror-tiled (edge vignette) |
| tex_sewer | 6af473b569ba08cc8f44f233 | 18.2 | used as-is |
| tex_street | 6af473b564afd7b99a476513 | 18.2 | centre crop mirror-tiled |
| cloud | 6af473b5063c46d2565e9f96 | 18.2 | |

Total: 291.2 credits.

# Classic (1987) art switch — characters (2026-11-11)

Source: ~/Documents/TMNT/StyleGuides/OneDrive_1_9-6-2026/CLASSIC STYLE GUIDE/TMNT_CL_SG23_REV.pdf
(character art = pp.6-7; crops rendered at 4x with pymupdf). Tales sprites backed up in art/tales/.

## Visual DNAs
- @classic_donnie — 6af47f5564afd7b99a47937e (p.6: Don_001 skate, SK_Grp_003, RT_Grp_017 crops)
- @classic_tmnt_style — 6af47f62063c46d2565ed1bb (style; p.6 lineup + p.7 Foot soldier, Krang, Bebop)

| asset | gen id | model | credits | notes |
|---|---|---|---|---|
| run sheet x2 (21:9) | 6af47f6969ba08cc8f451f8d | nano-banana-pro | 36.4 | #2 on-model but 4 near-identical frames; #1 off-palette |
| donnie_ball | 6af47fa764afd7b99a47960a | nano-banana-pro | 18.2 | |
| donnie_hurt | 6af47fa7063c46d2565ed4a5 | nano-banana-pro | 18.2 | |
| foot (Foot Clan soldier) | 6af47fe964afd7b99a4797f2 | nano-banana-pro | 18.2 | |
| drone (Krang pod) | 6af47fe774545dff60f40fed | nano-banana-pro | 18.2 | |
| mouser | 6af47fe7063c46d2565ed672 | nano-banana-pro | 18.2 | |
| pizza | 6af47fe774545dff60f40ff2 | nano-banana-pro | 18.2 | |
| run: passing | 6af4805069ba08cc8f45272b | gpt-image/1.5-image-to-image | 6 | edit of sheet #2 frame 1 |
| run: opposite contact | 6af4805064afd7b99a479b29 | gpt-image/1.5-image-to-image | 6 | |
| run: flight | 6af48050063c46d2565ed966 | gpt-image/1.5-image-to-image | 6 | |

Run cycle (tools/cut_sprites.py run_from_files): sheet#2 f1, passing, flight, opp-contact, sheet#2 f2, sheet#2 f3.
Total: 163.8 credits.

## 3D 2.5D concept (2026-11-17)
| asset | gen id | model | credits | notes |
|---|---|---|---|---|
| concept_v1 (16:9) | 6afc269840fe98f7d93c2af2 | nano-banana-pro | 18.2 | refs: raph.png + SewerShred screenshot; Raph model w/ purple mask = Donnie |
| v2_wide_rooftops_dusk (21:9) | 6afc294cab78c47652e0d8ee | nano-banana-pro | 18.2 | dolly out |
| v3_close_street_night (21:9) | 6afc294c09a0b751139ad098 | nano-banana-pro | 18.2 | dolly in |
| v4_wide_sewer (21:9) | 6afc294c60495a79ad9708f7 | nano-banana-pro | 18.2 | dolly out |
| v5_medium_subway (21:9) | 6afc294d0794d8813909bd4d | nano-banana-pro | 18.2 | medium |
