/* QS-003 model for the browser: a line-for-line port of quiet_signal/thought.py.
   scripts/check_rooms_export.cjs compares it with the Python results on every base row.
   No DOM access here, so Node can load it for that check. */
(function (root) {
  'use strict';
  const EPS = 1e-12, RESERVE = 2, WIN = 8, LOSE = -8, UNSURE_BITS = 0.9;
  const POLICIES = ['none', 'think1', 'think2', 'think3', 'unsure'];
  const NAMES = {none: 'No thought', think1: 'Think 1 step', think2: 'Think 2 steps',
    think3: 'Think 3 steps (exhaustive)', unsure: 'Think when unsure', free: 'Free thought (reference)'};
  const DEPTH = {none: 0, think1: 1, think2: 2, think3: 3};
  const SENSORS = ['Scout', 'Survey', 'Third look'];
  const KAPPAS = [0, 0.005, 0.01, 0.02, 0.05];
  const STATES = [];
  for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) STATES.push([a, b, c]);
  const world = (name, target, sources, reliability) => ({name, target, sources, reliability});
  const WORLDS = {
    plain: world('plain', 'x0', [0, 0, 0], [.9, .8, .7]),
    pair: world('pair', 'pair', [0, 1, 2], [.9, .9, .98]),
    lock: world('lock', 'lock', [0, 1, 2], [.9, .9, .9]),
    idle: world('idle', 'x0', [1, 2, 0], [.98, .9, .6]),
  };
  const target = (w, x) => (w.target === 'x0' ? x[0] : w.target === 'pair' ? x[0] ^ x[1] : x[0] ^ x[1] ^ x[2]);
  const like = (w, i, r, x) => (r === x[w.sources[i]] ? w.reliability[i] : 1 - w.reliability[i]);
  const wkey = w => `${w.name}|${w.target}|${w.sources}|${w.reliability}`;

  const beliefs = new Map();
  function belief(w, obs) {
    const key = wkey(w) + JSON.stringify(obs);
    if (beliefs.has(key)) return beliefs.get(key);
    const m = STATES.map(x => obs.reduce((acc, [i, r]) => acc * like(w, i, r, x), 1 / 8));
    const total = m.reduce((a, b) => a + b, 0);
    if (total <= 0) throw new Error('impossible history');
    const out = m.map(v => v / total); beliefs.set(key, out); return out;
  }
  const targetBelief = (w, obs) => belief(w, obs).reduce((s, m, k) => s + (target(w, STATES[k]) ? m : 0), 0);
  const values = t => [RESERVE, WIN * (1 - 2 * t), WIN * (2 * t - 1)];
  function decide(w, obs) {
    const v = values(targetBelief(w, obs)), top = Math.max(...v);
    const a = v.findIndex(x => x >= top - EPS); return [a, v[a]];
  }
  const payoff = (w, a, x) => (a === 0 ? RESERVE : a - 1 === target(w, x) ? WIN : LOSE);
  const entropy = t => -[t, 1 - t].filter(p => p > 0).reduce((s, p) => s + p * Math.log2(p), 0);
  const unqueried = obs => [0, 1, 2].filter(i => !obs.some(([k]) => k === i));
  function branches(w, obs, i) {
    const b = belief(w, obs);
    const p1 = b.reduce((s, m, k) => s + m * like(w, i, 1, STATES[k]), 0);
    return [[p1, [...obs, [i, 1]]], [1 - p1, [...obs, [i, 0]]]].filter(([pr]) => pr > 0);
  }

  const plans = new Map();
  function plan(w, obs, depth, left, cost) {
    const key = wkey(w) + JSON.stringify([obs, depth, left, cost]);
    if (plans.has(key)) return plans.get(key);
    let best = decide(w, obs)[1], action = null, nodes = 0;
    if (depth !== 0 && left !== 0) {
      for (const i of unqueried(obs)) {
        let v = -cost;
        for (const [pr, nxt] of branches(w, obs, i)) {
          const [cv, , cn] = plan(w, nxt, depth - 1, left - 1, cost);
          v += pr * cv; nodes += 1 + cn;
        }
        if (v > best + EPS) { best = v; action = i; }
      }
    }
    const out = [best, action, depth === 0 || left === 0 ? 0 : nodes]; plans.set(key, out); return out;
  }

  function step(w, policy, obs, budget, cost, covering) {
    const left = budget - obs.length;
    if (policy === 'free' || covering) return [plan(w, obs, left, left, cost)[1], 0, true];
    if (policy === 'none' || left === 0) return [null, 0, false];
    if (policy in DEPTH) {
      const d = Math.min(DEPTH[policy], left), [, a, n] = plan(w, obs, d, left, cost);
      return [a, n, d === left];
    }
    if (policy === 'unsure') {
      let d = 1, paid = 0;
      const unsure = entropy(targetBelief(w, obs)) >= UNSURE_BITS - EPS;
      for (;;) {
        const [, a, n] = plan(w, obs, d, left, cost); paid += n;
        if (a !== null || d >= left || !unsure) return [a, paid, d === left];
        d += 1;
      }
    }
    throw new Error(policy);
  }

  function atoms(w) {
    const out = [];
    for (const x of STATES) for (const r0 of [0, 1]) for (const r1 of [0, 1]) for (const r2 of [0, 1]) {
      const rs = [r0, r1, r2];
      let pr = 1 / 8; rs.forEach((r, i) => { pr *= like(w, i, r, x); });
      if (pr > 0) out.push([pr, x, rs]);
    }
    return out;
  }

  function episode(w, policy, budget, cost, kappa, atom) {
    const [, x, rs] = atom;
    let obs = [], covering = false, nodes = 0;
    const thinking = [];
    for (;;) {
      const [i, n, cov] = step(w, policy, obs, budget, cost, covering);
      covering = cov; nodes += n; thinking.push(n);
      if (i === null) break;
      obs = [...obs, [i, rs[i]]];
    }
    const action = decide(w, obs)[0], gross = payoff(w, action, x);
    const charged = policy === 'free' ? 0 : kappa * nodes;
    return {trace: obs.map(([k]) => k), readings: obs, thinking, nodes, action, gross, target: target(w, x), bits: x,
      readingCost: cost * obs.length, thoughtCost: charged, wrong: action !== 0 && action - 1 !== target(w, x),
      utility: gross - cost * obs.length - charged};
  }

  const evals = new Map();
  function evaluate(w, policy, budget, cost, kappa) {
    const key = wkey(w) + JSON.stringify([policy, budget, cost, kappa]);
    if (evals.has(key)) return evals.get(key);
    const a = {net: 0, gross: 0, reading_cost: 0, thought_cost: 0, nodes: 0, readings: 0, wrong: 0};
    for (const atom of atoms(w)) {
      const e = episode(w, policy, budget, cost, kappa, atom), m = atom[0];
      a.net += m * e.utility; a.gross += m * e.gross; a.reading_cost += m * e.readingCost;
      a.thought_cost += m * e.thoughtCost; a.nodes += m * e.nodes; a.readings += m * e.trace.length; a.wrong += m * e.wrong;
    }
    evals.set(key, a); return a;
  }

  function mulberry32(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function draw(w, seed) {
    const u = mulberry32(seed), x = [0, 1, 2].map(() => (u() < .5 ? 1 : 0));
    const rs = [0, 1, 2].map(i => (u() < w.reliability[i] ? x[w.sources[i]] : 1 - x[w.sources[i]]));
    return [1, x, rs];
  }

  root.QS3 = {POLICIES, NAMES, SENSORS, WORLDS, KAPPAS, evaluate, episode, atoms, draw, plan, decide, target, targetBelief};
})(globalThis);
