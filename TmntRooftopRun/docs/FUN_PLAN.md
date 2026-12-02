# TMNT Rooftop Run: the plan to make it fun

Written 2026-12-02, revised the same day after Elad's note on difficulty. Status: proposal, nothing here is built yet.

## 0. The rule above all others: easy first

The balance board is hard to control, and the game is already too hard and frustrating on it. So:

- **Easier comes before richer.** The first step of work makes the current game forgiving. Nothing new is added until that is done.
- **New things add ways to score, never new ways to lose.** A missed toy, a missed stomp or a missed timing costs a bonus, not a shell.
- **Nothing needs precise timing.** Every new mechanic must work with a press that is a third of a second early or late, because that is what a lean on the board is.
- **Toys work by themselves where possible.** The turtle grabs, bounces and rides automatically. A press makes it better; no press still gets you through.
- **Variety comes from what you see and what happens to you**, not from more things you must do.

## 1. What is wrong today

- **Too hard for the controller.** Gaps, crates and tight run-ups ask for timing the board cannot give reliably.
- **One verb, one decision.** Every section is solved the same way: "when do I jump?"
- **Enemies ask nothing.** They are slashed automatically. That is fine for ease, but they also give nothing to play with.
- **No arc.** Speed climbs for 150 seconds and then stays flat. A run has no shape and no climax.
- **One place.** It is always the same night rooftops.
- **Score is distance.** There is nothing to get better at except surviving longer.

## 2. Design rules that stay fixed

- Balance board, kids, physical input. Inputs are few and forgiving.
- 2.5D side view, endless run, 5 shells.
- No meta-progression, no unlocks carried between runs, no purchases.
- Two bots must pass before any drop (see section 6): the perfect bot loses 0 lives, and the clumsy bot survives a target time.
- The folder name `TmntRooftopRun` is the save key and never changes.

## 3. Step one: make it forgiving

All of these are tuning or small logic changes to the current game:

- **Edge help.** If a jump comes up a little short, the turtle grabs the roof edge and pulls up instead of falling.
- **Wider timing windows.** A press slightly before landing or slightly after running off an edge still counts (both windows grow from about 0.1 s to about 0.3 s).
- **Falls hurt less.** A fall puts you back on the roof with a short pause. Whether it also costs a shell is a decision for Elad (see section 8).
- **Fewer and clearer crates.** More space before each one, never two close together, never right after a landing.
- **Smaller gaps and gentler speed.** Lower top speed and a slower ramp. Gaps sized for a late jump, not a perfect one.
- **More hearts**, and on the main road, not only on the highest platforms.
- **Bump immunity stays** (already built): bumping a floor above you never leads to a hit.

### Step one results (built 2026-12-02, not yet played on the board)

Measured with the clumsy bot (`CLUMSY=1 node tools/sim.mjs 60 1200`), 60 runs:

