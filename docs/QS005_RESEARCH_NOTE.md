# QS—005 · The Wrong Map · Research Note

**Status:** WORKING, 28 November 2026. A fifth room in The Quiet Signal, proposed by Claude in conversation with Ben Amuwo and commissioned by Ben (`QS003_005_PROPOSAL.md`), built with Claude's assistance. QS—001 to QS—004 are unchanged. The note is about this specified model only.

## Question

What does a policy lose when it reads the world through the wrong model, and how much does it believe it is earning? Does holding the map loosely help?

## Model

The full model is in `QS005_SPECIFICATION.md`.
- **Decision:** QS—001's: reserve for +2, or route for ±8.
- **World and map:** three sensors read the correct route. In the world, sensor 02 may echo sensor 01. Each policy holds a map (prior and reliabilities, sensors believed independent), plans and decides on it, and is scored in the world. A slider λ moves the map from the truth (0) to its stated errors (1).
- **Policies:** No monitoring; Trusts its map (exact optimum on the map); Myopic, on the map; Holds it loosely (the exact optimum on a map tempered halfway to ½); Random. Reference: Knows the true map.
- **Measures:** true net, believed net (the policy's own forecast), self-deception (believed − true), cost of the map (reference − true).
- **Evaluation:** exact enumeration in the world, echo included, and in each map. No sampling.

## Results

1. **Pre-registered fixtures.** All held exactly (M1–M5). The overconfident instrument (B = 1): Trusts its map believes +6.95, earns +2.15 (self-deception 4.80); the true map earns +4.55. The echo (B = 2): it believes +4.94, earns +4.364; the true map stops at one reading (+4.55). The timid map (B = 1): silent (+2.00) where the true map earns +6.15.
2. **Sensitivity grid.** 7,290 configurations: true reliabilities in {0.65, 0.8, 0.95}, map shifted by −0.2 to +0.2, echo {0, 0.5, 0.9}, map prior {0.3, 0.5, 0.7}, costs {0.1, 0.25}, budgets 1–3.
   - Holds it loosely beat Trusts its map in 1,236, tied in 2,874 and lost in 3,180. Overconfidence alone: won 55, tied 155, lost 114. Echo alone: won 26, lost 114. Accurate or timid maps: it never won.
   - Self-deception was positive in all 324 overconfident configurations (mean 1.35), never negative with an echo (positive in 150 of 324), negative in 286 of 324 timid ones (mean −1.95), and positive in 134 of 324 where only the prior was wrong.
   - The largest cost of a wrong map in the grid was 4.76. The largest win for holding it loosely (+2.883) is world 05, the confident chorus, added after the run and labelled as found by search.

## Answer, at the Scope Tested

A wrong map costs in two ways: it misdirects choices, and it misstates what those choices are worth, in the direction of its error. A single fixed dose of humility is too blunt to correct a specific error. It never helps an accurate or timid map, and even against overconfidence it hurts more often than it helps.

## Hypotheses (recorded before the run)

- Holding the map loosely helps when it is overconfident or echoes, and hurts when it is accurate or timid: **mixed**. The second half held; the first did not on balance.
- Self-deception is positive where the map is overconfident or echoes: **held**. A wrong prior did the same, which was not predicted.

## Limits

- Each map's errors are fixed and stated, and the evaluator knows the truth.
- One episode, no learning or calibration across episodes.
- One fixed temperature for humility; one dependence structure (the echo between 01 and 02).
- **Prior art:** model misspecification, robust and distributionally robust decision-making, calibration, the double counting of correlated evidence. The contribution is a small, exact, replayable combination.
- No claim about human belief, clinical decisions, forecasting practice or real institutions.

## Reproduce

```sh
python3 -m unittest tests.test_wrongmap tests.test_rooms_record   # fixtures, structure, rational oracle, page quotes
python3 -m quiet_signal.benchmark_rooms qs005
node scripts/check_rooms_export.cjs
node scripts/check_rooms.cjs
```
