// QS-003 to QS-005: each browser model must reproduce the Python results on every base row.
//   node scripts/check_rooms_export.cjs
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), assert = require('node:assert/strict');
const ctx = {}; vm.createContext(ctx); ctx.globalThis = ctx;
for (const f of ['price-of-thinking', 'unreliable-witness', 'wrong-map'])
  vm.runInContext(fs.readFileSync(path.resolve(`web/${f}/model.js`), 'utf8'), ctx);

function rows(file) {
  const [head, ...lines] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const cols = head.split(',');
  return lines.map(l => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
}
function same(got, want, label) {
  if (want === '') assert(Number.isNaN(got), label);
  else assert(Math.abs(got - +want) < 1e-10, `${label}: ${got} vs ${want}`);
}
const report = [];

{ const Q = ctx.QS3, list = rows('results/qs003_benchmark.csv'); let cells = 0;
  for (const r of list) {
    const js = Q.evaluate(Q.WORLDS[r.world], r.policy, +r.budget, +r.cost, +r.kappa);
    for (const k of ['net', 'gross', 'reading_cost', 'thought_cost', 'nodes', 'readings', 'wrong']) {
      same(js[k], r[k], `QS-003 ${r.world} B${r.budget} c${r.cost} k${r.kappa} ${r.policy} ${k}`); cells++;
    }
  }
  report.push(`QS-003: ${list.length} rows, ${cells} cells`); }

{ const Q = ctx.QS4, list = rows('results/qs004_benchmark.csv'); let cells = 0;
  for (const r of list) {
    const js = Q.evaluate(Q.WORLDS[r.world], r.policy, +r.budget, +r.cost);
    for (const k of ['honest', 'worst', 'worst_harm', 'worst_false_alarm', 'queries', 'witness']) {
      same(js[k], r[k], `QS-004 ${r.world} B${r.budget} c${r.cost} ${r.policy} ${k}`); cells++;
    }
    for (const s of Q.STRATEGIES) { same(js.by[s].net, r[s], `QS-004 ${r.world} B${r.budget} ${r.policy} ${s}`); cells++; }
    assert.equal(js.worst_strategy, r.worst_strategy, `QS-004 ${r.world} B${r.budget} ${r.policy} worst strategy`); cells++;
  }
  report.push(`QS-004: ${list.length} rows, ${cells} cells`); }

{ const Q = ctx.QS5, list = rows('results/qs005_benchmark.csv'); let cells = 0;
  for (const r of list) {
    const js = Q.evaluate(Q.at(Q.WORLDS[r.world], +r.lam), r.policy, +r.budget, +r.cost);
    for (const k of ['net', 'believed', 'self_deception', 'map_cost', 'wrong', 'readings']) {
      same(js[k], r[k], `QS-005 ${r.world} lam${r.lam} B${r.budget} c${r.cost} ${r.policy} ${k}`); cells++;
    }
  }
  report.push(`QS-005: ${list.length} rows, ${cells} cells`); }

// Matched replay: one atom, deterministic for a seed.
assert.deepEqual(ctx.QS3.draw(ctx.QS3.WORLDS.pair, 42), ctx.QS3.draw(ctx.QS3.WORLDS.pair, 42));
assert.deepEqual(ctx.QS4.draw(ctx.QS4.WORLDS.doubt, 42), ctx.QS4.draw(ctx.QS4.WORLDS.doubt, 42));
assert.deepEqual(ctx.QS5.draw(ctx.QS5.WORLDS.echo, 42), ctx.QS5.draw(ctx.QS5.WORLDS.echo, 42));
console.log(report.join('; ') + '. Every browser model equals Python within 1e-10.');
