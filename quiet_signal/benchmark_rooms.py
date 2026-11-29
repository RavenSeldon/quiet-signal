"""QS-003 to QS-005 benchmarks: base grids, sensitivity grids and summaries. Exact; no sampling.

    python3 -m quiet_signal.benchmark_rooms            # all three rooms (about two minutes)
    python3 -m quiet_signal.benchmark_rooms qs004      # one room

Writes results/qs00N_benchmark.csv, results/qs00N_sensitivity.csv and results/qs00N_summary.json.
"""
import csv
import json
import math
import sys
from itertools import product
from pathlib import Path

from quiet_signal import thought as T, witness as W, wrongmap as M

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'results'
TOL = 1e-9


def clean(x):
    return '' if isinstance(x, float) and math.isnan(x) else repr(float(x))


def write(name, rows):
    with open(OUT / name, 'w', newline='') as f:
        wr = csv.DictWriter(f, fieldnames=list(rows[0]))
        wr.writeheader()
        wr.writerows(rows)


def num(v):
    """Grid parameters read back from CSV are strings; summaries store them as numbers."""
    try:
        return float(v)
    except (TypeError, ValueError):
        return v


def compare(rows, a, b):
    win = sum(float(r[a]) > float(r[b]) + TOL for r in rows)
    lose = sum(float(r[a]) < float(r[b]) - TOL for r in rows)
    return dict(win=win, tie=len(rows) - win - lose, lose=lose)


# ---- QS-003 · The Price of Thinking -------------------------------------------------------

T_FIELDS = ('net', 'gross', 'reading_cost', 'thought_cost', 'nodes', 'readings', 'wrong')
T_COSTS = (0, .1, .25, .5)
T_GRID = dict(q=(.6, .8, .95), cost=(0, .1, .25, .5), kappa=T.KAPPAS, budget=(1, 2, 3))


def qs003_base():
    rows = []
    for (name, w), b, c, k in product(T.WORLDS.items(), range(4), T_COSTS, T.KAPPAS):
        for p in T.POLICIES + ('free',):
            r = T.evaluate(w, p, b, c, k)
            rows.append(dict(world=name, budget=b, cost=c, kappa=k, policy=p, **{f: clean(r[f]) for f in T_FIELDS}))
    return rows


def qs003_sensitivity():
    rows = []
    for (kind, sources), q1, q2, q3, c, k, b in product(
            (('x0', (0, 0, 0)), ('pair', (0, 1, 2)), ('lock', (0, 1, 2)), ('decoy', (1, 2, 0))),
            T_GRID['q'], T_GRID['q'], T_GRID['q'], T_GRID['cost'], T_GRID['kappa'], T_GRID['budget']):
        w = T.World('grid', 'x0' if kind == 'decoy' else kind, sources, (q1, q2, q3))
        nets = {p: T.evaluate(w, p, b, c, k)['net'] for p in T.POLICIES + ('free',)}
        rows.append(dict(family=kind, q1=q1, q2=q2, q3=q3, cost=c, kappa=k, budget=b, **{p: repr(v) for p, v in nets.items()}))
    return rows


def best_depths(r):
    fixed = ('none', 'think1', 'think2', 'think3')
    top = max(float(r[p]) for p in fixed)
    return [d for d, p in enumerate(fixed) if float(r[p]) >= top - TOL]


def qs003_summary(grid):
    s = {'configurations': len(grid)}
    fixed = ('none', 'think1', 'think2', 'think3')
    s['best_fixed_depth_counts'] = {p: sum(d in best_depths(r) for r in grid) for d, p in enumerate(fixed)}
    s['some_fixed_depth_best_everywhere'] = any(v == len(grid) for v in s['best_fixed_depth_counts'].values())
    by_kappa = {}
    for k in T.KAPPAS:
        sub = [r for r in grid if float(r['kappa']) == k]
        # the shallowest depth that is best, averaged: does more expensive thought favour shallower minds?
        by_kappa[repr(k)] = dict(configurations=len(sub),
                                 mean_shallowest_best_depth=sum(min(best_depths(r)) for r in sub) / len(sub),
                                 think3_best_share=sum(3 in best_depths(r) for r in sub) / len(sub),
                                 no_thought_best_share=sum(0 in best_depths(r) for r in sub) / len(sub))
    s['by_kappa'] = by_kappa
    regret, wins = [], dict(win=0, tie=0, lose=0)
    for r in grid:
        best = max(float(r[p]) for p in fixed)
        d = float(r['unsure']) - best
        regret.append((-d, r))
        wins['win' if d > TOL else 'lose' if d < -TOL else 'tie'] += 1
    s['unsure_vs_best_fixed_depth'] = wins
    worst = max(regret, key=lambda x: x[0])
    s['unsure_largest_regret'] = dict(regret=worst[0], **{k: num(worst[1][k]) for k in ('family', 'q1', 'q2', 'q3', 'cost', 'kappa', 'budget')})
    s['unsure_vs_think1'] = compare(grid, 'unsure', 'think1')
    s['unsure_vs_think3'] = compare(grid, 'unsure', 'think3')
    s['think3_vs_think1'] = compare(grid, 'think3', 'think1')
    priced = [r for r in grid if float(r['kappa']) > 0]
    s['priced_configurations'] = len(priced)
    s['think3_strictly_best_when_priced'] = sum(best_depths(r) == [3] for r in priced)
    s['free_thought_gap_mean'] = sum(float(r['free']) - max(float(r[p]) for p in fixed) for r in grid) / len(grid)
    return s


