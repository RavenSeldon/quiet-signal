"""QS-003 foundation tests: pre-run fixtures, two evaluation routes, and a rational oracle."""
import unittest
from fractions import Fraction as F
from itertools import product

from quiet_signal import thought as T

C = 0.25
COSTS = (0, .1, .25, .5)


def net(world, policy, budget, kappa, cost=C):
    return T.evaluate(T.WORLDS[world], policy, budget, cost, kappa)['net']


class Fixtures(unittest.TestCase):
    """Hand-derived values written in docs/QS003_SPECIFICATION.md before any run."""

    def test_t1_nothing_worth_hearing(self):
        for b, k in product(range(4), T.KAPPAS):
            self.assertAlmostEqual(net('idle', 'none', b, k), 2.0, places=9)
        self.assertAlmostEqual(net('idle', 'think1', 1, .01), 1.94, places=9)

    def test_t2_missing_half(self):
        self.assertAlmostEqual(net('pair', 'think1', 2, 0), 2.0, places=9)
        self.assertAlmostEqual(net('pair', 'think2', 2, 0), 4.62, places=9)
        self.assertAlmostEqual(net('pair', 'think1', 2, .02), 1.88, places=9)
        self.assertAlmostEqual(net('pair', 'think2', 2, .02), 4.02, places=9)
        self.assertAlmostEqual(T.evaluate(T.WORLDS['pair'], 'think2', 2, C, .02)['nodes'], 30, places=12)

    def test_t3_three_way_lock(self):
        for k, v in ((0, 3.346), (.01, 2.566), (.02, 1.786)):
            self.assertAlmostEqual(net('lock', 'think3', 3, k), v, places=9)
        self.assertAlmostEqual(T.evaluate(T.WORLDS['lock'], 'think3', 3, C, .01)['nodes'], 78, places=12)
        self.assertAlmostEqual(net('lock', 'think2', 3, .01), 1.70, places=9)
        self.assertAlmostEqual(net('lock', 'none', 3, .01), 2.0, places=9)

    def test_t4_plain_question(self):
        for p in ('think1', 'think3'):
            self.assertAlmostEqual(net('plain', p, 1, .01), 6.09, places=9)
        for p in ('think1', 'unsure'):
            self.assertAlmostEqual(net('plain', p, 3, .01), 6.05, places=9)

    def test_t5_think_when_unsure(self):
        self.assertAlmostEqual(net('pair', 'unsure', 2, .01), 4.26, places=9)
        r = T.evaluate(T.WORLDS['idle'], 'unsure', 3, C, .01)
        self.assertAlmostEqual(r['net'], 0.86, places=9)
        self.assertAlmostEqual(r['nodes'], 6 + 30 + 78, places=12)
        self.assertEqual(r['readings'], 0)


class Consistency(unittest.TestCase):
    def test_two_routes_agree(self):
        for w in T.WORLDS.values():
            for b, c, k, p in product(range(4), COSTS, T.KAPPAS, T.POLICIES + ('free',)):
                self.assertAlmostEqual(T.evaluate(w, p, b, c, k)['net'], T.expected_net(w, p, b, c, k), places=9)

    def test_reference_bounds_every_peer(self):
        for w in T.WORLDS.values():
            for b, c, k in product(range(4), COSTS, T.KAPPAS):
                free = T.evaluate(w, 'free', b, c, k)['net']
                for p in T.POLICIES:
                    self.assertLessEqual(T.evaluate(w, p, b, c, k)['net'], free + 1e-9)

    def test_exhaustive_thought_equals_free_thought_less_its_bill(self):
        """Think 3 makes the reference's decisions; it differs only by what it pays to think."""
        for w in T.WORLDS.values():
            for b, c, k in product(range(4), COSTS, T.KAPPAS):
                a, f = T.evaluate(w, 'think3', b, c, k), T.evaluate(w, 'free', b, c, k)
                self.assertAlmostEqual(a['gross'] - a['reading_cost'], f['gross'] - f['reading_cost'], places=9)
                self.assertAlmostEqual(a['net'], f['net'] - a['thought_cost'], places=9)

    def test_budget_and_accounting(self):
        for w in T.WORLDS.values():
            for b, p in product(range(4), T.POLICIES):
                for atom in T.atoms(w):
                    e = T.episode(w, p, b, C, .01, atom)
                    self.assertLessEqual(len(e['trace']), b)
                    self.assertEqual(len(set(e['trace'])), len(e['trace']))
                    self.assertEqual(e['nodes'], sum(e['thinking']))
                    if p == 'none':
                        self.assertEqual(e['nodes'], 0)


class RationalOracle(unittest.TestCase):
    """Independent route: exact fractions over unnormalised joint mass, with its own node count."""

    Q = {'plain': (F(9, 10), F(4, 5), F(7, 10)), 'pair': (F(9, 10), F(9, 10), F(49, 50)),
         'lock': (F(9, 10), F(9, 10), F(9, 10)), 'idle': (F(49, 50), F(9, 10), F(3, 5))}

    def atoms(self, name):
        w = T.WORLDS[name]
        out = []
        for x in product((0, 1), repeat=3):
            for rs in product((0, 1), repeat=3):
                m = F(1, 8)
                for i, r in enumerate(rs):
                    q = self.Q[name][i]
                    m *= q if r == x[w.sources[i]] else 1 - q
                out.append((m, T.target(w, x), rs))
        return out

    def search(self, atoms, hist, depth, left, cost):
        mass = sum(m for m, *_ in atoms)
        one = sum(m for m, t, _ in atoms if t)
        value = max(2 * mass, 8 * (mass - 2 * one), 8 * (2 * one - mass))
        nodes = 0
        if depth and left:
            seen = {i for i, _ in hist}
            for i in range(3):
                if i in seen:
                    continue
                v = -cost * mass
                for r in (0, 1):
                    sub = [a for a in atoms if a[2][i] == r]
                    if sum(m for m, *_ in sub) > 0:
                        cv, cn = self.search(sub, hist + ((i, r),), depth - 1, left - 1, cost)
                        v += cv
                        nodes += 1 + cn
                value = max(value, v)
        return value, nodes

    def test_free_optimum_and_node_counts(self):
        for name, w in T.WORLDS.items():
            atoms = self.atoms(name)
            for b, c in product(range(4), (F(0), F(1, 10), F(1, 4), F(1, 2))):
                exact, _ = self.search(atoms, (), b, b, c)
                self.assertAlmostEqual(float(exact), T.evaluate(w, 'free', b, float(c), 0)['net'], places=9)
                for d in range(b + 1):
                    self.assertEqual(self.search(atoms, (), d, b, c)[1], T.plan(w, (), d, b, float(c))[2])

    def test_policy_accounting_in_fractions(self):
        for name, w in T.WORLDS.items():
            for b, c, k, p in product(range(4), (F(0), F(1, 4)), (F(0), F(1, 100)), T.POLICIES):
                total = F(0)
                for (m, t, rs), atom in zip(self.atoms(name), T.atoms(w)):
                    e = T.episode(w, p, b, float(c), float(k), atom)
                    gross = 2 if e['action'] == 0 else (8 if e['action'] - 1 == t else -8)
                    total += m * (gross - c * len(e['trace']) - k * e['nodes'])
                self.assertAlmostEqual(float(total), T.evaluate(w, p, b, float(c), float(k))['net'], places=9)


if __name__ == '__main__':
    unittest.main()
