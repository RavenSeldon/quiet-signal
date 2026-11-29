# QS—005 · The Wrong Map · Specification

**Status:** WORKING. A separate experiment within The Quiet Signal. QS—001 to QS—004 are unchanged.
**Source:** `docs/QS003_005_PROPOSAL.md`.
**Question:** what does a policy lose when it reads the world through the wrong model, and how much does it believe it is earning? Does holding the map loosely help?

Every earlier room gave its policies the true model. Here each policy is optimised under a map, then scored in the world.

## World

- **Hidden state:** H ∈ {0, 1}, the correct route. P(H = 1) = p.
- **Sensors:** three, reading H with reliabilities q₁, q₂, q₃. In the true world, sensor 02 may **echo** sensor 01: with probability e it reports exactly sensor 01's reading; otherwise it reads H independently with reliability q₂.
- **Decision (as in QS—001):** reserve for a sure +2, or route to 0 or 1, paying +8 if correct and −8 if wrong.
- **Reading cost:** c per reading. **Budget:** B ∈ {0, 1, 2, 3}.

## Maps

Each policy holds a **map** (p_b, q_b) and believes the sensors are conditionally independent. It plans and decides under its map. Its consumer takes the action with the highest expected payoff under the map's posterior; ties go to reserve, then route 0. It is scored under the true world.

**How wrong is the map, λ ∈ [0, 1]:** at λ = 0 the map equals the truth (and there is no echo). At λ = 1 the world is as stated below. In between, the map's p and q, and the true echo e, move linearly between the two. Fixtures use λ = 1.

### Worlds (fixed before any run)

| World | True p, q₁ q₂ q₃, e | The map's p, q₁ q₂ q₃ | Purpose |
|---|---|---|---|
| `accurate` · An accurate map | .5; .90 .80 .70; 0 | .5; .90 .80 .70 | Control. Humility has a price. |
| `overconfident` · The overconfident instrument | .5; .65 .80 .70; 0 | .5; .95 .80 .70 | The map trusts a weak sensor. |
| `echo` · The echo | .5; .80 .80 .70; .9 | .5; .80 .80 .70 | Two sensors believed independent are mostly one. |
| `timid` · The timid map | .5; .90 .85 .80; 0 | .5; .60 .60 .60 | The map underrates good sensors. |

## Policies

1. **No monitoring:** decides from the map's prior.
2. **Trusts its map:** exact optimum under the map.
3. **Myopic, on the map:** one-step value of information under the map, reading while the best gain exceeds 10⁻¹².
4. **Holds it loosely:** exact optimum under a tempered map. Every reliability and the prior are halved in their distance from ½: q′ = ½ + (q_b − ½)/2, p′ = ½ + (p_b − ½)/2. One fixed rule, no per-world tuning.
5. **Random:** a uniformly random unqueried sensor until the budget is spent; the map's consumer. Evaluated exactly.

**Reference only (not a peer): Knows the true map,** the exact optimum under the true world.

## Measurements (exact)

- **True net:** the expectation in the world.
- **Believed net:** the expectation the policy computes for itself under its own map.
- **Self-deception:** believed − true. Positive means overconfident.
- **Cost of the map:** reference − true.
- P(wrong route), expected readings.

## Pre-run expected values (hand-derived; c = 0.25, λ = 1)

| Fixture | Configuration | Expected values |
|---|---|---|
| M1 | `accurate`, B = 1: Trusts its map / Holds it loosely | true 6.15, believed 6.15 / true 6.15, believed 2.95 (the tempered map reads the same sensor, then predicts less) |
| M2 | `overconfident`, B = 1: Trusts its map; reference | true 2.15, believed 6.95, self-deception 4.80; reference 4.55 (reads 02), cost of the map 2.40 |
| M3 | `echo`, B = 2: Trusts its map; reference | true 4.364, believed 4.94; reference 4.55 (one reading is all the echo is worth) |
| M4 | `timid`, B = 1: Trusts its map and Holds it loosely; reference | true 2.00 and believed 2.00 (silent: one 0.6 reading is not worth 0.25); reference 6.15 |
| M5 | Every world, B = 0: No monitoring | 2.00 |

**Hypotheses, recorded before the run:** (a) holding the map loosely helps when the map is overconfident or echoes, and hurts when it is accurate or timid; (b) self-deception is positive exactly where the map is overconfident or echoes.

**Acceptance:** the solver reproduces every fixture to 10⁻⁹. An independent rational oracle reproduces the reference optimum and the believer's true value on every base configuration. The browser model agrees with Python on every base row.
