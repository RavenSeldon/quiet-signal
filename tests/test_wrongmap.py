"""QS-005 foundation tests: pre-run fixtures, structure, and a rational oracle."""
import unittest
from fractions import Fraction as F
from itertools import product

from quiet_signal import wrongmap as M

C = 0.25
COSTS = (0, .1, .25, .5)


def ev(world, policy, budget, cost=C):
    return M.evaluate(M.WORLDS[world], policy, budget, cost)


class Fixtures(unittest.TestCase):
    """Hand-derived values written in docs/QS005_SPECIFICATION.md before any run."""

    def test_m1_accurate_map(self):
        r = ev('accurate', 'believer', 1)
        self.assertAlmostEqual(r['net'], 6.15, places=9)
        self.assertAlmostEqual(r['believed'], 6.15, places=9)
        r = ev('accurate', 'humble', 1)
        self.assertAlmostEqual(r['net'], 6.15, places=9)
        self.assertAlmostEqual(r['believed'], 2.95, places=9)

    def test_m2_overconfident_instrument(self):
        r = ev('overconfident', 'believer', 1)
        self.assertAlmostEqual(r['net'], 2.15, places=9)
        self.assertAlmostEqual(r['believed'], 6.95, places=9)
        self.assertAlmostEqual(r['self_deception'], 4.80, places=9)
        self.assertAlmostEqual(r['map_cost'], 2.40, places=9)
        self.assertAlmostEqual(ev('overconfident', 'oracle', 1)['net'], 4.55, places=9)

    def test_m3_echo(self):
        r = ev('echo', 'believer', 2)
        self.assertAlmostEqual(r['net'], 4.364, places=9)
        self.assertAlmostEqual(r['believed'], 4.94, places=9)
        self.assertAlmostEqual(ev('echo', 'oracle', 2)['net'], 4.55, places=9)

    def test_m4_timid_map(self):
        for p in ('believer', 'humble'):
            r = ev('timid', p, 1)
            self.assertAlmostEqual(r['net'], 2.0, places=9)
            self.assertAlmostEqual(r['believed'], 2.0, places=9)
        self.assertAlmostEqual(ev('timid', 'oracle', 1)['net'], 6.15, places=9)

    def test_m5_no_budget(self):
        for name in M.WORLDS:
            self.assertAlmostEqual(ev(name, 'none', 0)['net'], 2.0, places=12)


class SearchedCounterexample(unittest.TestCase):
    def test_the_confident_chorus(self):
        """Found after the run: the largest win in the grid for holding the map loosely."""
        w = M.SEARCHED['chorus']
        gap = M.evaluate(w, 'humble', 2, .1)['net'] - M.evaluate(w, 'believer', 2, .1)['net']
        self.assertAlmostEqual(gap, 2.883, places=3)


class Structure(unittest.TestCase):
    def test_reference_bounds_every_peer(self):
        for w in M.WORLDS.values():
            for lam, b, c in product((0, .5, 1), range(4), COSTS):
                x = M.at(w, lam)
                ref = M.evaluate(x, 'oracle', b, c)['net']
                for p in M.POLICIES:
                    self.assertLessEqual(M.evaluate(x, p, b, c)['net'], ref + 1e-9)

    def test_a_true_map_deceives_no_one(self):
        """At lam = 0 the map is the world: Trusts its map is optimal and believes exactly what it earns."""
        for w in M.WORLDS.values():
            x = M.at(w, 0)
            for b, c in product(range(4), COSTS):
                r = M.evaluate(x, 'believer', b, c)
                self.assertAlmostEqual(r['self_deception'], 0, places=9)
                self.assertAlmostEqual(r['map_cost'], 0, places=9)

    def test_true_atoms_are_a_distribution(self):
        for w in M.WORLDS.values():
            for lam in (0, .3, 1):
                self.assertAlmostEqual(sum(a[0] for a in M.true_atoms(M.at(w, lam))), 1, places=12)


class RationalOracle(unittest.TestCase):
    """Fractions over the true joint mass (echo included): the optimum, and each policy re-scored."""

    TRUE = {'accurate': ('1/2', ('9/10', '4/5', '7/10'), '0'), 'overconfident': ('1/2', ('13/20', '4/5', '7/10'), '0'),
            'echo': ('1/2', ('4/5', '4/5', '7/10'), '9/10'), 'timid': ('1/2', ('9/10', '17/20', '4/5'), '0')}

    def atoms(self, name):
        p, q, e = self.TRUE[name]
        p, q, e = F(p), tuple(F(x) for x in q), F(e)
        out = {}
        for h, r1, r2, r3, echoed in product((0, 1), repeat=5):
            m = (p if h else 1 - p) * (q[0] if r1 == h else 1 - q[0]) * (q[2] if r3 == h else 1 - q[2])
            m *= e * (r2 == r1) if echoed else (1 - e) * (q[1] if r2 == h else 1 - q[1])
            if m:
                out[(h, (r1, r2, r3))] = out.get((h, (r1, r2, r3)), 0) + m
        return [(m, h, rs) for (h, rs), m in sorted(out.items())]

    def best(self, atoms, hist, left, cost):
        mass = sum(m for m, *_ in atoms)
        hz = sum(m for m, h, _ in atoms if h)
        value = max(2 * mass, 8 * (mass - 2 * hz), 8 * (2 * hz - mass))
        if left:
            seen = {i for i, _ in hist}
            for i in range(3):
                if i not in seen:
                    v = -cost * mass + sum(self.best([a for a in atoms if a[2][i] == r], hist + ((i, r),), left - 1, cost)
                                           for r in (0, 1))
                    value = max(value, v)
        return value

    def test_true_optimum(self):
        for name, w in M.WORLDS.items():
            atoms = self.atoms(name)
            for b, c in product(range(4), (F(0), F(1, 4), F(1, 2))):
                self.assertAlmostEqual(float(self.best(atoms, (), b, c)), M.evaluate(w, 'oracle', b, float(c))['net'], places=9)

    def test_policy_accounting_in_fractions(self):
        for name, w in M.WORLDS.items():
            fr = self.atoms(name)
            self.assertEqual([(h, rs) for _, h, rs in fr], [(h, rs) for _, h, rs in M.true_atoms(w)])
            for b, p in product(range(4), M.POLICIES):
                total = F(0)
                for (m, h, rs), atom in zip(fr, M.true_atoms(w)):
                    for weight, e in M.episodes(w, p, b, C, atom):
                        gross = 2 if e['action'] == 0 else (8 if e['action'] - 1 == h else -8)
                        total += m * F(weight).limit_denominator(1000) * (gross - F(1, 4) * len(e['trace']))
                self.assertAlmostEqual(float(total), M.evaluate(w, p, b, C)['net'], places=9)


if __name__ == '__main__':
    unittest.main()
