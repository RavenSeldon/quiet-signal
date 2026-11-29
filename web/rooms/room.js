/* Shared interface for QS-003 to QS-005: a presentation layer over each room's model.js.
   Every number shown is computed by the model (checked against Python). The room's view.js
   (globalThis.ROOM) supplies its controls, text, instrument and outcome; this file renders the
   rest the same way in every room. The companion and the jar only illustrate those results. */
(function () {
  'use strict';
  const R = globalThis.ROOM, $ = id => document.getElementById(id);
  const fmt = (x, d = 2) => (Number.isNaN(x) || x === undefined ? '—' : (Math.abs(x) < 5e-13 ? 0 : x).toFixed(d));
  const sign = x => (x > 5e-13 ? '+' : '') + fmt(x);
  R.fmt = fmt; R.sign = sign; R.pct = x => `${fmt(100 * x, 1)}%`;
  let seed = 42, revealed = false, episode = null, timelines = {};
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- the companion: re-enacts one episode (rows from each companion's Record) ---- */
  const ROW = {idle: 0, toward: 1, wave: 3, jump: 4, fail: 5, wait: 6, review: 8};
  let steps = [{row: ROW.wait, loops: Infinity}], step = 0, frame = 0, loops = 0, still = ROW.wait;
  const isPaused = () => document.hidden || document.documentElement.classList.contains('motion-paused');
  function drawPet(row, f) { $('pet').style.backgroundPosition = `${-192 * f}px ${-208 * row}px`; }
  function enact(a) {   // a: {beats: ['think' | 'read'], outcome: 'good' | 'bad' | 'calm' | 'alarm'}
    const seq = a.beats.length ? a.beats.map(b => ({row: b === 'think' ? ROW.review : ROW.toward, loops: 1})) : [{row: ROW.wait, loops: 1}];
    const end = {good: ROW.jump, bad: ROW.fail, calm: ROW.wave, alarm: ROW.review}[a.outcome];
    steps = [...seq, {row: end, loops: 3}, {row: ROW.idle, loops: Infinity}];
    still = end; step = frame = loops = 0; drawPet(isPaused() ? still : steps[0].row, 0);
  }
  function rest() { steps = [{row: ROW.wait, loops: Infinity}]; still = ROW.wait; step = frame = loops = 0; drawPet(ROW.wait, 0); }
  setInterval(() => {
    if (isPaused()) { drawPet(still, 0); return; }
    frame += 1;
    if (frame >= QuietCompanion.frames(steps[step].row)) {
      frame = 0; loops += 1;
      if (loops >= steps[step].loops && step < steps.length - 1) { step += 1; loops = 0; }
    }
    drawPet(steps[step].row, frame);
  }, 180);

  /* ---- the jar: how good the chosen policy is, against the best peer at this setting ---- */
  function jar(s) {
    const svg = document.querySelector('.terrarium'), base = R.score(s, R.baseline), mine = R.score(s, s.policy);
    const best = Math.max(...R.model.POLICIES.map(p => R.score(s, p))) - base, gain = mine - base;
    const top = Math.abs(gain - best) < 1e-9;
    const level = best > 1e-10 ? Math.min(1, Math.max(0, gain / best)) : (Math.abs(gain) < 1e-10 ? 1 : 0);
    svg.style.setProperty('--jar', level.toFixed(3));
    svg.classList.toggle('is-optimal', top); svg.classList.toggle('is-below', gain < -1e-10);
    $('jar-status').textContent = `Jar · ${R.scoreLabel} ${sign(gain)} vs ${R.model.NAMES[R.baseline].toLowerCase()} · ${top ? 'the best policy here' : `best here ${sign(best)}`}`;
  }

  /* ---- the sensors ---- */
  function signals(s) {
    $('signals').replaceChildren();
    R.sensors(s, revealed ? episode : null).forEach((x, i) => {
      const b = document.createElement('div');
      b.className = 'signal' + (x.read ? ' read' : '');
      b.setAttribute('role', 'group');
      b.setAttribute('aria-label', `${x.name}: ${x.desc}${x.read ? `. Read: ${x.value}` : ''}`);
      b.innerHTML = `<span class="sensor-number">0${i + 1}</span><span><span class="sensor-name">${x.name}</span><span class="sensor-desc">${x.desc}</span></span><span class="sensor-reading">${x.read ? `${x.when || ''}<strong>${x.value}</strong>` : 'QUIET'}</span>`;
      $('signals').append(b);
    });
  }

  /* ---- evidence: table and chart ---- */
  function evidence(s) {
    const css = getComputedStyle(document.documentElement), tok = n => css.getPropertyValue(n).trim();
    const list = [...R.model.POLICIES, R.reference];
    $('table-title').textContent = R.tableTitle(s);
    $('results-head').innerHTML = `<tr><th scope="col">Policy</th>${R.columns.map(c => `<th scope="col">${c.label}</th>`).join('')}</tr>`;
    $('results-body').innerHTML = list.map(p => {
      const r = R.evaluate(s, p);
      return `<tr class="${p === s.policy ? 'active-policy ' : ''}${p === R.reference ? 'reference' : ''}"><td>${R.model.NAMES[p]}${p === R.reference ? ' †' : ''}</td>${R.columns.map(c => `<td>${c.get(r, p, s)}</td>`).join('')}</tr>`;
    }).join('');
    const ch = R.series(s), xs = ch.xs;
    const all = Object.values(ch.lines).flat().filter(v => Number.isFinite(v));
    const min = Math.floor(Math.min(...all)), max = Math.ceil(Math.max(...all, 0));
    const W = 500, H = 260, l = 42, r = 480, t = 20, b = 220;
    const X = k => l + (r - l) * k / (xs.length - 1), Y = v => b - (v - min) / ((max - min) || 1) * (b - t);
    const line = tok('--line'), text = tok('--muted'), tint = tok('--tint');
    let svg = `<svg role="img" aria-labelledby="room-chart-t room-chart-d" viewBox="0 0 ${W} ${H}"><title id="room-chart-t">${ch.title}</title><desc id="room-chart-d">${Object.entries(ch.lines).map(([p, v]) => `${ch.names[p]}: ${v.map(x => fmt(x)).join(', ')}`).join('. ')}.</desc>`;
    for (let j = 0; j < 5; j++) { const v = min + (max - min) * j / 4; svg += `<line x1="${l}" x2="${r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${line}"/><text x="${l - 10}" y="${Y(v) + 4}" text-anchor="end" fill="${text}" font-size="10">${fmt(v, 1)}</text>`; }
    if (ch.current >= 0) svg += `<rect x="${X(ch.current) - 6}" y="${t}" width="12" height="${b - t}" fill="${tint}"/>`;
    xs.forEach((x, k) => { svg += `<text x="${X(k)}" y="${b + 22}" text-anchor="middle" fill="${text}" font-size="10">${ch.xFmt(x)}</text>`; });
    svg += `<text x="260" y="258" text-anchor="middle" fill="${text}" font-size="10">${ch.xLabel}</text>`;
    for (const [p, v] of Object.entries(ch.lines)) {
      const c = tok('--chart-' + ch.colors[p]);
      svg += `<polyline fill="none" stroke="${c}" stroke-width="${p === s.policy || ch.bold === p ? 3 : 1.6}"${ch.dashed.includes(p) ? ' stroke-dasharray="4 4"' : ''}${ch.dotted.includes(p) ? ' stroke-dasharray="1.5 3.5" stroke-linecap="round"' : ''} points="${v.map((y, k) => `${X(k)},${Y(y)}`).join(' ')}"/>`;
    }
    $('chart').innerHTML = svg + '</svg>';
    const keys = Object.keys(ch.lines), same = [];
    keys.forEach((p, i) => keys.slice(i + 1).forEach(q => { if (ch.lines[p].every((v, k) => Math.abs(v - ch.lines[q][k]) < 1e-9)) same.push(`${ch.names[p]} = ${ch.names[q]}`); }));
    $('chart-same').textContent = same.length ? `Coinciding lines overlap here: ${same.join('; ')}.` : '';
    $('legend').innerHTML = keys.map(p => `<span><i style="background:${tok('--chart-' + ch.colors[p])}"></i>${ch.names[p]}</span>`).join('');
  }

  /* ---- matched timelines ---- */
  function renderTimelines(s) {
    timelines = {};
    if (!revealed) { $('timeline-body').innerHTML = `<tr><td colspan="4">Run an episode to reveal matched timelines.</td></tr>`; return; }
    $('timeline-body').innerHTML = R.timelines(s, episode.atom, seed).map(row => {
      timelines[row.key] = row.e;
      return `<tr class="${row.reference ? 'reference' : ''}" data-policy="${row.key}" tabindex="0" aria-label="${row.name}: ${row.decision}, net ${sign(row.net)}. Select to watch the companion re-enact this timeline."><td>${row.name}</td><td>${row.reads}</td><td>${row.decision}</td><td>${sign(row.net)}</td></tr>`;
    }).join('');
  }
  function playTimeline(tr) {
    const p = tr && tr.dataset.policy; if (!p || !timelines[p]) return;
    for (const x of $('timeline-body').rows) x.classList.toggle('is-playing', x === tr);
    enact(R.enact(timelines[p]));
    $('companion-announcement').textContent = `${QuietCompanion.current.shortName} re-enacts ${tr.cells[0].textContent}: ${tr.cells[2].textContent}, net ${tr.cells[3].textContent}.`;
  }

  function outcome(s) {
    const o = R.outcome(s, episode);
    $('outcome').innerHTML = `<div class="outcome-header"><h3>${o.head}</h3><p>${o.meta}</p></div><div class="answers">${o.answers.map(a => `<div class="answer"><span>${a.label}</span><strong>${a.strong}</strong><p>${a.text}</p></div>`).join('')}</div><p class="outcome-note">${o.note}</p>`;
    $('outcome').hidden = false;
  }

  function refresh() {
    const s = R.state();
    R.sync(s);
    $('world-description').textContent = R.text[s.name][0]; $('lesson').textContent = R.text[s.name][1];
    $('episode-label').textContent = `WORLD ${seed} · ${revealed ? 'REVEALED' : 'UNREVEALED'}`;
    $('run').innerHTML = (revealed ? 'Replay this world' : 'Listen &amp; decide') + ' <span aria-hidden="true">→</span>';
    jar(s); signals(s);
    $('instrument').innerHTML = R.instrument(s, revealed ? episode : null);
    $('instrument-caption').textContent = R.caption(s, revealed);
    if (!revealed) { $('outcome').hidden = true; $('silence').textContent = R.idle(s); $('pet-status').textContent = 'Not listening is an available choice.'; }
    evidence(s); renderTimelines(s);
  }
  function reset() { revealed = false; episode = null; rest(); refresh(); }
  function run() {
    const s = R.state(), atom = R.draw(s, seed), e = R.play(s, s.policy, atom, seed);
    episode = {atom, e}; revealed = true; refresh(); outcome(s); enact(R.enact(e));
    const n = e.trace.length;
    $('silence').textContent = n ? `${QuietCompanion.current.shortName} listens ${n === 1 ? 'once' : n + ' times'}.` : `${QuietCompanion.current.shortName} decides without listening.`;
    $('pet-status').textContent = R.status(s, e);
    requestAnimationFrame(() => { const top = $('outcome').getBoundingClientRect().top; if (top > innerHeight - 120) scrollBy({top: top - innerHeight * .3, behavior: isPaused() ? 'auto' : 'smooth'}); });
  }
  function motion() {
    document.documentElement.classList.toggle('motion-paused', paused); document.body.classList.toggle('motion-paused', paused);
    $('motion').textContent = paused ? 'Resume motion' : 'Pause motion'; $('motion').setAttribute('aria-pressed', String(paused));
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('world').onchange = () => { R.applyDefaults($('world').value); reset(); };
    for (const id of R.controls) $(id).addEventListener('input', reset);
    $('run').onclick = run;
    $('next').onclick = () => { seed += 1; reset(); };
    $('motion').onclick = () => { paused = !paused; motion(); };
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => { paused = e.matches; motion(); });
    $('timeline-body').addEventListener('click', e => playTimeline(e.target.closest('tr[data-policy]')));
    $('timeline-body').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playTimeline(e.target.closest('tr[data-policy]')); } });
    document.addEventListener('quiet:theme', () => evidence(R.state()));
    document.addEventListener('quiet:companion', () => { step = frame = loops = 0; });
    R.applyDefaults($('world').value);
    motion(); refresh();
  });
})();
