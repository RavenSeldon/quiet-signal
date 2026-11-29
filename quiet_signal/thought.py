"""QS-003 The Price of Thinking: exact monitoring when the search itself is charged. No sampling.

See docs/QS003_SPECIFICATION.md. QS-001 (engine.py) and QS-002 (temporal.py) are untouched;
nothing here imports them.
"""
from dataclasses import dataclass
from functools import lru_cache
from itertools import product
import math

EPS = 1e-12
RESERVE, WIN, LOSE = 2.0, 8.0, -8.0
UNSURE_BITS = 0.9
SENSORS = ('Scout', 'Survey', 'Third look')
POLICIES = ('none', 'think1', 'think2', 'think3', 'unsure')
NAMES = {'none': 'No thought', 'think1': 'Think 1 step', 'think2': 'Think 2 steps',
         'think3': 'Think 3 steps (exhaustive)', 'unsure': 'Think when unsure',
         'free': 'Free thought (reference)'}
DEPTH = {'none': 0, 'think1': 1, 'think2': 2, 'think3': 3}
KAPPAS = (0, 0.005, 0.01, 0.02, 0.05)
STATES = tuple(product((0, 1), repeat=3))
TARGETS = ('x0', 'pair', 'lock')


@dataclass(frozen=True)
class World:
    name: str
    target: str
    sources: tuple
    reliability: tuple

    def __post_init__(self):
        if self.target not in TARGETS:
            raise ValueError('unknown target')
        if len(self.sources) != 3 or any(s not in range(3) for s in self.sources):
            raise ValueError('three sensors, each reading one of three bits')
        if len(self.reliability) != 3 or any(not .5 <= q <= 1 for q in self.reliability):
            raise ValueError('reliability in [.5, 1]')


WORLDS = {
    'plain': World('plain', 'x0', (0, 0, 0), (.9, .8, .7)),
    'pair': World('pair', 'pair', (0, 1, 2), (.9, .9, .98)),
    'lock': World('lock', 'lock', (0, 1, 2), (.9, .9, .9)),
    'idle': World('idle', 'x0', (1, 2, 0), (.98, .9, .6)),
}


def target(world, x):
    if world.target == 'x0':
        return x[0]
    if world.target == 'pair':
        return x[0] ^ x[1]
    return x[0] ^ x[1] ^ x[2]


def likelihood(world, i, r, x):
    q = world.reliability[i]
    return q if r == x[world.sources[i]] else 1 - q


@lru_cache(maxsize=None)
def belief(world, obs):
    """Normalised P(bits | obs) over STATES; the bits are uniform a priori."""
    w = []
    for x in STATES:
        m = 1 / 8
        for i, r in obs:
            m *= likelihood(world, i, r, x)
        w.append(m)
    total = sum(w)
    if total <= 0:
        raise ValueError('impossible history')
    return tuple(m / total for m in w)


def target_belief(world, obs):
    return sum(m for m, x in zip(belief(world, obs), STATES) if target(world, x))


def values(t):
    return (RESERVE, WIN * (1 - 2 * t), WIN * (2 * t - 1))


def decide(world, obs):
    """(action, expected payoff) of the shared consumer; ties go to the lowest index."""
    v = values(target_belief(world, obs))
    top = max(v)
    a = next(k for k, x in enumerate(v) if x >= top - EPS)
    return a, v[a]


def payoff(world, action, x):
    if action == 0:
        return RESERVE
    return WIN if action - 1 == target(world, x) else LOSE


def entropy(t):
    return -sum(p * math.log2(p) for p in (t, 1 - t) if p > 0)


def unqueried(obs):
    seen = {i for i, _ in obs}
    return [i for i in range(3) if i not in seen]


def branches(world, obs, i):
    b = belief(world, obs)
    p1 = sum(m * likelihood(world, i, 1, x) for m, x in zip(b, STATES))
    return [(pr, obs + ((i, r),)) for r, pr in ((1, p1), (0, 1 - p1)) if pr > 0]


