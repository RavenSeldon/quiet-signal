# QS—003 · The Price of Thinking · Specification

**Status:** WORKING. A separate experiment within The Quiet Signal. QS—001 and QS—002, their engines, data and results are unchanged.
**Source:** `docs/QS003_005_PROPOSAL.md`, Ben's request of 28 November 2026 and the extension it accepted.
**Question:** when deliberation is charged in the same currency as listening, how much should an agent think before it listens? Does a simple "think when unsure" rule find the right amount?

Every earlier room let its policies think for free. This room keeps QS—001's decision and charges for the search itself.

## World

- **Hidden bits:** X₀, X₁, X₂, independent, each 1 with probability ½.
- **Target:** T, a function of the bits fixed by the world (below). The agent never sees the bits.
- **Sensors:** three. Sensor *i* reads bit src(*i*) correctly with reliability qᵢ, conditionally independently. Each is read at most once, one at a time.
- **Decision (as in QS—001):** reserve for a sure +2, or route to 0 or 1, paying +8 if the route equals T and −8 otherwise.
- **Consumer (shared by every policy):** the Bayes-optimal action under the true model. With t = P(T = 1 | readings), the values are reserve 2, route 0: 8(1 − 2t), route 1: 8(2t − 1). Ties (within 10⁻¹²) go to the lowest index: reserve, then route 0.
- **Reading cost:** c per reading. **Budget:** B ∈ {0, 1, 2, 3} readings.

### Worlds (fixed before any run)

| World | T | Sensor sources | Reliabilities | Purpose |
|---|---|---|---|---|
| `plain` · A plain question | X₀ | X₀, X₀, X₀ | .90, .80, .70 | One look is enough. Deeper thought buys nothing. |
| `pair` · The missing half | X₀ ⊕ X₁ | X₀, X₁, X₂ | .90, .90, .98 | QS—001's complementarity. A one-step look sees no value; two steps see it. Sensor 03 is a confident decoy. |
| `lock` · The three-way lock | X₀ ⊕ X₁ ⊕ X₂ | X₀, X₁, X₂ | .90, .90, .90 | Only a three-step look sees any value. |
| `idle` · Nothing worth hearing | X₀ | X₁, X₂, X₀ | .98, .90, .60 | Two confident decoys and one weak true sensor. No reading is worth its cost; any thought is waste. |

## Thinking, and what it costs

A **planner of depth k** searches the tree of possible readings k steps ahead, then evaluates each leaf with the consumer's decide-now value.

- **Value:** V(h, k, ℓ) = D(h) if k = 0 or ℓ = 0, where D(h) is the consumer's value at history h and ℓ is the remaining budget. Otherwise V = max( D(h), maxᵢ [ −c + Σᵣ P(r | h) V(h + (i, r), k − 1, ℓ − 1) ] ) over unqueried *i*. Ties prefer deciding, then the lowest sensor index (tolerance 10⁻¹²).
- **Nodes searched:** N(h, k, ℓ) = 0 if k = 0 or ℓ = 0. Otherwise N = Σᵢ Σᵣ [ 1 + N(h + (i, r), k − 1, ℓ − 1) ], over unqueried *i* and readings with P(r | h) > 0. The root is not counted; the consumer's final decision is free.
- **Thought cost:** κ per node searched. κ ∈ {0, 0.005, 0.01, 0.02, 0.05}.
- **Plans:** a plan made with depth d = min(k, ℓ) **covers** the rest of the episode when d = ℓ. A covering plan is followed to the end at no further cost. Otherwise the agent takes the plan's first action and, if it read something, plans again at the next step.

Utility = payoff − c × readings − κ × nodes searched.

## Policies

1. **No thought:** decides from the prior. N = 0.
2. **Think 1:** depth 1. This is QS—001's myopic value, now paying for its search.
3. **Think 2:** depth 2.
4. **Think 3:** depth 3. With B ≤ 3 this is the exact optimum, paying for the whole tree.
5. **Think when unsure:** one fixed rule for every world. At each step without a covering plan, plan at depth 1. If that plan says *decide*, the entropy of T under the current belief is at least 0.9 bits and the depth is below ℓ, deepen by one and search again, paying for the whole new search. Repeat until the plan says *read*, the depth reaches ℓ, or the belief is no longer uncertain. Then act as above.

**Reference only (not a peer): Free thought.** The exact optimum with κ charged at zero. It is an upper bound for every peer.

Peers share the consumer, the budget, the reading cost, the thought cost and the true model.

## Measurements (exact; every bit and every reading enumerated)

Net value; gross payoff; reading cost; thought cost; expected nodes searched; expected readings; P(wrong route). Matched replay: one atom (all three bits and all three readings) is drawn from a seeded generator and held fixed while the policy or κ changes.

## Pre-run expected values (hand-derived; c = 0.25)

| Fixture | Configuration | Expected net |
|---|---|---|
| T1 | `idle`, any B, any κ: No thought | 2.00 |
| T1′ | `idle`, B = 1, κ = 0.01: Think 1 (6 nodes) | 1.94 |
| T2 | `pair`, B = 2, κ = 0: Think 1 / Think 2 | 2.00 / 4.62 (two 0.9 halves give the parity with probability 0.82; 5.12 − 0.50) |
| T2′ | `pair`, B = 2, κ = 0.02: Think 1 / Think 2 (30 nodes) | 1.88 / 4.02 |
| T3 | `lock`, B = 3: Think 3 (78 nodes) at κ = 0 / 0.01 / 0.02 | 3.346 / 2.566 / 1.786 (three 0.9 readings give the parity with probability 0.756; gross 4.096) |
| T3′ | `lock`, B = 3, κ = 0.01: Think 2 (30 nodes) / No thought | 1.70 / 2.00 |
| T4 | `plain`, B = 1, κ = 0.01: Think 1 and Think 3 | 6.09 (6.40 − 0.25 − 0.06) |
| T4′ | `plain`, B = 3, κ = 0.01: Think 1 and Think when unsure (6 + 4 nodes) | 6.05 |
| T5 | `pair`, B = 2, κ = 0.01: Think when unsure (6 + 30 nodes) | 4.26 |
| T5′ | `idle`, B = 3, κ = 0.01: Think when unsure (6 + 30 + 78 nodes) | 0.86. The worrier pays for three searches and still reserves. |

**Hypothesis, recorded before the run:** across a grid of reading costs, thought costs and budgets, no fixed depth is best everywhere, and the best fixed depth falls as κ rises.

**Acceptance:** the solver reproduces every fixture to 10⁻⁹. An independent rational oracle over unnormalised joint mass agrees with the solver's exact optimum and node counts on every base configuration. The browser model agrees with Python on every base row.