# ---- QS-004 · The Unreliable Witness -------------------------------------------------------

W_COSTS = (0, .1, .5)
W_GRID = dict(rho=(0, .1, .2, .3, .5), q3=(.8, .95), honest=((.6, .65), (.75, .8), (.9, .9)),
              p=(.1, .25, .5), cost=(0, .1, .5), budget=(1, 2, 3))


def qs004_base():
    rows = []
    for (name, w), b, c in product({**W.WORLDS, **W.SEARCHED}.items(), range(4), W_COSTS):
        for p in W.POLICIES + ('oracle',):
            r = W.evaluate(w, p, b, c)
            row = dict(world=name, budget=b, cost=c, policy=p, honest=clean(r['honest']), worst=clean(r['worst']),
                       worst_strategy=r['worst_strategy'], worst_harm=clean(r['worst_harm']),
                       worst_false_alarm=clean(r['worst_false_alarm']), queries=clean(r['queries']),
                       witness=clean(r['witness']))
            for s in W.STRATEGIES:
                row[s] = clean(r['by'][s]['net'])
            rows.append(row)
    return rows


def qs004_sensitivity():
    rows = []
    for rho, q3, (q1, q2), p, c, b in product(*W_GRID.values()):
        w = W.World('grid', p, (q1, q2, q3), rho)
        row = dict(rho=rho, q1=q1, q2=q2, q3=q3, p=p, cost=c, budget=b)
        for pol in W.POLICIES:
            r = W.evaluate(w, pol, b, c)
            row[pol] = repr(r['worst'])
            row[pol + '_honest'] = repr(r['honest'])
            row[pol + '_worst_strategy'] = r['worst_strategy']
            if pol == 'robust':
                row['robust_reads_witness'] = repr(r['witness'])
            if pol in ('trust', 'lies'):
                row[pol + '_spread'] = repr(max(r['by'][x]['net'] for x in W.STRATEGIES) - r['worst'])
        rows.append(row)
    return rows


def qs004_summary(grid):
    s = {'configurations': len(grid)}
    doubtful = [r for r in grid if float(r['rho']) > 0]
    s['doubtful_configurations'] = len(doubtful)
    for p in ('keys', 'lies', 'trust', 'ignore'):
        s[f'{p}_vs_robust_worst_case'] = compare(doubtful, p, 'robust')
    s['keys_vs_trust_worst_case'] = compare(doubtful, 'keys', 'trust')
    s['keys_vs_ignore_worst_case'] = compare(doubtful, 'keys', 'ignore')
    s['robust_reads_witness'] = {str(b): sum(float(r['robust_reads_witness']) > TOL for r in doubtful if int(r['budget']) == b)
                                 for b in (1, 2, 3)}
    s['doubtful_by_budget'] = {str(b): sum(int(r['budget']) == b for r in doubtful) for b in (1, 2, 3)}
    # Which strategy hurts a policy most, counted where the strategy matters to it at all.
    for pol in ('trust', 'lies'):
        s[f'{pol}_worst_strategy'] = {st: sum(r[f'{pol}_worst_strategy'] == st for r in doubtful
                                              if float(r[f'{pol}_spread']) > TOL) for st in W.STRATEGIES}
    hurt = [r for r in doubtful if float(r['lies']) < float(r['robust']) - TOL]
    s['lies_below_robust_worst_strategy'] = {st: sum(r['lies_worst_strategy'] == st for r in hurt) for st in W.STRATEGIES}
    price = [(float(r['trust_honest']) - float(r['robust_honest']), r) for r in doubtful]
    s['price_of_robustness_if_honest'] = dict(mean=sum(x for x, _ in price) / len(price), largest=max(x for x, _ in price),
                                               positive=sum(x > TOL for x, _ in price))
    gain = [(float(r['robust']) - float(r['trust']), r) for r in doubtful]
    s['robust_gain_over_trust_worst_case'] = dict(mean=sum(x for x, _ in gain) / len(gain), largest=max(x for x, _ in gain))
    gap = max(((float(r['robust']) - float(r['keys']), r) for r in doubtful), key=lambda x: x[0])
    s['keys_largest_gap'] = dict(gap=gap[0], **{k: num(gap[1][k]) for k in ('rho', 'q1', 'q2', 'q3', 'p', 'cost', 'budget')})
    b3 = [r for r in doubtful if int(r['budget']) == 3]
    s['keys_vs_robust_budget3'] = compare(b3, 'keys', 'robust')
    return s


