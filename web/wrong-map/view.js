/* QS-005 view: text, controls, and the map beside the territory. Presentation only; numbers come from model.js. */
(function () {
  'use strict';
  const Q = globalThis.QS5, $ = id => document.getElementById(id);
  const DEFAULTS = {accurate: [2, .25], overconfident: [2, .25], echo: [2, .25], timid: [1, .25], chorus: [2, .1]};
  const LAMS = [0, .25, .5, .75, 1];
  const ACTION = ['Reserve', 'Route 0', 'Route 1'];
  const R = {
    model: Q, baseline: 'none', reference: 'oracle', scoreLabel: 'true average',
    controls: ['budget', 'policy', 'cost', 'lam'],
    text: {
      accurate: ['An accurate map. The map is the world: the Lantern is 90% reliable, the Compass 80%, the Bellwether 70%, and the policies know it.',
        'Compare Trusts its map with Holds it loosely. Humility reads the same sensor, then underrates what it heard; with two readings it costs 0.53.'],
      overconfident: ['The overconfident instrument. The map believes the Lantern is 95% reliable. In the world it is 65%.',
        'Trusts its map believes it will earn +6.95 and earns +2.15. Holds it loosely, with two readings, asks a second sensor and earns +3.92.'],
      echo: ['The echo. The map believes the Lantern and the Compass are independent. In the world, the Compass repeats the Lantern nine times in ten.',
        'With two readings, Trusts its map hears the same voice twice and believes it is worth +4.94. It earns +4.36; the true map would stop at one (+4.55).'],
      timid: ['The timid map. The map believes every sensor is a 60% guess. In the world they are 90%, 85% and 80%.',
        'With one reading, Trusts its map and Holds it loosely both stay silent (+2.00); the true map listens (+6.15). Raise the budget: with two, the timid map listens, and is pleasantly surprised.'],
      chorus: ['The confident chorus · found by the sensitivity grid after the run. The map overrates every sensor (85%, 99%, 99%), and the Compass echoes the Lantern nine times in ten.',
        'The largest win for humility in the grid: Trusts its map reads one "99%" sensor and believes +7.74; it earns +2.54. Holds it loosely asks twice and earns +5.42.'],
    },
    state() {
      const name = $('world').value, lam = +$('lam').value;
      return {name, lam, world: Q.at(Q.WORLDS[name], lam), budget: +$('budget').value, policy: $('policy').value, cost: +$('cost').value};
    },
    applyDefaults(name) { const [b, c] = DEFAULTS[name]; $('budget').value = b; $('cost').value = String(c); $('lam').value = '1'; },
    sync(s) {
      $('budget-value').textContent = `${s.budget} reading${s.budget === 1 ? '' : 's'}`;
      $('lam-value').textContent = s.lam === 0 ? 'the map is the world' : s.lam === 1 ? 'as stated' : `${R.fmt(100 * s.lam, 0)}% of the way`;
      $('instrument-label').textContent = 'THE MAP BESIDE THE TERRITORY';
    },
    evaluate: (s, p) => Q.evaluate(s.world, p, s.budget, s.cost),
    score: (s, p) => Q.evaluate(s.world, p, s.budget, s.cost).net,
    draw: (s, seed) => Q.draw(s.world, seed),
    play: (s, p, atom, seed) => Q.replay(s.world, p, s.budget, s.cost, atom, seed),
    sensors(s, ep) {
      const w = s.world;
      return [0, 1, 2].map(i => {
        const read = ep && ep.e.readings.find(([k]) => k === i);
        const echo = i === 1 && w.echo > 0 ? ` · echoes 01 ${R.fmt(100 * w.echo, 0)}%` : '';
        return {name: Q.SENSORS[i], desc: `map ${R.fmt(100 * w.mapQ[i], 0)}% · world ${R.fmt(100 * w.q[i], 0)}%${echo}`, read: !!read, value: read ? read[1] : ''};
      });
    },
    tableTitle: s => `At this setting · ${s.budget} reading${s.budget === 1 ? '' : 's'} · cost ${R.fmt(s.cost)} · map ${s.lam === 1 ? 'as stated' : R.fmt(100 * s.lam, 0) + '% wrong'}`,
    columns: [
      {label: 'True net', get: r => R.fmt(r.net)},
      {label: 'Believes', get: r => R.fmt(r.believed)},
      {label: 'Self-deception¹', get: r => R.sign(r.self_deception)},
      {label: 'Map cost²', get: (r, p) => (p === 'oracle' ? '—' : R.fmt(r.map_cost))},
      {label: 'Wrong route', get: r => (Number.isNaN(r.wrong) ? '—' : R.pct(r.wrong))},
    ],
    series(s) {
      const list = [...Q.POLICIES, 'oracle'], base = Q.WORLDS[s.name];
      const lines = Object.fromEntries(list.map(p => [p, LAMS.map(l => Q.evaluate(Q.at(base, l), p, s.budget, s.cost).net)]));
      lines.believed = LAMS.map(l => Q.evaluate(Q.at(base, l), 'believer', s.budget, s.cost).believed);
      return {title: 'True value as the map drifts from the world', xs: LAMS, xFmt: x => (x === 0 ? 'true' : `${R.fmt(100 * x, 0)}%`), xLabel: 'How wrong the map is (0 = the map is the world)',
        lines, names: {...Q.NAMES, believed: 'Trusts its map · what it believes'},
        colors: {none: 'none', believer: 'optimal', myopic: 'myopic', humble: 'task', random: 'random', oracle: 'full', believed: 'info'},
        dashed: ['oracle'], dotted: ['believed'], current: LAMS.findIndex(l => Math.abs(l - s.lam) < 1e-9), bold: 'believer'};
    },
    instrument(s, ep) {
      const w = s.world, L = 120, Rr = 470, X = q => L + (Rr - L) * (q - .5) / .5;
      let g = `<svg viewBox="0 0 640 ${ep ? 188 : 128}" role="img" aria-labelledby="wm-t wm-d"><title id="wm-t">The map beside the territory</title><desc id="wm-d">${[0, 1, 2].map(i => `${Q.SENSORS[i]}: the map says ${R.fmt(100 * w.mapQ[i], 0)}%, the world ${R.fmt(100 * w.q[i], 0)}%`).join('. ')}.${w.echo > 0 ? ` In the world the Compass echoes the Lantern with chance ${R.fmt(100 * w.echo, 0)}%.` : ''}</desc>`;
      [50, 75, 100].forEach(v => { g += `<text class="ld-num" x="${X(v / 100)}" y="12" text-anchor="middle">${v}%</text><line class="ld-axis" x1="${X(v / 100)}" x2="${X(v / 100)}" y1="16" y2="104"/>`; });
      [0, 1, 2].forEach(i => {
        const y = 30 + i * 30;
        g += `<text class="ld-lane" x="${L - 10}" y="${y + 4}">0${i + 1} ${Q.SENSORS[i].toUpperCase()}</text>`;
        g += `<line class="wm-gap" x1="${X(w.mapQ[i])}" x2="${X(w.q[i])}" y1="${y}" y2="${y}"/>`;
        g += `<circle class="wm-world" cx="${X(w.q[i])}" cy="${y}" r="5"/><circle class="wm-map" cx="${X(w.mapQ[i])}" cy="${y}" r="6"/>`;
        g += `<text class="ld-num" x="${Rr + 18}" y="${y + 4}">MAP ${R.fmt(100 * w.mapQ[i], 0)} · WORLD ${R.fmt(100 * w.q[i], 0)}</text>`;
      });
      if (w.echo > 0) g += `<path class="wm-echo" d="M${L - 4} 34 C ${L - 40} 40, ${L - 40} 56, ${L - 4} 60"/><text class="ld-num wm-echo-label" x="${L - 46}" y="50" text-anchor="end">ECHO ${R.fmt(100 * w.echo, 0)}%</text>`;
      g += `<text class="ld-num" x="${L}" y="122"><tspan class="wm-map-key">○ THE MAP</tspan>   ● THE WORLD</text>`;
      if (ep) {
        const e = ep.e, m = Q.heldMap(w, s.policy), pi = Q.posterior(m, e.readings);
        const sub = Q.trueAtoms(w).filter(a => e.readings.every(([i, r]) => a[2][i] === r));
        const mass = sub.reduce((t, a) => t + a[0], 0), tp = sub.reduce((t, a) => t + (a[1] ? a[0] : 0), 0) / mass;
        const conf = p => (e.action === 2 ? p : e.action === 1 ? 1 - p : Math.max(p, 1 - p));
        const mc = conf(pi), wc = conf(tp), B = x => L + (Rr - L) * x;
        g += `<text class="ld-num" x="${L}" y="146">AFTER ${e.readings.length ? e.readings.map(([i, r]) => `0${i + 1}:${r}`).join(' · ') : 'NO READINGS'}, CONFIDENCE IN ${e.action === 0 ? 'THE LIKELIER ROUTE' : ACTION[e.action].toUpperCase()}</text>`;
        g += `<text class="ld-lane" x="${L - 10}" y="164">THE MAP SAYS</text><rect class="wm-map-bar" x="${L}" y="155" width="${B(mc) - L}" height="11" rx="2"/><text class="ld-num" x="${B(mc) + 8}" y="164">${R.fmt(100 * mc, 1)}%</text>`;
        g += `<text class="ld-lane" x="${L - 10}" y="182">THE WORLD SAYS</text><rect class="wm-world-bar" x="${L}" y="173" width="${B(wc) - L}" height="11" rx="2"/><text class="ld-num" x="${B(wc) + 8}" y="182">${R.fmt(100 * wc, 1)}%</text>`;
      }
      return g + '</svg>';
    },
    caption: (s, revealed) => (revealed ? 'The same readings, read twice: once through the map the policy holds, once through the world as it is.'
      : 'Each sensor as the map describes it (ring) and as it is (dot). Move the slider to make the map more or less wrong.'),
    idle: s => (s.lam === 0 ? 'The map is the world.' : 'Is your map the world?'),
    outcome(s, ep) {
      const e = ep.e, a = ep.atom, w = s.world, r = Q.evaluate(w, s.policy, s.budget, s.cost), ref = Q.evaluate(w, 'oracle', s.budget, s.cost).net;
      const none = Q.replay(w, 'none', s.budget, s.cost, a, 0);
      const m = Q.heldMap(w, s.policy), pi = Q.posterior(m, e.readings);
      const head = e.action === 0 ? 'Reserved: a sure +2.' : e.wrong ? 'Routed the wrong way.' : 'Routed correctly.';
      const sure = e.action === 0 ? `Not sure enough to route (${R.fmt(100 * Math.max(pi, 1 - pi), 1)}%)` : `${R.fmt(100 * (e.action === 2 ? pi : 1 - pi), 1)}% sure of ${ACTION[e.action].toLowerCase()}`;
      return {head, meta: `${e.readings.length} reading${e.readings.length === 1 ? '' : 's'} · net ${R.sign(e.utility)}`,
        answers: [
          {label: '01 / WHAT WAS TRUE?', strong: `The right route was ${a[1]}`, text: `${w.echo > 0 ? (a[3] ? 'The Compass echoed the Lantern this time. ' : 'The Compass read the world for itself this time. ') : ''}Revealed now. All readings: ${a[2].map((x, i) => `0${i + 1}=${x}`).join(' · ')}.`},
          {label: '02 / WHAT DID THE MAP BELIEVE?', strong: sure, text: 'The graphic above shows the same readings read through the world as it is.'},
          {label: '03 / WHAT WAS DONE?', strong: ACTION[e.action], text: e.readings.length ? e.readings.map(([i, v]) => `${Q.SENSORS[i]} said ${v}`).join('. ') + '.' : 'Decided from the map\'s prior alone.'},
          {label: '04 / WHAT DID THE MAP COST?', strong: `Believes ${R.sign(r.believed)} · earns ${R.sign(r.net)}`, text: `On average. Self-deception ${R.sign(r.self_deception)}. The true map would earn ${R.sign(ref)}: a cost of ${R.fmt(r.map_cost)}. This episode, against not listening: ${R.sign(e.utility - none.utility)}.`},
        ],
        note: r.self_deception > .5 ? 'The map promised more than the world could pay. Its forecasts, not only its choices, were wrong.'
          : r.self_deception < -.5 ? 'The world was kinder than the map believed. Underconfidence hides value instead of inventing it.'
          : 'One episode can be lucky or unlucky. The table below shows exact averages, in the world and in the map.'};
    },
    timelines(s, atom, seed) {
      return Q.POLICIES.map(p => {
        const e = Q.replay(s.world, p, s.budget, s.cost, atom, seed);
        return {key: p, name: Q.NAMES[p], e, net: e.utility,
          reads: e.readings.length ? e.readings.map(([i, v]) => `0${i + 1}:${v}`).join(' · ') : 'Silence',
          decision: ACTION[e.action] + (e.wrong ? ' (wrong)' : '')};
      });
    },
    enact: e => ({beats: e.readings.map(() => 'read'), outcome: e.action === 0 ? 'calm' : e.wrong ? 'bad' : 'good'}),
    status: (s, e) => `${ACTION[e.action]} after ${e.readings.length} reading${e.readings.length === 1 ? '' : 's'}.`,
  };
  globalThis.ROOM = R;
})();
