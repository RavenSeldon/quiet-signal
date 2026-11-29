// QS-003 to QS-005 and the atlas: page checks. The displayed tables equal the Python results,
// every world, budget and policy runs, timelines replay from the keyboard, nothing overflows,
// and the pages make no off-origin request.
//   node scripts/check_rooms.cjs [base-url]     (default: local web/)
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.argv[2] || 'file://' + path.resolve('web')).replace(/\/$/, '');
const read = f => { const [h, ...l] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/); const c = h.split(','); return l.map(x => Object.fromEntries(x.split(',').map((v, i) => [c[i], v]))); };
const fmt = x => { const v = +x; return (Math.abs(v) < 5e-13 ? 0 : v).toFixed(2); };

const ROOMS = [
  {slug: 'price-of-thinking', global: 'QS3', csv: 'results/qs003_benchmark.csv', col: 1, worlds: ['plain', 'pair', 'lock', 'idle'],
    policies: ['none', 'think1', 'think2', 'think3', 'unsure'], ref: 'free', key: 'net', names: {none: 'No thought', think1: 'Think 1 step', think2: 'Think 2 steps', think3: 'Think 3 steps (exhaustive)', unsure: 'Think when unsure', free: 'Free thought (reference) †'},
    filter: (r, w, b) => r.world === w && +r.budget === b && +r.cost === .25 && +r.kappa === .01, set: async page => { await page.locator('#cost').selectOption('0.25'); await page.locator('#kappa').selectOption('0.01'); },
    figure: '#instrument svg'},
  {slug: 'unreliable-witness', global: 'QS4', csv: 'results/qs004_benchmark.csv', col: 2, worlds: ['trusted', 'doubt', 'turned', 'thin', 'doubted'],
    policies: ['none', 'trust', 'ignore', 'lies', 'keys', 'robust'], ref: 'oracle', key: 'worst', names: {none: 'No monitoring', trust: 'Trust the witness', ignore: 'Ignore the witness', lies: 'Expect lies', keys: 'Two keys', robust: 'Robust (maximin)', oracle: 'Truth now (reference) †'},
    filter: (r, w, b) => r.world === w && +r.budget === b && +r.cost === .1, set: async (page, w) => { await page.locator('#cost').selectOption('0.1'); },
    figure: '#instrument svg'},
  {slug: 'wrong-map', global: 'QS5', csv: 'results/qs005_benchmark.csv', col: 1, worlds: ['accurate', 'overconfident', 'echo', 'timid', 'chorus'],
    policies: ['none', 'believer', 'myopic', 'humble', 'random'], ref: 'oracle', key: 'net', names: {none: 'No monitoring', believer: 'Trusts its map', myopic: 'Myopic, on the map', humble: 'Holds it loosely', random: 'Random', oracle: 'Knows the true map (reference) †'},
    filter: (r, w, b) => r.world === w && +r.budget === b && +r.cost === .25 && +r.lam === 1, set: async page => { await page.locator('#cost').selectOption('0.25'); },
    figure: '#instrument svg'},
];

(async () => {
  const browser = await chromium.launch({headless: true});
  const report = {base, engine: 'Chromium', rooms: {}};
  for (const room of ROOMS) {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}, reducedMotion: 'no-preference'});
    const errors = [], requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => requests.push(r.url()));
    const url = `${base}/${room.slug}/index.html`;
    await page.goto(url, {waitUntil: 'networkidle'});
    await page.waitForFunction(g => globalThis[g] && document.querySelectorAll('#signals .signal').length === 3, room.global);
    const py = read(room.csv);
    let compared = 0, runs = 0;
    for (const world of room.worlds) {
      await page.locator('#world').selectOption(world);
      await room.set(page, world);
      for (const budget of [0, 1, 2, 3]) {
        await page.locator('#budget').fill(String(budget));
        const table = await page.locator('#results-body tr').evaluateAll((trs, c) => trs.map(tr => [tr.cells[0].textContent, tr.cells[c].textContent]), room.col);
        for (const r of py.filter(r => room.filter(r, world, budget))) {
          const shown = table.find(([n]) => n === room.names[r.policy]);
          assert(shown, `${room.slug}: ${r.policy} missing`);
          assert.equal(shown[1], fmt(r[room.key]), `${room.slug} ${world} B${budget} ${r.policy}`); compared++;
        }
        for (const policy of room.policies) {
          await page.locator('#policy').selectOption(policy); await page.locator('#run').click(); runs++;
          assert(await page.locator('#outcome').isVisible(), `${room.slug} outcome`);
          assert(await page.locator(room.figure).count() === 1, `${room.slug} instrument`);
          const read = await page.locator('#signals .signal.read').count();
          assert(read <= budget, `${room.slug}: no more readings shown than the budget`);
        }
      }
    }
    await page.locator('details summary', {hasText: 'Alternate timelines'}).click();
    const tr = page.locator('#timeline-body tr[data-policy]').first();
    await tr.focus(); await page.keyboard.press('Enter');
    assert(await tr.evaluate(e => e.classList.contains('is-playing')), `${room.slug} timeline`);
    assert.match(await page.locator('#companion-announcement').textContent(), /re-enacts/);
    await page.locator('#motion').click(); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('pet')).backgroundPositionX), '0px');
    await page.locator('#motion').click();
    await page.locator('#theme').click(); await page.locator('#theme').click();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({width, height: 900});
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${room.slug} overflow at ${width}`);
    }
    await page.setViewportSize({width: 1440, height: 1000});
    await page.locator('#world').selectOption(room.worlds[1]); await page.locator('#run').click();
    await page.locator('#room').screenshot({path: `results/${room.global.toLowerCase().replace('qs', 'qs00')}-desktop.png`});
    const origin = new URL(url).protocol === 'file:' ? 'file:' : new URL(url).origin;
    assert.deepEqual(errors, [], `${room.slug} errors`);
    assert(requests.every(u => u.startsWith(origin) || u.startsWith('data:')), `${room.slug}: off-origin request`);
    report.rooms[room.slug] = {table_cells_compared: compared, episodes_run: runs};
    await page.close();
  }
  // The atlas: every link to a room resolves; no overflow.
  const page = await browser.newPage({viewport: {width: 390, height: 900}});
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/atlas/index.html`);
  const hrefs = await page.locator('main a[href^="../"]').evaluateAll(as => [...new Set(as.map(a => a.getAttribute('href')))]);
  for (const h of hrefs) {
    const target = path.resolve('web/atlas', h, h.endsWith('/') ? 'index.html' : '');
    if (base.startsWith('file:')) assert(fs.existsSync(target), `atlas link ${h}`);
  }
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({width, height: 900});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `atlas overflow at ${width}`);
  }
  assert.deepEqual(errors, []);
  report.atlas = {links_checked: hrefs.length};
  report.checks = ['displayed tables equal Python for every world x budget x peer (+ reference)', 'every world/budget/policy episode runs',
    'no more readings shown than the budget', 'keyboard timeline re-enactment', 'paused companion', 'theme toggle',
    '320/390/768/1440 no overflow', 'no page errors', 'same-origin requests only', 'atlas links resolve'];
  fs.writeFileSync('results/rooms_browser_checks.json', JSON.stringify(report, null, 2) + '\n');
  await browser.close();
  console.log(`Room page checks passed: ${Object.entries(report.rooms).map(([k, v]) => `${k} ${v.table_cells_compared} cells, ${v.episodes_run} episodes`).join('; ')}; atlas ${report.atlas.links_checked} links.`);
})().catch(e => { console.error(e); process.exit(1); });
