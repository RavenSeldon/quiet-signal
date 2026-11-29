# QS—004 · The Unreliable Witness · Specification

**Status:** WORKING. A separate experiment within The Quiet Signal. QS—001 to QS—003 are unchanged.
**Source:** `docs/QS003_005_PROPOSAL.md`.
**Question:** when the best monitor may itself have been turned, what is trust worth and what does suspicion cost? Can a simple corroboration rule match an exact worst-case policy?

Every earlier sensor was noisy but on your side. Here one sensor may be against you.

## World

- **Hidden state:** H ∈ {0, 1}. H = 1 means a hazard is present. P(H = 1) = p.
- **Honest sensors:** 01 and 02 read H correctly with reliabilities q₁ and q₂, conditionally independently.
- **The witness, 03:** with probability 1 − ρ it is honest, reading H with reliability q₃. With probability ρ it has been turned, independently of H. A turned witness reports according to a **strategy** s, a function of H:

| Strategy | A turned witness reports |
|---|---|
| `mimic` | as if honest (reliability q₃) |
| `flip` | 1 − H, always lying |
| `suppress` | 0, "all clear", always |
| `wolf` | 1, "hazard", always |

The defender knows p, q and ρ, but not s. The adversary picks s after seeing the defender's policy (a Stackelberg leader–follower game with pure strategies).

- **Decision (as in QS—002, without a clock):** protect for a cost K = 3, or stand down and lose L = 10 if H = 1.
- **Reading cost:** c per reading. **Budget:** B ∈ {0, 1, 2, 3}. Each sensor is read at most once.

### Worlds (fixed before any run)

| World | p | q₁, q₂, q₃ | ρ | Purpose |
|---|---|---|---|---|
| `trusted` · A trusted witness | .25 | .75, .80, .95 | 0 | Control. Suspicion has a price and no benefit. |
| `doubt` · Room for doubt | .25 | .75, .80, .95 | .2 | The witness is probably honest. |
| `turned` · A coin-flip loyalty | .25 | .75, .80, .95 | .5 | The witness is as likely turned as not. |
| `thin` · When the honest help is weak | .25 | .60, .65, .95 | .2 | The honest sensors are poor, so the witness is tempting. |

The page also lets ρ vary from 0 to 0.5.

## Policies

Model-based policies plan exactly (backward induction within the budget) under their own **belief** about the witness, and decide with the consumer under that belief: protect iff π_b · L > K + 10⁻¹², where π_b is their posterior.

1. **No monitoring:** decide from the prior.
2. **Trust the witness:** believes ρ = 0.
3. **Ignore the witness:** never reads 03; plans exactly with 01 and 02.
4. **Expect lies:** knows ρ and believes a turned witness flips. It models one liar, and the adversary may choose another.
5. **Two keys:** a fixed rule with no model. B = 0: decide from the prior. B = 1: read 02 and follow it. B ≥ 2: read 03, then 02. If they agree, follow them. If they disagree, read 01 if budget remains and follow the majority; otherwise protect (the precautionary tie-break).
6. **Robust (maximin):** among every deterministic adaptive policy within the budget, choose the one whose worst value over the four strategies is highest. A policy is a tree: at each history, protect, stand down, or read an unqueried sensor and continue. Ties go to the higher value under `mimic`, then to the first in enumeration order (options ordered stand, protect, read 01, 02, 03).

**Reference only (not a peer): Truth now,** which knows H at no cost. Value −K·p.

## Measurements (exact)

For each policy and each strategy: net value, P(harm) = P(H = 1, no protection), P(false alarm) = P(H = 0, protection) and expected readings. The table reports the value if the witness is honest (`mimic`), the **worst case** over strategies, and which strategy attains it (ties broken in the order mimic, flip, suppress, wolf). Matched replay: one atom (H, whether the witness is turned, and every honest reading) is held fixed while the policy or the strategy changes.

## Pre-run expected values (hand-derived; c = 0.1)

| Fixture | Configuration | Expected net |
|---|---|---|
| W1 | Any world, B = 0: every peer | −2.50 (stand down: 0.25 × 10 < 3) |
| W2 | `doubt`, B = 1: Trust the witness (reads 03; protects iff it says 1) | mimic −1.05; flip −1.81; suppress −1.36; wolf −1.46. Worst case −1.81 (flip). |
| W3 | `doubt`, B = 1: Ignore, Expect lies, Two keys, Robust | −1.65 under every strategy (each reads 02 and follows it) |
| W4 | `trusted`, B = 1: Trust, Expect lies, Robust / Ignore | −1.05 / −1.65 |
| W5 | Truth now (p = 0.25) | −0.75 |

**Hypotheses, recorded before the run:** (a) with two or more readings, the robust policy reads the witness and corroborates it, rather than ignoring it; (b) the Two keys rule is close to robust but not equal to it everywhere; (c) Expect lies is exploitable by a strategy it did not model.

**Acceptance:** the solver reproduces every fixture to 10⁻⁹. An independent rational oracle (unnormalised joint mass in fractions) reproduces the robust maximin value on every base configuration. The browser model agrees with Python on every base row.
