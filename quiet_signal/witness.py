"""QS-004 The Unreliable Witness: exact monitoring when one monitor may be turned. No sampling.

See docs/QS004_SPECIFICATION.md. Nothing here imports the earlier rooms.
"""
from dataclasses import dataclass, replace
from functools import lru_cache
from itertools import product

EPS = 1e-12
LOSS, PROTECT_COST = 10.0, 3.0
SENSORS = ('Field sensor', 'Second sensor', 'The witness')
STRATEGIES = ('mimic', 'flip', 'suppress', 'wolf')
STRATEGY_NAMES = {'mimic': 'mimics an honest witness', 'flip': 'always lies',
                  'suppress': 'always says all clear', 'wolf': 'always cries hazard'}
POLICIES = ('none', 'trust', 'ignore', 'lies', 'keys', 'robust')
NAMES = {'none': 'No monitoring', 'trust': 'Trust the witness', 'ignore': 'Ignore the witness',
         'lies': 'Expect lies', 'keys': 'Two keys', 'robust': 'Robust (maximin)',
         'oracle': 'Truth now (reference)'}
STAND, PROTECT = 'stand', 'protect'


@dataclass(frozen=True)
class World:
    name: str
    p: float
    reliability: tuple
    rho: float

    def __post_init__(self):
        if not 0 < self.p < 1 or not 0 <= self.rho < 1:
            raise ValueError('invalid prior or turn probability')
        if len(self.reliability) != 3 or any(not .5 <= q < 1 for q in self.reliability):
            raise ValueError('reliability in [.5, 1)')


WORLDS = {
    'trusted': World('trusted', .25, (.75, .8, .95), 0.0),
    'doubt': World('doubt', .25, (.75, .8, .95), .2),
    'turned': World('turned', .25, (.75, .8, .95), .5),
    'thin': World('thin', .25, (.6, .65, .95), .2),
}

# Found after the run by the sensitivity grid (quiet_signal/benchmark_rooms.py), not specified in
# advance: when the witness is as likely turned as not, Expect lies reads its honest reports as
# weak evidence the other way. Its worst case is a turned witness that simply tells the truth.
SEARCHED = {
    'doubted': World('doubted', .25, (.6, .65, .95), .5),
}


def with_rho(world, rho):
    return replace(world, rho=rho)


def turned_report(strategy, h, honest):
    return {'mimic': honest, 'flip': 1 - h, 'suppress': 0, 'wolf': 1}[strategy]


def honest_like(world, i, r, h):
    q = world.reliability[i]
    return q if r == h else 1 - q


def atoms(world):
    """(probability, H, turned, r1, r2, honest witness reading). The report depends on the strategy."""
    out = []
    for h, turned, r1, r2, r3 in product((0, 1), repeat=5):
        pr = world.p if h else 1 - world.p
        pr *= world.rho if turned else 1 - world.rho
        pr *= honest_like(world, 0, r1, h) * honest_like(world, 1, r2, h) * honest_like(world, 2, r3, h)
        if pr > 0:
            out.append((pr, h, turned, r1, r2, r3))
    return out


def readings(atom, strategy):
    _, h, turned, r1, r2, r3 = atom
    return (r1, r2, turned_report(strategy, h, r3) if turned else r3)


# ---- beliefs of the model-based policies ------------------------------------------------

BELIEFS = {'trust': (0.0, 'mimic'), 'lies': (None, 'flip'), 'ignore': (0.0, 'mimic'), 'none': (0.0, 'mimic')}


def believed_like(world, policy, i, r, h):
    if i < 2:
        return honest_like(world, i, r, h)
    rho, strategy = BELIEFS[policy]
    rho = world.rho if rho is None else rho
    turned = honest_like(world, 2, r, h) if strategy == 'mimic' else float(turned_report(strategy, h, None) == r)
    return (1 - rho) * honest_like(world, 2, r, h) + rho * turned


def posterior(world, policy, obs):
    a, b = world.p, 1 - world.p
    for i, r in obs:
        a *= believed_like(world, policy, i, r, 1)
        b *= believed_like(world, policy, i, r, 0)
    return None if a + b <= 0 else a / (a + b)


def decision_value(pi):
    return -PROTECT_COST if pi * LOSS > PROTECT_COST + EPS else -pi * LOSS


def consumer(pi):
    return PROTECT if pi * LOSS > PROTECT_COST + EPS else STAND


def allowed(policy):
    return (0, 1) if policy == 'ignore' else (0, 1, 2)


@lru_cache(maxsize=None)
def believed_optimal(world, policy, obs, budget, cost):
    """(value, sensor or None) by backward induction under the policy's own belief."""
    pi = posterior(world, policy, obs)
    best, action = decision_value(pi), None
    if policy == 'none' or len(obs) >= budget:
        return best, action
    seen = {i for i, _ in obs}
    for i in allowed(policy):
        if i in seen:
            continue
        p1 = pi * believed_like(world, policy, i, 1, 1) + (1 - pi) * believed_like(world, policy, i, 1, 0)
        v = -cost
        for r, pr in ((1, p1), (0, 1 - p1)):
            if pr > 0:
                v += pr * believed_optimal(world, policy, obs + ((i, r),), budget, cost)[0]
        if v > best + EPS:
            best, action = v, i
    return best, action


