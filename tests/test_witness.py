"""QS-004 foundation tests: pre-run fixtures, game structure, and a rational maximin oracle."""
import unittest
from fractions import Fraction as F
from itertools import product

from quiet_signal import witness as W

C = 0.1
COSTS = (0, .1, .5)


def by(world, policy, budget, cost=C):
    return W.evaluate(W.WORLDS[world], policy, budget, cost)


class Fixtures(unittest.TestCase):
    """Hand-derived values written in docs/QS004_SPECIFICATION.md before any run."""

    def test_w1_no_budget(self):
        for name in W.WORLDS:
            for p in W.POLICIES:
                self.assertAlmostEqual(by(name, p, 0)['worst'], -2.5, places=9)

    def test_w2_trust_is_exploitable(self):
        r = by('doubt', 'trust', 1)
        for s, v in (('mimic', -1.05), ('flip', -1.81), ('suppress', -1.36), ('wolf', -1.46)):
            self.assertAlmostEqual(r['by'][s]['net'], v, places=9)
        self.assertAlmostEqual(r['worst'], -1.81, places=9)
        self.assertEqual(r['worst_strategy'], 'flip')

    def test_w3_one_packet_of_doubt(self):
        for p in ('ignore', 'lies', 'keys', 'robust'):
            r = by('doubt', p, 1)
            for s in W.STRATEGIES:
                self.assertAlmostEqual(r['by'][s]['net'], -1.65, places=9)

    def test_w4_trusted_witness(self):
        for p in ('trust', 'lies', 'robust'):
            self.assertAlmostEqual(by('trusted', p, 1)['worst'], -1.05, places=9)
        self.assertAlmostEqual(by('trusted', 'ignore', 1)['worst'], -1.65, places=9)

    def test_w5_reference(self):
        self.assertAlmostEqual(by('doubt', 'oracle', 3)['worst'], -0.75, places=12)


class SearchedCounterexample(unittest.TestCase):
    def test_the_honest_witness_doubted(self):
        """Found after the run: expecting a liar, an honest report reads as weak evidence the other way."""
        w = W.SEARCHED['doubted']
        lies, robust = W.evaluate(w, 'lies', 3, 0), W.evaluate(w, 'robust', 3, 0)
        self.assertEqual(lies['worst_strategy'], 'mimic')
        self.assertLess(lies['worst'], W.evaluate(w, 'none', 3, 0)['worst'])
        self.assertAlmostEqual(robust['worst'] - lies['worst'], 0.4261, places=4)


class Structure(unittest.TestCase):
    def test_robust_maximises_the_worst_case(self):
        for w in W.WORLDS.values():
            for b, c in product(range(4), COSTS):
                best = W.evaluate(w, 'robust', b, c)['worst']
                for p in W.POLICIES:
                    self.assertLessEqual(W.evaluate(w, p, b, c)['worst'], best + 1e-9, (w.name, b, c, p))

    def test_a_trusted_witness_makes_strategy_irrelevant(self):
        w = W.WORLDS['trusted']
        for b, c, p in product(range(4), COSTS, W.POLICIES):
            r = W.evaluate(w, p, b, c)
            self.assertAlmostEqual(r['worst'], r['honest'], places=12)

    def test_ignore_never_reads_the_witness(self):
        for w in W.WORLDS.values():
            for b in range(4):
                self.assertEqual(W.evaluate(w, 'ignore', b, C)['witness'], 0)

    def test_budget(self):
        for w in W.WORLDS.values():
            for b, p, s in product(range(4), W.POLICIES, W.STRATEGIES):
                for atom in W.atoms(w):
                    e = W.episode(w, p, b, C, atom, s)
                    self.assertLessEqual(len(e['trace']), b)
                    self.assertEqual(len(set(e['trace'])), len(e['trace']))


class RationalOracle(unittest.TestCase):
    """Unnormalised joint mass in fractions; maximin over every deterministic tree, recomputed."""

    P = F(1, 4)
    Q = {'trusted': (F(3, 4), F(4, 5), F(19, 20)), 'doubt': (F(3, 4), F(4, 5), F(19, 20)),
         'turned': (F(3, 4), F(4, 5), F(19, 20)), 'thin': (F(3, 5), F(13, 20), F(19, 20))}
    RHO = {'trusted': F(0), 'doubt': F(1, 5), 'turned': F(1, 2), 'thin': F(1, 5)}

    def reports(self, name, s):
        """[(mass, H, readings)] under strategy s."""
        q, rho, out = self.Q[name], self.RHO[name], []
        for h, turned, r1, r2, r3 in product((0, 1), repeat=5):
            m = (self.P if h else 1 - self.P) * (rho if turned else 1 - rho)
            for qi, r in zip(q, (r1, r2, r3)):
                m *= qi if r == h else 1 - qi
            w = r3 if not turned or s == 'mimic' else {'flip': 1 - h, 'suppress': 0, 'wolf': 1}[s]
            if m:
                out.append((m, h, (r1, r2, w)))
        return out

    def trees(self, sets, hist, left, cost):
        """Every tree's vector of values (one per strategy), via fraction subsets."""
        mass = [sum(m for m, *_ in a) for a in sets]
        hz = [sum(m for m, h, _ in a if h) for a in sets]
        out = [tuple(-10 * x for x in hz), tuple(-3 * x for x in mass)]
        if left:
            seen = {i for i, _ in hist}
            for i in range(3):
                if i in seen:
                    continue
                kids = [self.trees([[x for x in a if x[2][i] == r] for a in sets], hist + ((i, r),), left - 1, cost)
                        for r in (0, 1)]
                for v0 in kids[0]:
                    for v1 in kids[1]:
                        out.append(tuple(-cost * m + x + y for m, x, y in zip(mass, v0, v1)))
        return out

    def test_robust_value_matches_rational_maximin(self):
        for name, w in W.WORLDS.items():
            sets = [self.reports(name, s) for s in W.STRATEGIES]
            for b, c in product(range(4), (F(0), F(1, 10), F(1, 2))):
                exact = max(min(v) for v in self.trees(sets, (), b, c))
                self.assertAlmostEqual(float(exact), W.evaluate(w, 'robust', b, float(c))['worst'], places=9)

    def test_policy_accounting_in_fractions(self):
        for name, w in W.WORLDS.items():
            for b, p, s in product(range(4), W.POLICIES, W.STRATEGIES):
                total = F(0)
                for (m, h, rs), atom in zip(self._ordered(name, s), W.atoms(w)):
                    e = W.episode(w, p, b, C, atom, s)
                    self.assertEqual(W.readings(atom, s), rs)
                    total += m * (-F(1, 10) * len(e['trace']) - (3 if e['protected'] else 0)
                                  - (10 if h and not e['protected'] else 0))
                self.assertAlmostEqual(float(total), W.evaluate_strategy(w, p, b, C, s)['net'], places=9)

    def _ordered(self, name, s):
        """The same atoms as witness.atoms, in its order."""
        q, rho, out = self.Q[name], self.RHO[name], []
        for h, turned, r1, r2, r3 in product((0, 1), repeat=5):
            m = (self.P if h else 1 - self.P) * (rho if turned else 1 - rho)
            for qi, r in zip(q, (r1, r2, r3)):
                m *= qi if r == h else 1 - qi
            if m:
                w = r3 if not turned or s == 'mimic' else {'flip': 1 - h, 'suppress': 0, 'wolf': 1}[s]
                out.append((m, h, (r1, r2, w)))
        return out


if __name__ == '__main__':
    unittest.main()
