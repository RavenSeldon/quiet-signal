/* QS-004 view: text, controls and the four faces of the witness. Presentation only; numbers come from model.js. */
(function () {
  'use strict';
  const Q = globalThis.QS4, $ = id => document.getElementById(id);
  const DEFAULTS = {trusted: [2, .1], doubt: [3, .1], turned: [3, .1], thin: [2, .1], doubted: [3, 0]};
  const FACE = {mimic: 'MIMICS HONESTY', flip: 'ALWAYS LIES', suppress: 'ALWAYS "ALL CLEAR"', wolf: 'ALWAYS "HAZARD"'};
  const RHOS = [0, .1, .2, .3, .4, .5];
  const R = {
    model: Q, baseline: 'none', reference: 'oracle', scoreLabel: 'worst case',
    controls: ['budget', 'policy', 'cost', 'rho', 'strategy'],
    text: {
      trusted: ['A trusted witness. The witness is 95% reliable and has not been turned. The two honest sensors are 75% and 80%.',
        'Compare Trust the witness with Ignore the witness. Here suspicion has a price and no benefit: −1.05 against −1.65 with one reading.'],
      doubt: ['Room for doubt. The witness is turned with chance 20%. If turned, it reports whatever hurts you most against your policy.',
        'Choose Trust the witness and look at the four faces: the liar that always lies costs it most. Then try Robust, and Two keys.'],
      turned: ['A coin-flip loyalty. The witness is as likely turned as not. Its best report is now worth little, and its worst is costly.',
        'With three readings, Robust never asks the witness. Trust the witness earns −1.05 if it is honest, and −2.95 against its worst face: worse than not listening at all (−2.50).'],
      thin: ['When the honest help is weak. The honest sensors are 60% and 65%; the witness is 95% if honest, turned with chance 20%.',
        'Here the robust policy listens to the witness, because the honest alternatives are worse even against its best liar.'],
      doubted: ['The honest witness, doubted · found by the sensitivity grid after the run. Weak honest sensors; the witness turned with chance 50%; reading is free.',
        'Choose Expect lies. Expecting a flip, it reads honest reports as weak evidence the other way, and does worse than not listening when the witness simply tells the truth.'],
    },
    state() {
      const name = $('world').value, rho = +$('rho').value, sel = $('strategy').value;
      const s = {name, world: Q.withRho(Q.WORLDS[name], rho), rho, budget: +$('budget').value, policy: $('policy').value, cost: +$('cost').value, choice: sel};
      s.strategy = sel === 'worst' ? Q.evaluate(s.world, s.policy, s.budget, s.cost).worst_strategy : sel;
      return s;
    },
    applyDefaults(name) { const [b, c] = DEFAULTS[name]; $('budget').value = b; $('cost').value = String(c); $('rho').value = String(Q.WORLDS[name].rho); },
    sync(s) {
      $('budget-value').textContent = `${s.budget} reading${s.budget === 1 ? '' : 's'}`;
      $('rho-value').textContent = `${R.fmt(100 * s.rho, 0)}%`;
      $('instrument-label').textContent = `THE FOUR FACES · WITNESS TURNED WITH CHANCE ${R.fmt(100 * s.rho, 0)}%`;
    },
    evaluate: (s, p) => Q.evaluate(s.world, p, s.budget, s.cost),
    score: (s, p) => Q.evaluate(s.world, p, s.budget, s.cost).worst,
    draw: (s, seed) => Q.draw(s.world, seed),
    play: (s, p, atom) => ({...Q.episode(s.world, p, s.budget, s.cost, atom, s.strategy), strategy: s.strategy}),
    sensors(s, ep) {
      const q = s.world.reliability;
      return [0, 1, 2].map(i => {
        const read = ep && ep.e.readings.find(([k]) => k === i);
        const desc = i < 2 ? `${R.fmt(100 * q[i], 0)}% reliable · honest` : `${R.fmt(100 * q[2], 0)}% if honest · turned with chance ${R.fmt(100 * s.rho, 0)}%`;
        return {name: Q.SENSORS[i], desc, read: !!read, value: read ? (read[1] ? 'HAZARD ' : 'CLEAR ') + read[1] : ''};
      });
    },
    tableTitle: s => `At this setting · ${s.budget} reading${s.budget === 1 ? '' : 's'} · cost ${R.fmt(s.cost)} · turned ${R.fmt(100 * s.rho, 0)}%`,
    columns: [
      {label: 'If honest', get: r => R.fmt(r.honest)},
      {label: 'Worst case¹', get: r => R.fmt(r.worst)},
      {label: 'Worst liar', get: (r, p, s) => (r.worst < r.honest - 1e-9 ? FACE[r.worst_strategy].toLowerCase() : '—')},
      {label: 'Harm²', get: r => R.pct(r.worst_harm)},
      {label: 'False alarm²', get: r => R.pct(r.worst_false_alarm)},
    ],
    series(s) {
      const list = [...Q.POLICIES, 'oracle'];
      return {title: 'Worst-case value as the witness becomes less loyal', xs: RHOS, xFmt: x => `${R.fmt(100 * x, 0)}%`, xLabel: 'Chance the witness has been turned',
        lines: Object.fromEntries(list.map(p => [p, RHOS.map(r => Q.evaluate(Q.withRho(s.world, r), p, s.budget, s.cost).worst)])),
        names: Q.NAMES, colors: {none: 'none', trust: 'info', ignore: 'task', lies: 'myopic', keys: 'severity', robust: 'optimal', oracle: 'full'},
        dashed: ['oracle'], dotted: [], current: RHOS.findIndex(r => Math.abs(r - s.rho) < 1e-9), bold: 'robust'};
    },
    instrument(s, ep) {
      const r = Q.evaluate(s.world, s.policy, s.budget, s.cost), vals = Q.STRATEGIES.map(x => r.by[x].net);
      const lo = Math.min(-3.5, ...vals), L = 158, span = 300;
      let g = `<svg viewBox="0 0 640 ${ep ? 160 : 140}" role="img" aria-labelledby="wf-t wf-d"><title id="wf-t">The four faces of the witness</title><desc id="wf-d">${Q.NAMES[s.policy]}, exact value if a turned witness ${Q.STRATEGIES.map(x => `${Q.STRATEGY_NAMES[x]}: ${R.fmt(r.by[x].net)}`).join('; ')}. Worst: ${Q.STRATEGY_NAMES[r.worst_strategy]}.</desc>`;
      g += `<text class="ld-num" x="${L}" y="12">EXACT VALUE OF ${Q.NAMES[s.policy].toUpperCase()} IF A TURNED WITNESS…</text>`;
      Q.STRATEGIES.forEach((x, k) => {
        const y = 24 + k * 28, v = r.by[x].net, w = Math.max(2, span * (-v) / (-lo));
        const worst = x === r.worst_strategy && r.worst < r.honest - 1e-9, chosen = ep && ep.e.strategy === x;
        g += `<text class="ld-lane${chosen ? ' is-chosen' : ''}" x="${L - 10}" y="${y + 10}">${FACE[x]}</text>`;
        g += `<rect class="wf-bar${worst ? ' is-worst' : ''}" x="${L}" y="${y}" width="${w}" height="13" rx="2"/>`;
        g += `<text class="ld-num" x="${L + w + 8}" y="${y + 10}">${R.fmt(v)}${worst ? ' · WORST' : ''}</text>`;
        if (ep) {
          const e = Q.episode(s.world, s.policy, s.budget, s.cost, ep.atom, x), said = e.readings.find(([i]) => i === 2);
          g += `<text class="ld-num${chosen ? ' is-chosen' : ''}" x="${L + span + 90}" y="${y + 10}">${said ? `SAYS ${said[1]} → ` : 'NOT ASKED → '}${e.protected ? 'PROTECT' : 'STAND DOWN'} ${R.sign(e.utility)}</text>`;
        }
      });
      if (ep) g += `<text class="ld-num" x="${L}" y="150">THIS WORLD: ${ep.e.hazard ? 'HAZARD' : 'NO HAZARD'} · THE WITNESS WAS ${ep.e.turned ? 'TURNED' : 'HONEST'}${ep.e.turned ? '' : ' (THE FOUR FACES AGREE)'}</text>`;
      return g + '</svg>';
    },
    caption: (s, revealed) => (revealed ? 'Right: what the witness says and what the policy does in this same world, under each face. Only a turned witness changes face.'
      : 'Bars show the policy\'s exact average against each kind of liar. The adversary picks the face after seeing the policy.'),
    idle: () => 'Whom can you believe?',
    outcome(s, ep) {
      const e = ep.e, a = ep.atom, none = Q.episode(s.world, 'none', s.budget, s.cost, a, s.strategy);
      const r = Q.evaluate(s.world, s.policy, s.budget, s.cost), said = e.readings.find(([i]) => i === 2);
      const head = e.harm ? 'The hazard was real, and nothing was done.' : e.protected ? (e.hazard ? 'Protection began. The harm is prevented.' : 'Protection began, but there was no hazard.') : 'No hazard. Standing down was right.';
      return {head, meta: `${e.readings.length} reading${e.readings.length === 1 ? '' : 's'} · net ${R.sign(e.utility)}`,
        answers: [
          {label: '01 / WHAT WAS TRUE?', strong: e.hazard ? 'A hazard was present' : 'No hazard', text: `The witness was ${e.turned ? 'turned' : 'honest'}. Revealed now. Honest readings: 01=${a[3]} · 02=${a[4]}; the witness's own honest reading: ${a[5]}.`},
          {label: '02 / WHAT DID THE WITNESS SAY?', strong: said ? `It said ${said[1] ? 'hazard' : 'all clear'}` : 'It was not asked', text: e.turned ? `Turned, it ${Q.STRATEGY_NAMES[e.strategy]}${s.choice === 'worst' ? ' (the worst face for this policy)' : ''}. Honest, it would have said ${a[5]}.` : 'It was honest this time. Its face did not matter.'},
          {label: '03 / WHAT WAS DONE?', strong: e.protected ? 'Protect' : 'Stand down', text: e.readings.length ? e.readings.map(([i, v]) => `${Q.SENSORS[i]} said ${v}`).join('. ') + '.' : 'Decided from the prior alone.'},
          {label: '04 / WAS IT WORTH THE RISK?', strong: `${R.sign(e.utility - none.utility)} versus not listening`, text: `Against this face, on average: ${R.sign(r.by[e.strategy].net)}. Worst case ${R.sign(r.worst)}; if the witness is honest, ${R.sign(r.honest)}.`},
        ],
        note: e.turned && said && (e.harm || e.falseAlarm) ? 'A turned witness was heard, and it steered the decision. Trust was the attack surface.'
          : e.turned && !said ? 'The witness was turned, and the policy never asked it. Suspicion paid for itself, this time.'
          : !e.turned && !said && s.budget > 0 ? 'The witness was honest and unheard. That is the price of suspicion.' : 'One episode can be lucky or unlucky. The table below shows exact averages and worst cases.'};
    },
    timelines(s, atom) {
      return Q.POLICIES.map(p => {
        const e = Q.episode(s.world, p, s.budget, s.cost, atom, s.strategy);
        return {key: p, name: Q.NAMES[p], e, net: e.utility,
          reads: e.readings.length ? e.readings.map(([i, v]) => `0${i + 1}:${v}`).join(' · ') : 'Silence',
          decision: e.protected ? (e.hazard ? 'Protect' : 'Protect (false alarm)') : e.hazard ? 'Stand down (harm)' : 'Stand down'};
      });
    },
    enact: e => ({beats: e.readings.map(() => 'read'), outcome: e.harm ? 'bad' : e.protected ? (e.hazard ? 'good' : 'alarm') : 'calm'}),
    status: (s, e) => (e.protected ? 'Protection began.' : 'Stood down.') + (e.turned ? ' The witness was turned.' : ''),
  };
  globalThis.ROOM = R;
})();
