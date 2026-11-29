"""QS-005 The Wrong Map: exact monitoring under a misspecified model. No sampling.

See docs/QS005_SPECIFICATION.md. Each policy plans and decides under a map and is scored in the
world. Nothing here imports the earlier rooms.
"""
from dataclasses import dataclass, replace
from functools import lru_cache
from itertools import product

EPS = 1e-12
RESERVE, WIN, LOSE = 2.0, 8.0, -8.0
SENSORS = ('Lantern', 'Compass', 'Bellwether')
POLICIES = ('none', 'believer', 'myopic', 'humble', 'random')
NAMES = {'none': 'No monitoring', 'believer': 'Trusts its map', 'myopic': 'Myopic, on the map',
         'humble': 'Holds it loosely', 'random': 'Random', 'oracle': 'Knows the true map (reference)'}


@dataclass(frozen=True)
class World:
    """The true world (p, q, echo) and the map the policies hold (map_p, map_q)."""
    name: str
    p: float
    q: tuple
    echo: float
    map_p: float
    map_q: tuple

    def __post_init__(self):
        for p in (self.p, self.map_p):
            if not 0 < p < 1:
                raise ValueError('invalid prior')
        for qs in (self.q, self.map_q):
            if len(qs) != 3 or any(not .5 <= x <= 1 for x in qs):
                raise ValueError('reliability in [.5, 1]')
        if not 0 <= self.echo <= 1:
            raise ValueError('echo in [0, 1]')


WORLDS = {
    'accurate': World('accurate', .5, (.9, .8, .7), 0.0, .5, (.9, .8, .7)),
    'overconfident': World('overconfident', .5, (.65, .8, .7), 0.0, .5, (.95, .8, .7)),
    'echo': World('echo', .5, (.8, .8, .7), .9, .5, (.8, .8, .7)),
    'timid': World('timid', .5, (.9, .85, .8), 0.0, .5, (.6, .6, .6)),
}

# Found after the run by the sensitivity grid (quiet_signal/benchmark_rooms.py), not specified in
# advance: the largest win for holding the map loosely. The map overrates every sensor and treats
# an echo as a second witness.
SEARCHED = {
    'chorus': World('chorus', .5, (.65, .8, .95), .9, .5, (.85, .99, .99)),
}


def at(world, lam):
    """The world at misspecification lam: the map moves from the truth (lam=0) to its stated values."""
    mix = lambda a, b: a + lam * (b - a)
    return replace(world, echo=lam * world.echo, map_p=mix(world.p, world.map_p),
                   map_q=tuple(mix(a, b) for a, b in zip(world.q, world.map_q)))


@dataclass(frozen=True)
class Map:
    p: float
    q: tuple


def held_map(world, policy):
    if policy == 'humble':
        return Map(.5 + (world.map_p - .5) / 2, tuple(.5 + (x - .5) / 2 for x in world.map_q))
    return Map(world.map_p, world.map_q)


def like(m, i, r, h):
    return m.q[i] if r == h else 1 - m.q[i]


def posterior(m, obs):
    a, b = m.p, 1 - m.p
    for i, r in obs:
        a *= like(m, i, r, 1)
        b *= like(m, i, r, 0)
    return None if a + b <= 0 else a / (a + b)


def values(pi):
    return (RESERVE, WIN * (1 - 2 * pi), WIN * (2 * pi - 1))


def decide_pi(pi):
    v = values(pi)
    top = max(v)
    a = next(k for k, x in enumerate(v) if x >= top - EPS)
    return a, v[a]


def payoff(action, h):
    if action == 0:
        return RESERVE
    return WIN if action - 1 == h else LOSE


def unqueried(obs):
    seen = {i for i, _ in obs}
    return [i for i in range(3) if i not in seen]


def branches(m, obs, i):
    pi = posterior(m, obs)
    p1 = pi * m.q[i] + (1 - pi) * (1 - m.q[i])
    return [(pr, obs + ((i, r),)) for r, pr in ((1, p1), (0, 1 - p1)) if pr > 0]


@lru_cache(maxsize=None)
def map_optimal(m, obs, budget, cost):
    best, action = decide_pi(posterior(m, obs))[1], None
    if len(obs) < budget:
        for i in unqueried(obs):
            v = -cost + sum(pr * map_optimal(m, nxt, budget, cost)[0] for pr, nxt in branches(m, obs, i))
            if v > best + EPS:
                best, action = v, i
    return best, action


