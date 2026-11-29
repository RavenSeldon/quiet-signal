/* QS-005 model for the browser: a line-for-line port of quiet_signal/wrongmap.py.
   scripts/check_rooms_export.cjs compares it with the Python results on every base row.
   No DOM access here, so Node can load it for that check. */
(function (root) {
  'use strict';
  const EPS = 1e-12, RESERVE = 2, WIN = 8, LOSE = -8;
  const SENSORS = ['Lantern', 'Compass', 'Bellwether'];
  const POLICIES = ['none', 'believer', 'myopic', 'humble', 'random'];
  const NAMES = {none: 'No monitoring', believer: 'Trusts its map', myopic: 'Myopic, on the map', humble: 'Holds it loosely',
    random: 'Random', oracle: 'Knows the true map (reference)'};
  const world = (name, p, q, echo, mapP, mapQ) => ({name, p, q, echo, mapP, mapQ});
  const WORLDS = {
    accurate: world('accurate', .5, [.9, .8, .7], 0, .5, [.9, .8, .7]),
    overconfident: world('overconfident', .5, [.65, .8, .7], 0, .5, [.95, .8, .7]),
    echo: world('echo', .5, [.8, .8, .7], .9, .5, [.8, .8, .7]),
    timid: world('timid', .5, [.9, .85, .8], 0, .5, [.6, .6, .6]),
    chorus: world('chorus', .5, [.65, .8, .95], .9, .5, [.85, .99, .99]),
  };
  function at(w, lam) {
    const mix = (a, b) => a + lam * (b - a);
    return {...w, echo: lam * w.echo, mapP: mix(w.p, w.mapP), mapQ: w.q.map((a, i) => mix(a, w.mapQ[i]))};
  }
  const heldMap = (w, policy) => (policy === 'humble'
    ? {p: .5 + (w.mapP - .5) / 2, q: w.mapQ.map(x => .5 + (x - .5) / 2)} : {p: w.mapP, q: w.mapQ});
  const like = (m, i, r, h) => (r === h ? m.q[i] : 1 - m.q[i]);
  function posterior(m, obs) {
    let a = m.p, b = 1 - m.p;
    for (const [i, r] of obs) { a *= like(m, i, r, 1); b *= like(m, i, r, 0); }
    return a + b <= 0 ? null : a / (a + b);
  }
  const values = pi => [RESERVE, WIN * (1 - 2 * pi), WIN * (2 * pi - 1)];
  function decidePi(pi) { const v = values(pi), top = Math.max(...v), a = v.findIndex(x => x >= top - EPS); return [a, v[a]]; }
  const payoff = (a, h) => (a === 0 ? RESERVE : a - 1 === h ? WIN : LOSE);
  const unqueried = obs => [0, 1, 2].filter(i => !obs.some(([k]) => k === i));
  function branches(m, obs, i) {
    const pi = posterior(m, obs), p1 = pi * m.q[i] + (1 - pi) * (1 - m.q[i]);
    return [[p1, [...obs, [i, 1]]], [1 - p1, [...obs, [i, 0]]]].filter(([pr]) => pr > 0);
  }
  const mkey = m => `${m.p}|${m.q}`, wkey = w => `${w.p}|${w.q}|${w.echo}|${w.mapP}|${w.mapQ}`;
  const optMemo = new Map();
  function mapOptimal(m, obs, budget, cost) {
    const key = mkey(m) + JSON.stringify([obs, budget, cost]);
    if (optMemo.has(key)) return optMemo.get(key);
    let best = decidePi(posterior(m, obs))[1], action = null;
    if (obs.length < budget) for (const i of unqueried(obs)) {
      const v = -cost + branches(m, obs, i).reduce((s, [pr, n]) => s + pr * mapOptimal(m, n, budget, cost)[0], 0);
      if (v > best + EPS) { best = v; action = i; }
    }
    const out = [best, action]; optMemo.set(key, out); return out;
  }
  function plans(w, policy, obs, budget, cost) {
    const m = heldMap(w, policy), options = obs.length < budget ? unqueried(obs) : [];
    if (policy === 'none' || !options.length) return [[1, null]];
    if (policy === 'random') return options.map(i => [1 / options.length, i]);
    if (policy === 'believer' || policy === 'humble') return [[1, mapOptimal(m, obs, budget, cost)[1]]];
    if (policy === 'myopic') {
      const now = decidePi(posterior(m, obs))[1];
      const gains = options.map(i => branches(m, obs, i).reduce((s, [pr, n]) => s + pr * decidePi(posterior(m, n))[1], 0) - now - cost);
      const best = Math.max(...gains);
      return [[1, best > EPS ? options[gains.indexOf(best)] : null]];
    }
    throw new Error(policy);
  }
  function trueAtoms(w) {
    const acc = new Map();
    for (const h of [0, 1]) for (const r1 of [0, 1]) for (const r2 of [0, 1]) for (const r3 of [0, 1]) for (const echoed of [0, 1]) {
      let pr = h ? w.p : 1 - w.p;
      pr *= r1 === h ? w.q[0] : 1 - w.q[0];
      pr *= r3 === h ? w.q[2] : 1 - w.q[2];
      if (echoed) pr *= w.echo * (r2 === r1 ? 1 : 0);
      else pr *= (1 - w.echo) * (r2 === h ? w.q[1] : 1 - w.q[1]);
      if (pr > 0) { const k = `${h}${r1}${r2}${r3}`; acc.set(k, (acc.get(k) || 0) + pr); }
    }
    return [...acc.keys()].sort().map(k => [acc.get(k), +k[0], [+k[1], +k[2], +k[3]]]);
  }
  function mapAtoms(m) {
    const out = [];
    for (const h of [0, 1]) for (const r1 of [0, 1]) for (const r2 of [0, 1]) for (const r3 of [0, 1]) {
      const rs = [r1, r2, r3];
      let pr = h ? m.p : 1 - m.p; rs.forEach((r, i) => { pr *= like(m, i, r, h); });
      if (pr > 0) out.push([pr, h, rs]);
    }
    return out;
  }
  function episodes(w, policy, budget, cost, atom) {
    const [, h, rs] = atom, m = heldMap(w, policy), out = [];
    (function walk(obs, weight) {
      for (const [wt, i] of plans(w, policy, obs, budget, cost)) {
        if (i === null) {
          const a = decidePi(posterior(m, obs))[0];
          out.push([weight * wt, {trace: obs.map(([k]) => k), readings: obs, action: a, hazard: h, wrong: a !== 0 && a - 1 !== h,
            belief: posterior(m, obs), utility: payoff(a, h) - cost * obs.length}]);
        } else walk([...obs, [i, rs[i]]], weight * wt);
      }
    })([], 1);
    return out;
  }
  function score(w, policy, budget, cost, list) {
    const a = {net: 0, wrong: 0, readings: 0};
    for (const atom of list) for (const [wt, e] of episodes(w, policy, budget, cost, atom)) {
      const m = atom[0] * wt; a.net += m * e.utility; a.wrong += m * e.wrong; a.readings += m * e.trace.length;
    }
    return a;
  }
  const refMemo = new Map();
  function trueOptimal(w, budget, cost) {
    const key = wkey(w) + JSON.stringify([budget, cost]);
    if (refMemo.has(key)) return refMemo.get(key);
    const all = trueAtoms(w), memo = new Map();
    function best(obs) {
      const k = JSON.stringify(obs); if (memo.has(k)) return memo.get(k);
      const sub = all.filter(a => obs.every(([i, r]) => a[2][i] === r));
      const mass = sub.reduce((s, a) => s + a[0], 0);
      let value = 0;
      if (mass > 0) {
        const hz = sub.reduce((s, a) => s + (a[1] ? a[0] : 0), 0);
        value = Math.max(RESERVE * mass, WIN * (mass - 2 * hz), WIN * (2 * hz - mass));
        if (obs.length < budget) for (const i of unqueried(obs)) value = Math.max(value, -cost * mass + best([...obs, [i, 0]]) + best([...obs, [i, 1]]));
      }
      memo.set(k, value); return value;
    }
    const v = best([]); refMemo.set(key, v); return v;
  }
  const evals = new Map();
  function evaluate(w, policy, budget, cost) {
    const key = wkey(w) + JSON.stringify([policy, budget, cost]);
    if (evals.has(key)) return evals.get(key);
    let out;
    if (policy === 'oracle') { const v = trueOptimal(w, budget, cost); out = {net: v, believed: v, self_deception: 0, map_cost: 0, wrong: NaN, readings: NaN}; }
    else {
      const t = score(w, policy, budget, cost, trueAtoms(w)), believed = score(w, policy, budget, cost, mapAtoms(heldMap(w, policy))).net;
      out = {net: t.net, believed, self_deception: believed - t.net, map_cost: trueOptimal(w, budget, cost) - t.net, wrong: t.wrong, readings: t.readings};
    }
    evals.set(key, out); return out;
  }
  function mulberry32(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  /* One matched atom in the true world: H, sensor 01, whether 02 echoes it, and every reading. */
  function draw(w, seed) {
    const u = mulberry32(seed), h = u() < w.p ? 1 : 0, r1 = u() < w.q[0] ? h : 1 - h, echoed = u() < w.echo;
    const r2own = u() < w.q[1] ? h : 1 - h, r3 = u() < w.q[2] ? h : 1 - h;
    return [1, h, [r1, echoed ? r1 : r2own, r3], echoed];
  }
  function replay(w, policy, budget, cost, atom, seed) {
    const eps = episodes(w, policy, budget, cost, atom);
    if (eps.length === 1) return eps[0][1];
    const u = mulberry32(seed ^ 0x9e3779b9)(); let acc = 0;
    for (const [wt, e] of eps) { acc += wt; if (u < acc) return e; }
    return eps[eps.length - 1][1];
  }
  root.QS5 = {POLICIES, NAMES, SENSORS, WORLDS, at, heldMap, posterior, evaluate, episodes, replay, draw, trueAtoms};
})(globalThis);