| | Before | After |
|---|---|---|
| Median survival, clumsy player | 210 s | over 1200 s (the test's cap) |
| Lives lost per minute | 1.45 | 0.12 |
| Share of lost lives that were falls | 95% | about 65% |
| Perfect bot, lives lost | 0 | 0 |

What was built: edge grab (up to 1.7 m short), press windows of 0.3 s before landing and 0.25 s after an edge, running on air for that 0.25 s over a drop, every landing spot lengthened for a late jump, longer skyway platforms, crates that only hurt when you run into them without jumping, lane crates spread apart, a gentler climb section, and a heart on the main road when one is overdue. Speed and gap sizes were left alone because the numbers did not need them. A fall still costs a shell.

Not built from the list: lower top speed, smaller gaps (not needed so far).

## 4. Then: make it rich, without making it hard

### Layer A: toys that carry you

Each is a piece the level generator can place. None can hurt you.

| Toy | What happens by itself | What a press adds |
|---|---|---|
| Stomp bounce | Landing on a Foot soldier bounces you up | A higher bounce |
| Awning / trampoline | Landing on it launches you over the next gap | Extra height to reach pizza |
| Zip line | Touching the handle grabs it and carries you across | Let go early to reach a high road |
| Grind wire | Landing on it slides you along | Hop to a second wire for pizza |
| Updraft vent | Floats you up and over | Drop out early |
| Swing pole | Grabs and flings you forward | Fling at the top for more distance |
| Cannon / pipe launch | Fires you across a big gap | Nothing; it is a pure ride |

Rides are the point: they are moments where the game is exciting and the player cannot fail.

### Layer B: something to be good at

- **Combo meter.** Slashes, stomps, pizzas and toy rides build a multiplier. It drains slowly when nothing happens. A hit halves it; it never resets to zero.
- **Turtle Power.** Pizzas fill a meter. When full it fires automatically: about 6 seconds of speed, invincibility and smashing through everything. No press needed.
- **Bonus enemies, not threat enemies.** New enemy types are worth more and look different (a drone to bounce on, a big soldier that takes a stomp), but walking into any of them still just slashes them. None of them can hurt you.
- **Three goals per run**, paying score only: "bounce on 8 soldiers", "ride 3 zip lines", "reach x5".

### Layer C: give a run a shape

- **Zones**, about 50 seconds each, each with its own look and signature toy:
  1. Rooftops at night (today's game): awnings, water towers.
  2. Chinatown: neon signs, lantern wires to grind.
  3. Construction site: cranes, zip lines, the wooden scaffolds.
  4. Subway and sewer: trains to run along, updraft vents.
  5. Foot HQ: drones to bounce on, launch pipes.
  Then the loop repeats, remixed.
- **A set piece at the end of every zone**, about 15 seconds, mostly a ride: a helicopter spotlight chase, a run along a moving train, a collapsing building where the turtle is thrown from roof to roof.
- **A rhythm of busy and calm.** The section picker builds up, peaks, then rests. Today it picks by weighted chance, which is why a run feels flat.
- **No repeats in sight.** A section or toy does not come back until others have appeared.

### Layer D: visuals

- **Per-zone art set**: backgrounds, building faces, props, palette. Needs your OK on Kolbo credits per zone.
- **The turtle's animation**: run, jump, bounce, slash, grab, ride, hurt.
- **Enemies you can tell apart** at a glance.
- **Feedback**: hit pause, speed lines in Turtle Power, a combo counter that grows, landing dust.
- **Readability rule.** One colour means danger, another means reward, and backgrounds use neither.

## 5. Order of work

Each step ends in a build you can play on the board.

| Step | What you get |
|---|---|
| 0. Baseline | Numbers for today's game from both bots, and a recorded run |
| 1. Forgiving | Everything in section 3. Judged on the board: is it still frustrating? |
| 2. Core loop | Stomp bounce, combo, Turtle Power |
| 3. Toys | Awning, zip line, grind wire first; then vent, pole, launch pipe |
| 4. Run shape | New section picker, zones as logic, first set piece |
| 5. Visual pass | Zone art, animation, enemy looks, feedback |
| 6. Tune and drop | Board playtests, both bots, drop through eladayzen-80 |

If the game is not clearly more fun after step 2, we stop and rethink before spending on toys and art.

## 6. How we will know it is working

- **A clumsy bot.** The current bot presses at the perfect moment, so it cannot tell us whether the game is too hard. A second bot will press up to a third of a second early or late and sometimes miss a press, like a kid on the board. Its survival time is the difficulty number. The target is set in step 0 from how it does today.
- **The perfect bot** still must lose 0 lives across 20 seeds. That proves the level is always possible.
- **Variety numbers:** seconds until a section repeats, different toys in the first 2 minutes.
- **Your playtests on the board** after every step: was it frustrating, and did you want another run?

## 7. The pixel-art version

Two files next to this one:

- `PIXEL_QUICK_TEST.md`: a quick, cheap test of how the game looks in retro pixel style. It can be run now, before any of the work above.
- `PIXEL_SESSION_BRIEF.md`: the full pixel version, to be built only if the quick test looks promising and after the game is fun.

## 8. Decisions needed from Elad

1. **Should a fall cost a shell?** Options: it does (today), it does not, or the first fall of a run is free.
2. **Zone list.** Are the five zones the right places?
3. **Art budget.** A cost per zone comes before any generation.
4. **Second input.** Not planned. Everything stays one press.