def plans(world, policy, obs, budget, cost):
    """[(weight, sensor or None)] for a policy at a history, under the map it holds."""
    m = held_map(world, policy)
    options = unqueried(obs) if len(obs) < budget else []
    if policy == 'none' or not options:
        return [(1.0, None)]
    if policy == 'random':
        return [(1 / len(options), i) for i in options]
    if policy in ('believer', 'humble'):
        return [(1.0, map_optimal(m, obs, budget, cost)[1])]
    if policy == 'myopic':
        now = decide_pi(posterior(m, obs))[1]
        gains = [sum(pr * decide_pi(posterior(m, nxt))[1] for pr, nxt in branches(m, obs, i)) - now - cost
                 for i in options]
        best = max(gains)
        return [(1.0, options[gains.index(best)] if best > EPS else None)]
    raise ValueError(policy)


def true_atoms(world):
    """(probability, H, readings) in the true world, with sensor 02 echoing sensor 01 w.p. echo."""
    out = {}
    for h, r1, r2, r3, echoed in product((0, 1), (0, 1), (0, 1), (0, 1), (0, 1)):
        pr = world.p if h else 1 - world.p
        q = world.q
        pr *= q[0] if r1 == h else 1 - q[0]
        pr *= q[2] if r3 == h else 1 - q[2]
        if echoed:
            pr *= world.echo * (r2 == r1)
        else:
            pr *= (1 - world.echo) * (q[1] if r2 == h else 1 - q[1])
        if pr > 0:
            key = (h, (r1, r2, r3))
            out[key] = out.get(key, 0.0) + pr
    return [(pr, h, rs) for (h, rs), pr in sorted(out.items())]


def map_atoms(m):
    out = []
    for h, *rs in product((0, 1), repeat=4):
        pr = m.p if h else 1 - m.p
        for i, r in enumerate(rs):
            pr *= like(m, i, r, h)
        if pr > 0:
            out.append((pr, h, tuple(rs)))
    return out


def episodes(world, policy, budget, cost, atom):
    _, h, rs = atom
    m = held_map(world, policy)
    out = []

    def walk(obs, weight):
        for w, i in plans(world, policy, obs, budget, cost):
            if i is None:
                a = decide_pi(posterior(m, obs))[0]
                out.append((weight * w, dict(trace=tuple(k for k, _ in obs), readings=obs, action=a, hazard=h,
                                             wrong=a != 0 and a - 1 != h,
                                             utility=payoff(a, h) - cost * len(obs))))
            else:
                walk(obs + ((i, rs[i]),), weight * w)
    walk((), 1.0)
    return out


def score(world, policy, budget, cost, atom_list):
    acc = dict(net=0.0, wrong=0.0, readings=0.0)
    for atom in atom_list:
        for w, e in episodes(world, policy, budget, cost, atom):
            m = atom[0] * w
            acc['net'] += m * e['utility']
            acc['wrong'] += m * e['wrong']
            acc['readings'] += m * len(e['trace'])
    return acc


def true_optimal(world, budget, cost):
    """Exact optimum in the true world, by recursion over unnormalised history mass (no independence assumed)."""
    atoms_ = true_atoms(world)

    @lru_cache(maxsize=None)
    def best(obs):
        sub = [a for a in atoms_ if all(a[2][i] == r for i, r in obs)]
        mass = sum(a[0] for a in sub)
        if mass <= 0:
            return 0.0
        hz = sum(a[0] for a in sub if a[1])
        value = max(RESERVE * mass, WIN * (mass - 2 * hz), WIN * (2 * hz - mass))
        if len(obs) < budget:
            for i in unqueried(obs):
                v = -cost * mass + best(obs + ((i, 0),)) + best(obs + ((i, 1),))
                value = max(value, v)
        return value
    return best(())


def evaluate(world, policy, budget, cost):
    if policy == 'oracle':
        v = true_optimal(world, budget, cost)
        return dict(net=v, believed=v, self_deception=0.0, map_cost=0.0, wrong=float('nan'), readings=float('nan'))
    true = score(world, policy, budget, cost, true_atoms(world))
    believed = score(world, policy, budget, cost, map_atoms(held_map(world, policy)))['net']
    ref = true_optimal(world, budget, cost)
    return dict(net=true['net'], believed=believed, self_deception=believed - true['net'],
                map_cost=ref - true['net'], wrong=true['wrong'], readings=true['readings'])