@lru_cache(maxsize=None)
def plan(world, obs, depth, left, cost):
    """(value, action, nodes): depth-limited lookahead. action None means decide now.

    nodes counts every belief state the search evaluates below the root, whatever it chooses.
    """
    best, action, nodes = decide(world, obs)[1], None, 0
    if depth == 0 or left == 0:
        return best, action, 0
    for i in unqueried(obs):
        v = -cost
        for pr, nxt in branches(world, obs, i):
            cv, _, cn = plan(world, nxt, depth - 1, left - 1, cost)
            v += pr * cv
            nodes += 1 + cn
        if v > best + EPS:
            best, action = v, i
    return best, action, nodes


def step(world, policy, obs, budget, cost, covering):
    """One decision of a policy: (sensor or None, nodes paid, covering after)."""
    left = budget - len(obs)
    if policy == 'free':
        return plan(world, obs, left, left, cost)[1], 0, True
    if covering:                                   # follow a plan that reaches the end
        return plan(world, obs, left, left, cost)[1], 0, True
    if policy == 'none' or left == 0:
        return None, 0, False
    if policy in DEPTH:
        d = min(DEPTH[policy], left)
        _, a, n = plan(world, obs, d, left, cost)
        return a, n, d == left
    if policy == 'unsure':
        d, paid = 1, 0
        unsure = entropy(target_belief(world, obs)) >= UNSURE_BITS - EPS
        while True:
            _, a, n = plan(world, obs, d, left, cost)
            paid += n
            if a is not None or d >= left or not unsure:
                return a, paid, d == left
            d += 1
    raise ValueError(policy)


def atoms(world):
    """Every (probability, bits, readings of all three sensors) with nonzero probability."""
    out = []
    for x in STATES:
        for rs in product((0, 1), repeat=3):
            pr = 1 / 8
            for i, r in enumerate(rs):
                pr *= likelihood(world, i, r, x)
            if pr > 0:
                out.append((pr, x, rs))
    return out


def episode(world, policy, budget, cost, kappa, atom):
    _, x, rs = atom
    obs, covering, nodes, thinking = (), False, 0, []
    while True:
        i, n, covering = step(world, policy, obs, budget, cost, covering)
        nodes += n
        thinking.append(n)
        if i is None:
            break
        obs = obs + ((i, rs[i]),)
    action = decide(world, obs)[0]
    gross = payoff(world, action, x)
    charged = 0 if policy == 'free' else kappa * nodes
    return dict(trace=tuple(i for i, _ in obs), readings=obs, thinking=tuple(thinking), nodes=nodes,
                action=action, gross=gross, reading_cost=cost * len(obs), thought_cost=charged,
                wrong=action != 0 and action - 1 != target(world, x),
                utility=gross - cost * len(obs) - charged)


def evaluate(world, policy, budget, cost, kappa):
    acc = dict(net=0.0, gross=0.0, reading_cost=0.0, thought_cost=0.0, nodes=0.0, readings=0.0, wrong=0.0)
    for atom in atoms(world):
        e = episode(world, policy, budget, cost, kappa, atom)
        m = atom[0]
        acc['net'] += m * e['utility']
        acc['gross'] += m * e['gross']
        acc['reading_cost'] += m * e['reading_cost']
        acc['thought_cost'] += m * e['thought_cost']
        acc['nodes'] += m * e['nodes']
        acc['readings'] += m * len(e['trace'])
        acc['wrong'] += m * e['wrong']
    return acc


def expected_net(world, policy, budget, cost, kappa):
    """Second route: recursion over beliefs instead of atom-by-atom accounting."""
    def value(obs, covering):
        i, n, cov = step(world, policy, obs, budget, cost, covering)
        charged = 0 if policy == 'free' else kappa * n
        if i is None:
            return decide(world, obs)[1] - charged
        return -charged - cost + sum(pr * value(nxt, cov) for pr, nxt in branches(world, obs, i))
    return value((), False)