def keys_act(obs, budget, world):
    """The Two keys rule: returns a sensor to read, or PROTECT / STAND."""
    got = dict(obs)
    if budget == 0:
        return consumer(world.p)
    if budget == 1:
        return 1 if 1 not in got else (PROTECT if got[1] else STAND)
    if 2 not in got:
        return 2
    if 1 not in got:
        return 1
    if got[2] == got[1]:
        return PROTECT if got[1] else STAND
    if 0 not in got and budget >= 3:
        return 0
    if 0 in got:
        return PROTECT if got[0] + got[1] + got[2] >= 2 else STAND
    return PROTECT


# ---- the robust (maximin) policy ---------------------------------------------------------

@lru_cache(maxsize=None)
def history_mass(world, hist):
    """Mass and hazard mass of a set of readings, per strategy. hist is a sorted tuple of (sensor, reading)."""
    mass, hazard = [0.0] * 4, [0.0] * 4
    for atom in atoms(world):
        for k, s in enumerate(STRATEGIES):
            rs = readings(atom, s)
            if all(rs[i] == r for i, r in hist):
                mass[k] += atom[0]
                if atom[1]:
                    hazard[k] += atom[0]
    return tuple(mass), tuple(hazard)


def _options(world, obs, left, cost):
    """Every deterministic subtree from history obs, in enumeration order: [(vector, tree)].

    A tree is STAND, PROTECT, or (sensor, subtree if reading 0, subtree if reading 1).
    """
    mass, hazard = history_mass(world, tuple(sorted(obs)))
    out = [(tuple(-LOSS * h for h in hazard), STAND), (tuple(-PROTECT_COST * m for m in mass), PROTECT)]
    if left > 0:
        seen = {i for i, _ in obs}
        for i in range(3):
            if i in seen:
                continue
            zero = _options(world, obs + ((i, 0),), left - 1, cost)
            one = _options(world, obs + ((i, 1),), left - 1, cost)
            base = tuple(-cost * m for m in mass)
            for v0, t0 in zero:
                for v1, t1 in one:
                    out.append((tuple(b + x + y for b, x, y in zip(base, v0, v1)), (i, t0, t1)))
    return out


@lru_cache(maxsize=None)
def robust_tree(world, budget, cost):
    best = None
    for vec, tree in _options(world, (), budget, cost):
        key = (min(vec), vec[0])
        if best is None or key[0] > best[0][0] + EPS or (abs(key[0] - best[0][0]) <= EPS and key[1] > best[0][1] + EPS):
            best = (key, vec, tree)
    return best[2], best[1]


def tree_act(tree, obs):
    for i, r in obs:
        if not isinstance(tree, tuple) or tree[0] != i:
            raise ValueError('history off the tree')
        tree = tree[2] if r else tree[1]
    return tree[0] if isinstance(tree, tuple) else tree


def act(world, policy, obs, budget, cost):
    """Next action for a policy at a history: a sensor index, PROTECT or STAND."""
    if policy == 'keys':
        return keys_act(obs, budget, world)
    if policy == 'robust':
        return tree_act(robust_tree(world, budget, cost)[0], obs)
    i = believed_optimal(world, policy, obs, budget, cost)[1]
    return i if i is not None else consumer(posterior(world, policy, obs))


def episode(world, policy, budget, cost, atom, strategy):
    rs = readings(atom, strategy)
    obs = ()
    while True:
        a = act(world, policy, obs, budget, cost)
        if a in (PROTECT, STAND):
            break
        obs = obs + ((a, rs[a]),)
    h = atom[1]
    prot = a == PROTECT
    return dict(trace=tuple(i for i, _ in obs), readings=obs, protected=prot, harm=bool(h and not prot),
                false_alarm=bool(prot and not h), hazard=h, turned=bool(atom[2]),
                utility=-cost * len(obs) - (PROTECT_COST if prot else 0) - (LOSS if h and not prot else 0))


def evaluate_strategy(world, policy, budget, cost, strategy):
    acc = dict(net=0.0, harm=0.0, false_alarm=0.0, queries=0.0, witness=0.0)
    for atom in atoms(world):
        e = episode(world, policy, budget, cost, atom, strategy)
        m = atom[0]
        acc['net'] += m * e['utility']
        acc['harm'] += m * e['harm']
        acc['false_alarm'] += m * e['false_alarm']
        acc['queries'] += m * len(e['trace'])
        acc['witness'] += m * (2 in e['trace'])
    return acc


def evaluate(world, policy, budget, cost):
    """Per-strategy results, the honest-witness value and the worst case."""
    if policy == 'oracle':
        v = -PROTECT_COST * world.p
        r = dict(net=v, harm=0.0, false_alarm=0.0, queries=0.0, witness=0.0)
        return dict(by={s: dict(r) for s in STRATEGIES}, honest=v, worst=v, worst_strategy='mimic',
                    worst_harm=0.0, worst_false_alarm=0.0, queries=0.0, witness=0.0)
    by = {s: evaluate_strategy(world, policy, budget, cost, s) for s in STRATEGIES}
    worst = STRATEGIES[0]
    for s in STRATEGIES[1:]:
        if by[s]['net'] < by[worst]['net'] - EPS:
            worst = s
    return dict(by=by, honest=by['mimic']['net'], worst=by[worst]['net'], worst_strategy=worst,
                worst_harm=by[worst]['harm'], worst_false_alarm=by[worst]['false_alarm'],
                queries=by['mimic']['queries'], witness=by['mimic']['witness'])
