# QS—003 · The Price of Thinking · Research Note

**Status:** WORKING, 28 November 2026. A third room in The Quiet Signal, proposed by Claude in conversation with Ben Amuwo and commissioned by Ben (`QS003_005_PROPOSAL.md`), built with Claude's assistance. QS—001 and QS—002 are unchanged. The note is about this specified model only.

## Question

When deliberation is charged in the same currency as listening, how much should an agent think before it listens? Does a simple "think when unsure" rule find the right amount?

## Model

The full model is in `QS003_SPECIFICATION.md`.
- **Decision:** QS—001's: reserve for +2, or route for ±8. Three hidden bits; the answer is bit A, A ⊕ B, or A ⊕ B ⊕ C, by world.
- **Thinking:** a depth-k planner searches k readings ahead. Every belief state it evaluates below the root costs κ, the price of a thought. A plan that reaches the end of the budget is reused; otherwise the agent plans again after each reading.
- **Policies:** No thought; Think 1, 2 and 3 steps; Think when unsure (deepen while the plan says stop and the answer's entropy is at least 0.9 bits). Reference: Free thought, the exact optimum with thinking uncharged.
- **Evaluation:** exact enumeration over all 64 joint atoms. No sampling.

## Results

1. **Pre-registered fixtures.** All held exactly (T1–T5).
   - The three-way lock (B = 3, c = 0.25): Think 3 steps searches 78 nodes and earns +3.346, +2.566 and +1.786 at κ = 0, 0.01 and 0.02. At 0.02, not thinking (+2.00) is better.
   - The missing half (B = 2): Think 1 step stays silent (+2.00); Think 2 steps earns +4.62 when thought is free, +4.02 at κ = 0.02.
   - Nothing worth hearing (B = 3, κ = 0.01): Think when unsure deepens three times (6 + 30 + 78 nodes), pays 1.14, and still reserves: +0.86.
2. **Sensitivity grid.** 6,480 configurations: four families of worlds (plain, pair, lock, decoy), every reliability in {0.6, 0.8, 0.95}, reading costs {0, 0.1, 0.25, 0.5}, κ ∈ {0, 0.005, 0.01, 0.02, 0.05}, budgets 1–3.
   - **No fixed depth is best everywhere.** Tied for best: No thought 3,364; Think 1 step 3,277; Think 2 steps 2,302; Think 3 steps 2,205.
   - As κ rises from 0 to 0.05, the shallowest best depth falls on average from 0.61 to 0.49, and No thought's share of best rises from 50% to 55%. With any positive price, Think 3 steps is uniquely best in only 39 of 5,184 configurations.
   - **Think when unsure never beat the best fixed depth.** It tied it in 3,548 (55%) and lost in 2,932, by up to 5.70 (pair family, all sensors 0.8, c = 0.5, κ = 0.05, B = 3: it searches three times and reads nothing). Against Think 1 step it won 480 and lost 1,686.

## Answer, at the Scope Tested

Yes: once thought has a price, the right amount of thinking depends on the world, and it shrinks as thought gets dearer. A fixed rule that thinks harder when the answer is uncertain is a poor proxy, because uncertainty about the answer is not the same as value in thinking about it.

## Hypotheses (recorded before the run)

- No fixed depth is best everywhere: **held**.
- The best fixed depth falls as κ rises: **held**, modestly (0.61 → 0.49).

## Limits

- Nodes searched are a proxy for computation; memoisation or pruning would count differently. Here the tree is counted without reuse across branches.
- κ is fixed and known. Deciding how much to think is itself thought; only the searches a policy runs are charged, not the choice of policy.
- Prices are in payoff units, not validated measures of effort.
- Free thought's dominance follows from the model; it is an implementation check.
- **Prior art:** rational metareasoning (Russell and Wefald), the value of computation (Horvitz), resource-rational analysis (Lieder and Griffiths). The contribution is a small, exact, replayable example, not a new theory.
- No claim about human attention or cognition, clinical practice or real institutions.

## Reproduce

```sh
python3 -m unittest tests.test_thought tests.test_rooms_record    # fixtures, two routes, rational oracle, page quotes
python3 -m quiet_signal.benchmark_rooms qs003                     # results/qs003_benchmark.csv, _sensitivity.csv, _summary.json
node scripts/check_rooms_export.cjs                               # browser models equal Python on every base row
node scripts/check_rooms.cjs                                      # page checks (Playwright)
```