# ---- QS-005 · The Wrong Map ------------------------------------------------------------------

M_COSTS = (0, .1, .25, .5)
M_GRID = dict(q=(.65, .8, .95), shift=(-.2, -.1, 0, .1, .2), echo=(0, .5, .9), map_p=(.3, .5, .7),
              cost=(.1, .25), budget=(1, 2, 3))
M_FIELDS = ('net', 'believed', 'self_deception', 'map_cost', 'wrong', 'readings')


def qs005_base():
    rows = []
    for (name, w), lam, b, c in product({**M.WORLDS, **M.SEARCHED}.items(), (0, .25, .5, .75, 1), range(4), M_COSTS):
        x = M.at(w, lam)
        for p in M.POLICIES + ('oracle',):
            r = M.evaluate(x, p, b, c)
            rows.append(dict(world=name, lam=lam, budget=b, cost=c, policy=p, **{f: clean(r[f]) for f in M_FIELDS}))
    return rows


def clip(x):
    return round(min(.99, max(.5, x)), 6)


def qs005_sensitivity():
    rows = []
    for q1, q2, q3, shift, echo, mp, c, b in product(M_GRID['q'], M_GRID['q'], M_GRID['q'], *list(M_GRID.values())[1:]):
        q = (q1, q2, q3)
        w = M.World('grid', .5, q, echo, mp, tuple(clip(x + shift) for x in q))
        row = dict(q1=q1, q2=q2, q3=q3, shift=shift, echo=echo, map_p=mp, cost=c, budget=b)
        row['oracle'] = repr(M.evaluate(w, 'oracle', b, c)['net'])
        for p in M.POLICIES:
            r = M.evaluate(w, p, b, c)
            row[p] = repr(r['net'])
            row[p + '_believed'] = repr(r['believed'])
        rows.append(row)
    return rows


def kind(r):
    shift, echo, mp = float(r['shift']), float(r['echo']), float(r['map_p'])
    if shift == 0 and echo == 0 and mp == .5:
        return 'accurate'
    if shift > 0 and echo == 0 and mp == .5:
        return 'overconfident'
    if shift < 0 and echo == 0 and mp == .5:
        return 'timid'
    if shift == 0 and echo > 0 and mp == .5:
        return 'echo'
    if shift == 0 and echo == 0:
        return 'prior'
    return 'mixed'


def qs005_summary(grid):
    s = {'configurations': len(grid)}
    kinds = {}
    for k in ('accurate', 'overconfident', 'timid', 'echo', 'prior', 'mixed'):
        sub = [r for r in grid if kind(r) == k]
        sd = [float(r['believer_believed']) - float(r['believer']) for r in sub]
        kinds[k] = dict(configurations=len(sub), humble_vs_believer=compare(sub, 'humble', 'believer'),
                        believer_self_deception_positive=sum(x > TOL for x in sd),
                        believer_self_deception_negative=sum(x < -TOL for x in sd),
                        believer_mean_self_deception=sum(sd) / len(sd),
                        believer_mean_map_cost=sum(float(r['oracle']) - float(r['believer']) for r in sub) / len(sub))
    s['by_kind'] = kinds
    s['humble_vs_believer'] = compare(grid, 'humble', 'believer')
    s['myopic_vs_believer'] = compare(grid, 'myopic', 'believer')
    worst = max(grid, key=lambda r: float(r['oracle']) - float(r['believer']))
    s['believer_largest_map_cost'] = dict(cost_of_map=float(worst['oracle']) - float(worst['believer']),
                                          **{k: num(worst[k]) for k in ('q1', 'q2', 'q3', 'shift', 'echo', 'map_p', 'cost', 'budget')})
    return s


ROOMS = {
    'qs003': (qs003_base, qs003_sensitivity, qs003_summary),
    'qs004': (qs004_base, qs004_sensitivity, qs004_summary),
    'qs005': (qs005_base, qs005_sensitivity, qs005_summary),
}


def main(names):
    OUT.mkdir(exist_ok=True)
    for name in names:
        base, sens, summ = ROOMS[name]
        rows = base()
        write(f'{name}_benchmark.csv', rows)
        grid = sens()
        write(f'{name}_sensitivity.csv', grid)
        summary = summ(grid)
        (OUT / f'{name}_summary.json').write_text(json.dumps(summary, indent=2) + '\n')
        print(f'{name}: {len(rows)} base rows, {len(grid)} sensitivity configurations')
        print(json.dumps(summary, indent=1))


if __name__ == '__main__':
    main(sys.argv[1:] or list(ROOMS))
