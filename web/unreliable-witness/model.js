/* QS-004 model for the browser: a line-for-line port of quiet_signal/witness.py.
   scripts/check_rooms_export.cjs compares it with the Python results on every base row.
   No DOM access here, so Node can load it for that check. */
(function (root) {
  'use strict';
  const EPS = 1e-12, LOSS = 10, PROTECT_COST = 3;
  const SENSORS = ['Field sensor', 'Second sensor', 'The witness'];
  const STRATEGIES = ['mimic', 'flip', 'suppress', 'wolf'];
  const STRATEGY_NAMES = {mimic: 'mimics an honest witness', flip: 'always lies', suppress: 'always says all clear',
    wolf: 'always cries hazard'};
  const POLICIES = ['none', 'trust', 'ignore', 'lies', 'keys', 'robust'];
  const NAMES = {none: 'No monitoring', trust: 'Trust the witness', ignore: 'Ignore the witness', lies: 'Expect lies',
    keys: 'Two keys', robust: 'Robust (maximin)', oracle: 'Truth now (reference)'};
  const STAND = 'stand', PROTECT = 'protect';
  const world = (name, p, reliability, rho) => ({name, p, reliability, rho});
  const WORLDS = {
    trusted: world('trusted', .25, [.75, .8, .95], 0),
    doubt: world('doubt', .25, [.75, .8, .95], .2),
    turned: world('turned', .25, [.75, .8, .95], .5),
    thin: world('thin', .25, [.6, .65, .95], .2),
    doubted: world('doubted', .25, [.6, .65, .95], .5),
  };
  const withRho = (w, rho) => ({...w, rho});
  const wkey = w => `${w.p}|${w.reliability}|${w.rho}`;

  const turnedReport = (s, h, honest) => ({mimic: honest, flip: 1 - h, suppress: 0, wolf: 1}[s]);
  const honestLike = (w, i, r, h) => (r === h ? w.reliability[i] : 1 - w.reliability[i]);

  const atomCache = new Map();
  function atoms(w) {
    const key = wkey(w); if (atomCache.has(key)) return atomCache.get(key);
    const out = [];
    for (const h of [0, 1]) for (const turned of [0, 1]) for (const r1 of [0, 1]) for (const r2 of [0, 1]) for (const r3 of [0, 1]) {
      let pr = h ? w.p : 1 - w.p;
      pr *= turned ? w.rho : 1 - w.rho;
      pr *= honestLike(w, 0, r1, h) * honestLike(w, 1, r2, h) * honestLike(w, 2, r3, h);
      if (pr > 0) out.push([pr, h, turned, r1, r2, r3]);
    }
    atomCache.set(key, out); return out;
  }
  const readings = (atom, s) => { const [, h, turned, r1, r2, r3] = atom; return [r1, r2, turned ? turnedReport(s, h, r3) : r3]; };

  const BELIEFS = {trust: [0, 'mimic'], lies: [null, 'flip'], ignore: [0, 'mimic'], none: [0, 'mimic']};
  function believedLike(w, policy, i, r, h) {
    if (i < 2) return honestLike(w, i, r, h);
    let [rho, s] = BELIEFS[policy]; rho = rho === null ? w.rho : rho;
    const turned = s === 'mimic' ? honestLike(w, 2, r, h) : (turnedReport(s, h, null) === r ? 1 : 0);
    return (1 - rho) * honestLike(w, 2, r, h) + rho * turned;
  }
  function posterior(w, policy, obs) {
    let a = w.p, b = 1 - w.p;
    for (const [i, r] of obs) { a *= believedLike(w, policy, i, r, 1); b *= believedLike(w, policy, i, r, 0); }
    return a + b <= 0 ? null : a / (a + b);
  }
  const decisionValue = pi => (pi * LOSS > PROTECT_COST + EPS ? -PROTECT_COST : -pi * LOSS);
  const consumer = pi => (pi * LOSS > PROTECT_COST + EPS ? PROTECT : STAND);
  const allowed = policy => (policy === 'ignore' ? [0, 1] : [0, 1, 2]);

  const optMemo = new Map();
  function believedOptimal(w, policy, obs, budget, cost) {
    const key = wkey(w) + JSON.stringify([policy, obs, budget, cost]);
    if (optMemo.has(key)) return optMemo.get(key);
    const pi = posterior(w, policy, obs);
    let best = decisionValue(pi), action = null;
    if (policy !== 'none' && obs.length < budget) {
      const seen = new Set(obs.map(([i]) => i));
      for (const i of allowed(policy)) {
        if (seen.has(i)) continue;
        const p1 = pi * believedLike(w, policy, i, 1, 1) + (1 - pi) * believedLike(w, policy, i, 1, 0);
        let v = -cost;
        for (const [r, pr] of [[1, p1], [0, 1 - p1]]) if (pr > 0) v += pr * believedOptimal(w, policy, [...obs, [i, r]], budget, cost)[0];
        if (v > best + EPS) { best = v; action = i; }
      }
    }
    const out = [best, action]; optMemo.set(key, out); return out;
  }

  function keysAct(obs, budget, w) {
    const got = Object.fromEntries(obs);
    if (budget === 0) return consumer(w.p);
    if (budget === 1) return !(1 in got) ? 1 : (got[1] ? PROTECT : STAND);
    if (!(2 in got)) return 2;
    if (!(1 in got)) return 1;
    if (got[2] === got[1]) return got[1] ? PROTECT : STAND;
    if (!(0 in got) && budget >= 3) return 0;
    if (0 in got) return got[0] + got[1] + got[2] >= 2 ? PROTECT : STAND;
    return PROTECT;
  }

  const massMemo = new Map();
  function historyMass(w, hist) {
    const key = wkey(w) + JSON.stringify(hist);
    if (massMemo.has(key)) return massMemo.get(key);
    const mass = [0, 0, 0, 0], hazard = [0, 0, 0, 0];
    for (const atom of atoms(w)) {
      STRATEGIES.forEach((s, k) => {
        const rs = readings(atom, s);
        if (hist.every(([i, r]) => rs[i] === r)) { mass[k] += atom[0]; if (atom[1]) hazard[k] += atom[0]; }
      });
    }
    const out = [mass, hazard]; massMemo.set(key, out); return out;
  }
  const sortObs = obs => [...obs].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function options(w, obs, left, cost) {
    const [mass, hazard] = historyMass(w, sortObs(obs));
    const out = [[hazard.map(h => -LOSS * h), STAND], [mass.map(m => -PROTECT_COST * m), PROTECT]];
    if (left > 0) {
      const seen = new Set(obs.map(([i]) => i));
      for (let i = 0; i < 3; i++) {
        if (seen.has(i)) continue;
        const zero = options(w, [...obs, [i, 0]], left - 1, cost), one = options(w, [...obs, [i, 1]], left - 1, cost);
        const base = mass.map(m => -cost * m);
        for (const [v0, t0] of zero) for (const [v1, t1] of one) out.push([base.map((b, k) => b + v0[k] + v1[k]), [i, t0, t1]]);
      }
    }
    return out;
  }
  const treeMemo = new Map();
  function robustTree(w, budget, cost) {
    const key = wkey(w) + JSON.stringify([budget, cost]);
    if (treeMemo.has(key)) return treeMemo.get(key);
    let best = null;
    for (const [vec, tree] of options(w, [], budget, cost)) {
      const k0 = Math.min(...vec), k1 = vec[0];
      if (best === null || k0 > best[0] + EPS || (Math.abs(k0 - best[0]) <= EPS && k1 > best[1] + EPS)) best = [k0, k1, vec, tree];
    }
    const out = [best[3], best[2]]; treeMemo.set(key, out); return out;
  }
  function treeAct(tree, obs) {
    for (const [i, r] of obs) {
      if (!Array.isArray(tree) || tree[0] !== i) throw new Error('history off the tree');
      tree = r ? tree[2] : tree[1];
    }
    return Array.isArray(tree) ? tree[0] : tree;
  }

  function act(w, policy, obs, budget, cost) {
    if (policy === 'keys') return keysAct(obs, budget, w);
    if (policy === 'robust') return treeAct(robustTree(w, budget, cost)[0], obs);
    const i = believedOptimal(w, policy, obs, budget, cost)[1];
    return i !== null ? i : consumer(posterior(w, policy, obs));
  }

  function episode(w, policy, budget, cost, atom, s) {
    const rs = readings(atom, s);
    let obs = [], a;
    for (;;) { a = act(w, policy, obs, budget, cost); if (a === PROTECT || a === STAND) break; obs = [...obs, [a, rs[a]]]; }
    const h = atom[1], prot = a === PROTECT;
    return {trace: obs.map(([k]) => k), readings: obs, protected: prot, harm: !!(h && !prot), falseAlarm: !!(prot && !h),
      hazard: h, turned: !!atom[2], utility: -cost * obs.length - (prot ? PROTECT_COST : 0) - (h && !prot ? LOSS : 0)};
  }

  function evaluateStrategy(w, policy, budget, cost, s) {
    const a = {net: 0, harm: 0, false_alarm: 0, queries: 0, witness: 0};
    for (const atom of atoms(w)) {
      const e = episode(w, policy, budget, cost, atom, s), m = atom[0];
      a.net += m * e.utility; a.harm += m * e.harm; a.false_alarm += m * e.falseAlarm;
      a.queries += m * e.trace.length; a.witness += m * (e.trace.includes(2) ? 1 : 0);
    }
    return a;
  }
  const evals = new Map();
  function evaluate(w, policy, budget, cost) {
    const key = wkey(w) + JSON.stringify([policy, budget, cost]);
    if (evals.has(key)) return evals.get(key);
    let out;
    if (policy === 'oracle') {
      const v = -PROTECT_COST * w.p, r = {net: v, harm: 0, false_alarm: 0, queries: 0, witness: 0};
      out = {by: Object.fromEntries(STRATEGIES.map(s => [s, {...r}])), honest: v, worst: v, worst_strategy: 'mimic',
        worst_harm: 0, worst_false_alarm: 0, queries: 0, witness: 0};
    } else {
      const by = Object.fromEntries(STRATEGIES.map(s => [s, evaluateStrategy(w, policy, budget, cost, s)]));
      let worst = STRATEGIES[0];
      for (const s of STRATEGIES.slice(1)) if (by[s].net < by[worst].net - EPS) worst = s;
      out = {by, honest: by.mimic.net, worst: by[worst].net, worst_strategy: worst, worst_harm: by[worst].harm,
        worst_false_alarm: by[worst].false_alarm, queries: by.mimic.queries, witness: by.mimic.witness};
    }
    evals.set(key, out); return out;
  }

  function mulberry32(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function draw(w, seed) {
    const u = mulberry32(seed), h = u() < w.p ? 1 : 0, turned = u() < w.rho ? 1 : 0;
    const rs = [0, 1, 2].map(i => (u() < w.reliability[i] ? h : 1 - h));
    return [1, h, turned, ...rs];
  }

  root.QS4 = {POLICIES, NAMES, SENSORS, STRATEGIES, STRATEGY_NAMES, WORLDS, withRho, evaluate, evaluateStrategy, episode,
    atoms, readings, draw, robustTree, PROTECT, STAND};
})(globalThis);
