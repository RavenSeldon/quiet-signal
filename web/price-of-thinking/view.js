/* QS-003 view: text, controls and the thought ledger. Presentation only; numbers come from model.js. */
(function () {
  'use strict';
  const Q = globalThis.QS3, $ = id => document.getElementById(id);
  const BIT = ['A', 'B', 'C'], CH = ['rose', 'violet', 'sky'];
  const DEFAULTS = {plain: [3, .25, .01], pair: [2, .25, .01], lock: [3, .25, .01], idle: [3, .25, .01]};
  const TARGET = {x0: 'bit A', pair: 'A ⊕ B (whether A and B differ)', lock: 'A ⊕ B ⊕ C (the parity of all three)'};
  const ACTION = ['Reserve', 'Route 0', 'Route 1'];
  const R = {
    model: Q, baseline: 'none', reference: 'free', scoreLabel: 'exact average',
    controls: ['budget', 'policy', 'cost', 'kappa'],
    text: {
      plain: ['A plain question. The answer is bit A, and all three sensors read it: 90%, 80% and 70% reliable. One look at the scout is enough.',
        'Compare Think 1 step with Think 3 steps. Both make the same choices; the exhaustive mind pays for a tree it never needed.'],
      pair: ['The missing half (QS—001\'s complementarity). The answer is whether bits A and B differ. Each half alone says nothing; the third sensor is a confident decoy reading C.',
        'Think 1 step sees no value in either half and stays silent. Think 2 steps sees the pair. Now raise the price of a thought to 0.05.'],
      lock: ['The three-way lock. The answer is the parity of all three bits. Any one or two readings say nothing. Only a three-step look sees value.',
        'At a price of 0.01 per thought, opening the lock is worth it (+2.57 against +2.00). At 0.02 it is not: the tree costs more than the answer.'],
      idle: ['Nothing worth hearing. Two confident sensors read the wrong bits; the only sensor on the answer is 60% reliable. No reading is worth its cost.',
        'Choose Think when unsure. The answer is a coin flip, so the rule keeps deepening, pays for three searches, and still reserves (+0.86).'],
    },
    state() {
      const name = $('world').value;
      return {name, world: Q.WORLDS[name], budget: +$('budget').value, policy: $('policy').value, cost: +$('cost').value, kappa: +$('kappa').value};
    },
    applyDefaults(name) { const [b, c, k] = DEFAULTS[name]; $('budget').value = b; $('cost').value = String(c); $('kappa').value = String(k); },
    sync(s) { $('budget-value').textContent = `${s.budget} reading${s.budget === 1 ? '' : 's'}`; $('instrument-label').textContent = `THE LEDGER · ONE PRICE FOR THINKING AND LISTENING`; },
    evaluate: (s, p) => Q.evaluate(s.world, p, s.budget, s.cost, s.kappa),
    score: (s, p) => Q.evaluate(s.world, p, s.budget, s.cost, s.kappa).net,
    draw: (s, seed) => Q.draw(s.world, seed),
    play: (s, p, atom) => Q.episode(s.world, p, s.budget, s.cost, s.kappa, atom),
    sensors(s, ep) {
      return [0, 1, 2].map(i => {
        const read = ep && ep.e.readings.find(([k]) => k === i);
        return {name: Q.SENSORS[i], desc: `${R.fmt(100 * s.world.reliability[i], 0)}% reliable · reads bit ${BIT[s.world.sources[i]]}`, read: !!read, value: read ? read[1] : ''};
      });
    },
    tableTitle: s => `At this setting · ${s.budget} reading${s.budget === 1 ? '' : 's'} · reading ${R.fmt(s.cost)} · thought ${R.fmt(s.kappa, 3)}`,
    columns: [
      {label: 'Net', get: r => R.fmt(r.net)},
      {label: 'Thought¹', get: r => R.fmt(r.thought_cost)},
      {label: 'Nodes²', get: r => R.fmt(r.nodes, 1)},
      {label: 'Readings', get: r => R.fmt(r.readings)},
      {label: 'Wrong route', get: r => R.pct(r.wrong)},
    ],
    series(s) {
      const list = [...Q.POLICIES, 'free'];
      return {title: 'Expected net value as thought gets dearer', xs: Q.KAPPAS, xFmt: x => R.fmt(x, 3), xLabel: 'Price of one thought (per node searched)',
        lines: Object.fromEntries(list.map(p => [p, Q.KAPPAS.map(k => Q.evaluate(s.world, p, s.budget, s.cost, k).net)])),
        names: Q.NAMES, colors: {none: 'none', think1: 'myopic', think2: 'task', think3: 'optimal', unsure: 'severity', free: 'full'},
        dashed: ['free'], dotted: [], current: Q.KAPPAS.indexOf(s.kappa), bold: 'think3'};
    },
    instrument(s, ep) {
      const L = 118, Rr = 622;
      if (!ep) {
        const rows = [];
        for (let d = 1; d <= Math.min(3, s.budget); d++) { const n = Q.plan(s.world, [], d, s.budget, s.cost)[2]; rows.push({label: `THINK ${d} · FIRST LOOK`, n, cost: s.kappa * n, cls: 'ld-think'}); }
        rows.push({label: 'ONE READING', n: null, cost: s.cost, cls: 'ld-read'});
        const top = Math.max(...rows.map(r => r.cost), 1e-9);
        let g = `<svg viewBox="0 0 640 ${26 + rows.length * 30}" role="img" aria-labelledby="ld-t ld-d"><title id="ld-t">What a first look costs</title><desc id="ld-d">${rows.map(r => `${r.label}: ${r.n === null ? '' : r.n + ' nodes, '}cost ${R.fmt(r.cost, 3)}`).join('. ')}.</desc>`;
        rows.forEach((r, k) => {
          const y = 18 + k * 30, w = s.kappa === 0 && r.cls === 'ld-think' ? 0 : Math.max(2, (Rr - L - 120) * r.cost / top);
          g += `<text class="ld-lane" x="${L - 10}" y="${y + 9}">${r.label}</text><rect class="${r.cls} is-ghost" x="${L}" y="${y}" width="${w}" height="12" rx="2"/>`;
          g += `<text class="ld-num" x="${L + w + 8}" y="${y + 10}">${r.n === null ? '' : `${r.n} nodes · `}${R.fmt(r.cost, 3)}${r.cls === 'ld-think' && s.kappa === 0 ? ' · free' : ''}</text>`;
        });
        return g + '</svg>';
      }
      const e = ep.e, blocks = [];
      e.thinking.forEach((n, k) => {
        if (n > 0) blocks.push({kind: 'think', cost: s.kappa * n, label: `${n}`});
        if (k < e.readings.length) blocks.push({kind: 'read', cost: s.cost, sensor: e.readings[k][0], label: `0${e.readings[k][0] + 1}:${e.readings[k][1]}`});
      });
      const total = blocks.reduce((a, b) => a + b.cost, 0), span = Rr - L - 150;
      const width = b => (total > 0 ? Math.max(14, span * b.cost / total) : 30);
      const scale = blocks.reduce((a, b) => a + width(b), 0) > span ? span / blocks.reduce((a, b) => a + width(b), 0) : 1;
      let x = L, g = `<svg viewBox="0 0 640 118" role="img" aria-labelledby="ld-t ld-d"><title id="ld-t">The ledger of this episode</title><desc id="ld-d">${blocks.map(b => (b.kind === 'think' ? `Thought: ${b.label} nodes, cost ${R.fmt(b.cost, 3)}` : `Reading ${b.label}, cost ${R.fmt(b.cost)}`)).join('. ') || 'No thought and no reading'}. Decision: ${ACTION[e.action]}, payoff ${R.sign(e.gross)}.</desc>`;
      g += `<text class="ld-lane" x="${L - 10}" y="40">SPENT</text><line class="ld-axis" x1="${L}" x2="${Rr}" y1="54" y2="54"/>`;
      for (const b of blocks) {
        const w = width(b) * scale;
        g += `<rect class="${b.kind === 'think' ? 'ld-think' : 'ld-read ch-' + CH[b.sensor]}" x="${x}" y="28" width="${Math.max(1, w - 2)}" height="20" rx="2"/>`;
        if (w > 22) g += `<text class="ld-in" x="${x + w / 2 - 1}" y="42">${b.label}</text>`;
        x += w;
      }
      g += `<line class="ld-decide${e.wrong ? ' is-wrong' : ''}" x1="${x + 6}" x2="${x + 6}" y1="18" y2="62"/><text class="ld-decide-label${e.wrong ? ' is-wrong' : ''}" x="${x + 12}" y="42">${ACTION[e.action].toUpperCase()} · ${R.sign(e.gross)}</text>`;
      g += `<text class="ld-num" x="${L}" y="84">THOUGHT ${e.nodes} NODES · ${R.fmt(e.thoughtCost, 3)}   ·   LISTENING ${e.readings.length} · ${R.fmt(e.readingCost)}   ·   NET ${R.sign(e.utility)}</text>`;
      g += `<text class="ld-num" x="${L}" y="104">BITS A B C = ${e.bits.join(' ')} · THE ANSWER WAS ${e.target}</text>`;
      return g + '</svg>';
    },
    caption: (s, revealed) => (revealed ? 'Violet blocks are searches, sized by what they cost; coloured blocks are readings. One currency, one bill.'
      : 'What each mind pays for its first look, beside the price of one reading. Deeper looks search more of the tree.'),
    idle: s => (s.kappa > 0 ? 'Thinking costs too.' : 'Thought is free here.'),
    outcome(s, ep) {
      const e = ep.e, none = Q.episode(s.world, 'none', s.budget, s.cost, s.kappa, ep.atom);
      const head = e.action === 0 ? 'Reserved: a sure +2.' : e.wrong ? 'Routed the wrong way.' : 'Routed correctly.';
      const calls = e.thinking.filter(n => n > 0);
      const exp = Q.evaluate(s.world, s.policy, s.budget, s.cost, s.kappa).net;
      const best = Math.max(...Q.POLICIES.map(p => Q.evaluate(s.world, p, s.budget, s.cost, s.kappa).net));
      const free = Q.evaluate(s.world, 'free', s.budget, s.cost, s.kappa).net;
      return {head, meta: `${e.nodes} nodes · ${e.readings.length} reading${e.readings.length === 1 ? '' : 's'} · net ${R.sign(e.utility)}`,
        answers: [
          {label: '01 / WHAT WAS TRUE?', strong: `The answer was ${e.target}`, text: `Bits A B C = ${e.bits.join(' ')}; the answer is ${TARGET[s.world.target]}. Revealed now. Unread sensors stay hidden from the policy: ${ep.atom[2].map((r, i) => `0${i + 1}=${r}`).join(' · ')}.`},
          {label: '02 / HOW MUCH THOUGHT?', strong: e.nodes ? `${e.nodes} nodes searched` : 'No search', text: calls.length ? `${calls.length} search${calls.length === 1 ? '' : 'es'} of ${calls.join(', ')} nodes, at ${R.fmt(s.kappa, 3)} each: ${R.fmt(e.thoughtCost, 3)}.` : 'It decided from what it already knew.'},
          {label: '03 / WHAT DID IT HEAR?', strong: e.readings.length ? `${e.readings.length} reading${e.readings.length === 1 ? '' : 's'}` : 'Nothing was asked', text: e.readings.length ? e.readings.map(([i, r]) => `${Q.SENSORS[i]} (bit ${BIT[s.world.sources[i]]}) said ${r}`).join('. ') + '.' : 'Silence, chosen.'},
          {label: '04 / WAS IT WORTH IT?', strong: `${R.sign(e.utility - none.utility)} versus no thought`, text: `Same world, no thought: net ${R.sign(none.utility)}. On average this policy earns ${R.sign(exp)}; the best here earns ${R.sign(best)}; free thought would earn ${R.sign(free)}.`},
        ],
        note: e.nodes && !e.readings.length ? 'It thought, and concluded the world was not worth hearing. The conclusion may be right; the thinking was still paid for.'
          : e.nodes && s.kappa > 0 && e.thoughtCost > 1 ? 'The search cost more than a point. Thought is not free here, and the ledger shows it.'
          : !e.nodes && !e.readings.length ? 'No thought, no listening. Sometimes that is the wise economy.' : 'One episode can be lucky or unlucky. The table below shows exact averages.'};
    },
    timelines(s, atom) {
      return [...Q.POLICIES, 'free'].map(p => {
        const e = Q.episode(s.world, p, s.budget, s.cost, s.kappa, atom);
        return {key: p, name: Q.NAMES[p], e, reference: p === 'free', net: e.utility,
          reads: (e.readings.length ? e.readings.map(([i, r]) => `0${i + 1}:${r}`).join(' · ') : 'Silence') + ` · ${e.nodes} nodes`,
          decision: ACTION[e.action] + (e.wrong ? ' (wrong)' : '')};
      });
    },
    enact(e) {
      const beats = [];
      e.thinking.forEach((n, k) => { if (n > 0) beats.push('think'); if (k < e.readings.length) beats.push('read'); });
      return {beats, outcome: e.action === 0 ? 'calm' : e.wrong ? 'bad' : 'good'};
    },
    status: (s, e) => `Searched ${e.nodes} nodes; ${ACTION[e.action].toLowerCase()}.`,
  };
  globalThis.ROOM = R;
})();
