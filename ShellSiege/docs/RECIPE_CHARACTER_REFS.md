# Recipe: per-turtle character generation from guide references (Tales now, M1 next)

Measured 30 Nov 2026 on Raphael (Tales), `gpt-image-2.5-sunburst`, 2K, 1:1. Nothing was committed.

## Result of the Route K vs Route L test

Same style text, same 2 references (raph_01 hero stance, raph_03 sai leap), same 3 targets.

| Target | Route L (text + `reference_images`) | Route K (`@RaphTales2` DNA) |
|---|---|---|
| (a) bust portrait | OK, on-model | OK, on-model, near identical |
| (b) full body on Sewer Shred card | flagged twice | OK, on-model (R buckle, pads, sai, RAPH tag), pose is a redraw not a paste |
| (c) new pose, eating pizza | flagged 3x (with and without sai wording) | flagged 3x (same) |

Credits: 3225.1 -> 3178.1 = 47 spent. 5 credits per 1K image, 8 per 2K. DNA creation: 0 credits. Flagged runs: 0 credits.
I can account for 39 of the 47 (3 probes at 5, 3 successes at 8); the other 8 is unexplained, check the Kolbo usage page.

Verdict: consistency is a TIE on the bust (both are on-model). K got one extra target past the filter, but that is one trial, and
(c) failed on both routes so it says nothing. Not enough to justify DNAs for the other three turtles. Default to Route L; revisit K
only if a repeat of (b) shows L flagging again while K passes.

## What the filter really does (the main finding)
- Text-only prompts pass. The guide art as a reference is what trips it, and it is per image:
  raph_01 and raph_03 pass alone; raph_05 (arms out, sai pointing at camera) and raph_07 (open-mouth grin) are flagged alone.
- A batch (`prompts` array) fails as a whole if any one prompt is flagged. Run each target as its own call.
- Flagged runs are free, so probe each reference alone first (1K, about 5 credits when it passes).
- Pose (c) was blocked even without the word "sai". Cause not found (brick ledge, pizza, or the combination). Open question.

## Recipe
1. Pick 4 candidate poses per turtle from `_extracted/Tales_of_TMNT_2024/characters/<who>/`. Prefer calm poses, weapons low, mouth closed.
2. Flatten each onto white RGB, max 1400 px, save as JPG, `upload_media` to get URLs.
3. Probe every reference alone with a 1K bust prompt. Keep only the ones that pass (expect 2 of 4).
4. Write one style paragraph (rules from the guide README: ink line, cel colour with 1-2 shadows, rim light, skin colours,
   proportions, mask colour, buckle letter, pads). Tag references as `@Image1..N` in the text, in upload order.
5. Generate each target in its own call: (a) bust on flat cream-yellow, (b) full body on the Sewer Shred card text, (c) new pose.
6. Score: face and mask colour, line weight, props, source leak (compare pose to the reference), flag, credits.
7. For M1: same steps, with the M1 toddler sheet crops as references and an M1 style paragraph. Never mix with Tales references.
   Name any DNA `RaphM1` etc. if K is ever used.

Reference URLs used (Kolbo CDN): see this session's uploads; DNA ids `RaphTales` (4 images, 6b0d234d3b57eeb090597995) and
`RaphTales2` (2 images, 6b0d2718f289e30fd3a6dc3a). Delete them if unwanted.
