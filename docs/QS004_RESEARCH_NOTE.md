# QS—004 · The Unreliable Witness · Research Note

**Status:** WORKING, 28 November 2026. A fourth room in The Quiet Signal, proposed by Claude in conversation with Ben Amuwo and commissioned by Ben (`QS003_005_PROPOSAL.md`), built with Claude's assistance. QS—001 to QS—003 are unchanged. The note is about this specified model only.

## Question

When the best monitor may itself have been turned, what is trust worth and what does suspicion cost? Can a simple corroboration rule match an exact worst-case policy?

## Model

The full model is in `QS004_SPECIFICATION.md`.
- **Decision:** QS—002's, without a clock: protect for 3, or risk a loss of 10.
- **Sensors:** two honest sensors and a witness. The witness is turned with chance ρ and then reports with one of four faces (mimic honesty, always lie, always "all clear", always "hazard"), chosen after the adversary sees the defender's policy.
- **Policies:** No monitoring; Trust the witness; Ignore the witness; Expect lies (models a flipping liar); Two keys (a fixed corroboration rule); Robust (maximin over every deterministic adaptive policy, up to 16,430 trees at three readings). Reference: Truth now.
- **Evaluation:** exact enumeration over hazard, turning and every honest reading, under each face. No sampling.

## Results

1. **Pre-registered fixtures.** All held exactly (W1–W5). Room for doubt, one reading: Trust the witness earns −1.05 if honest and −1.81 against the always-lying face; reading the honest Second sensor earns −1.65 against every face. With a loyal witness, that suspicion costs 0.60.
2. **Sensitivity grid.** 810 configurations (ρ 0–0.5, witness reliability, honest sensors, prior, cost, budget); 648 with ρ > 0.
   - Robust is never beaten on worst case (by construction). Expect lies tied it in 638 and fell below in 10; Trust the witness fell below in 409; Ignore the witness in 144.
   - If the witness is honest, robustness costs 0.19 on average (at most 1.25).
   - **Two keys never beat Robust:** it tied in 145 and lost in 503, by up to 2.445. It beat Trust the witness in 196 and lost in 344; it lost to Ignore the witness in 453.
   - **Robust rarely reads the witness:** 28, 41 and 77 of 216 configurations at budgets 1, 2 and 3.
   - The always-lying face was the worst for Trust (480 configurations) and for Expect lies (144), wherever the face mattered, **except** in the 10 configurations where Expect lies fell below Robust. There its worst face was honesty: expecting a flip, it reads honest reports as weak evidence the other way. The largest case is world 05 (added after the run, labelled as found by search), where Expect lies does worse than not listening.

## Answer, at the Scope Tested

Trust is worth a lot when the witness is loyal and is the attack surface when it is not. Corroboration as a fixed procedure is not a substitute for robustness. The exact worst-case answer is usually to look elsewhere, at a modest price when the witness was honest after all. Modelling the wrong liar is safe here when the liar lies, and costly when it tells the truth.

## Hypotheses (recorded before the run)

- With two or more readings, the robust policy reads the witness and corroborates it: **failed** (it reads the witness in 41 and 77 of 216).
- Two keys is close to robust: **failed**.
- Expect lies is exploitable by a face it did not model: **held**, in an unexpected form: the face was honesty.

## Limits

- Pure strategies and a deterministic defender; a randomised defence can do better. The mixed maximin is not computed.
- One witness; binary reports; an adversary conditioning only on the hazard; ρ known exactly; the face fixed per episode; zero-sum payoffs.
- **Prior art:** robust Bayesian decision theory, Byzantine fault tolerance, and untrusted monitoring in AI control. This is a small exact toy of that question, not a result about it.
- No claim about real monitors, AI systems, security practice or institutions.

## Reproduce

```sh
python3 -m unittest tests.test_witness tests.test_rooms_record    # fixtures, structure, rational maximin oracle, page quotes
python3 -m quiet_signal.benchmark_rooms qs004
node scripts/check_rooms_export.cjs
node scripts/check_rooms.cjs
```
