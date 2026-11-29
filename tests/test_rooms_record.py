"""QS-003 to QS-005 record: numbers quoted on the pages must come from the generated results."""
import csv
import json
import unittest
from pathlib import Path

from quiet_signal import benchmark_rooms as B, thought as T, witness as W, wrongmap as M

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    with open(ROOT / f'results/{name}_sensitivity.csv') as f:
        grid = list(csv.DictReader(f))
    return grid, json.loads((ROOT / f'results/{name}_summary.json').read_text())


def page(slug):
    return (ROOT / f'web/{slug}/index.html').read_text()


def close(a, b):
    """Equal, with floats to 1e-12: Python 3.12 changed sum() to compensated summation."""
    if isinstance(a, dict):
        return isinstance(b, dict) and a.keys() == b.keys() and all(close(a[k], b[k]) for k in a)
    if isinstance(a, float) or isinstance(b, float):
        return abs(a - b) <= 1e-12
    return a == b


class Summaries(unittest.TestCase):
    def test_summaries_regenerate_from_their_grids(self):
        for name, summarise in (('qs003', B.qs003_summary), ('qs004', B.qs004_summary), ('qs005', B.qs005_summary)):
            grid, summary = load(name)
            self.assertTrue(close(json.loads(json.dumps(summarise(grid))), summary), name)


class Pages(unittest.TestCase):
    def assertQuotes(self, text, quotes):
        for q in quotes:
            self.assertIn(q, text, q)

    def test_price_of_thinking(self):
        _, s = load('qs003')
        k = s['by_kappa']
        c = s['best_fixed_depth_counts']
        self.assertFalse(s['some_fixed_depth_best_everywhere'])
        u = s['unsure_vs_best_fixed_depth']
        self.assertEqual(u['win'], 0)
        self.assertQuotes(page('price-of-thinking'), [
            f"Across {s['configurations']:,} configurations",
            f"No thought tied for best in {c['none']:,} configurations, Think 1 step in {c['think1']:,}, Think 2 steps in {c['think2']:,} and Think 3 steps in {c['think3']:,}",
            f"from {k['0']['mean_shallowest_best_depth']:.2f} to {k['0.05']['mean_shallowest_best_depth']:.2f}",
            f"only {s['think3_strictly_best_when_priced']} of {s['priced_configurations']:,} configurations",
            f"tied it in {u['tie']:,} configurations ({round(100 * u['tie'] / s['configurations'])}%) and lost in {u['lose']:,}, by up to {s['unsure_largest_regret']['regret']:.2f}",
            f"won {s['unsure_vs_think1']['win']} and lost {s['unsure_vs_think1']['lose']:,}",
        ])
        means = [k[x]['mean_shallowest_best_depth'] for x in ('0', '0.005', '0.01', '0.02', '0.05')]
        self.assertEqual(means, sorted(means, reverse=True))
        lock = T.WORLDS['lock']
        for v, kappa in (('+3.35', 0), ('+2.57', .01), ('+1.79', .02)):
            self.assertEqual(f"{T.evaluate(lock, 'think3', 3, .25, kappa)['net']:+.2f}", v)

    def test_unreliable_witness(self):
        _, s = load('qs004')
        r = s['robust_reads_witness']
        self.assertQuotes(page('unreliable-witness'), [
            f"Across {s['configurations']:,} configurations",
            f"{s['doubtful_configurations']} configurations carry some chance",
            f"Expect lies tied it in {s['lies_vs_robust_worst_case']['tie']} of the {s['doubtful_configurations']} and fell below in {s['lies_vs_robust_worst_case']['lose']}",
            f"Trust the witness fell below it in {s['trust_vs_robust_worst_case']['lose']}",
            f"robustness costs {s['price_of_robustness_if_honest']['mean']:.2f} on average (at most {s['price_of_robustness_if_honest']['largest']:.2f})",
            f"it tied in {s['keys_vs_robust_worst_case']['tie']} and lost in {s['keys_vs_robust_worst_case']['lose']}, by up to {s['keys_largest_gap']['gap']:.3f}",
            f"beat Trust the witness in {s['keys_vs_trust_worst_case']['win']} configurations, lost to it in {s['keys_vs_trust_worst_case']['lose']}",
            f"lost to simply ignoring the witness in {s['keys_vs_ignore_worst_case']['lose']}",
            f"only {r['1']}, {r['2']} and {r['3']} of the {s['doubtful_by_budget']['1']} doubtful configurations",
            f"({s['trust_worst_strategy']['flip']} and {s['lies_worst_strategy']['flip']} configurations)",
            f"the {s['lies_vs_robust_worst_case']['lose']} configurations where Expect lies fell below Robust",
        ])
        self.assertEqual(s['keys_vs_robust_worst_case']['win'], 0)
        self.assertEqual(s['lies_below_robust_worst_strategy']['mimic'], s['lies_vs_robust_worst_case']['lose'])
        self.assertEqual(s['trust_worst_strategy']['flip'], sum(s['trust_worst_strategy'].values()))
        w = W.SEARCHED['doubted']
        self.assertLess(W.evaluate(w, 'lies', 3, 0)['worst'], W.evaluate(w, 'none', 3, 0)['worst'])

    def test_wrong_map(self):
        _, s = load('qs005')
        k = s['by_kind']
        hb = s['humble_vs_believer']
        oc, ec, ti, pr = k['overconfident'], k['echo'], k['timid'], k['prior']
        self.assertQuotes(page('wrong-map'), [
            f"Across {s['configurations']:,} configurations",
            f"beat Trusts its map in {hb['win']:,} configurations, tied in {hb['tie']:,} and lost in {hb['lose']:,}",
            f"humility won {oc['humble_vs_believer']['win']}, tied {oc['humble_vs_believer']['tie']} and lost {oc['humble_vs_believer']['lose']}",
            f"it won {ec['humble_vs_believer']['win']} and lost {ec['humble_vs_believer']['lose']}",
            f"largest cost of a wrong map in the grid was {s['believer_largest_map_cost']['cost_of_map']:.2f}",
            f"all {oc['configurations']} overconfident configurations (by {oc['believer_mean_self_deception']:.2f} on average)",
            f"overconfident in {ec['believer_self_deception_positive']} of {ec['configurations']}",
            f"in {ti['believer_self_deception_negative']} of {ti['configurations']} timid ones (by {-ti['believer_mean_self_deception']:.2f} on average)",
            f"in {pr['believer_self_deception_positive']} of {pr['configurations']}",
        ])
        self.assertEqual(oc['believer_self_deception_positive'], oc['configurations'])
        self.assertEqual(ec['believer_self_deception_negative'], 0)
        for kind in ('accurate', 'timid'):
            self.assertEqual(k[kind]['humble_vs_believer']['win'], 0)

    def test_view_lessons_quote_the_model(self):
        """Numbers in the 'Try this' lines, recomputed."""
        pairs = [
            (T.evaluate(T.WORLDS['idle'], 'unsure', 3, .25, .01)['net'], '+0.86', 'price-of-thinking'),
            (T.evaluate(T.WORLDS['lock'], 'think3', 3, .25, .01)['net'], '+2.57', 'price-of-thinking'),
            (W.evaluate(W.WORLDS['turned'], 'trust', 3, .1)['worst'], '−2.95', 'unreliable-witness'),
            (M.evaluate(M.WORLDS['overconfident'], 'humble', 2, .25)['net'], '+3.92', 'wrong-map'),
            (M.evaluate(M.SEARCHED['chorus'], 'humble', 2, .1)['net'], '+5.42', 'wrong-map'),
            (M.evaluate(M.SEARCHED['chorus'], 'believer', 2, .1)['believed'], '+7.74', 'wrong-map'),
        ]
        for value, text, slug in pairs:
            self.assertEqual(f'{value:+.2f}'.replace('-', '−'), text)
            self.assertIn(text, (ROOT / f'web/{slug}/view.js').read_text())


if __name__ == '__main__':
    unittest.main()
