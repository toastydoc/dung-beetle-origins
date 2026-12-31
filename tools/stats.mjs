// Checks the play counts against dist/, pretending to be the published site. Nothing leaves this computer except a request for count.js.
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path';
const SITE = 'https://toastydoc.github.io/dung-beetle-origins/', ok = (g, w) => { console.log(g ? 'PASS' : 'FAIL', w); if (!g) process.exitCode = 1; };
const b = await chromium.launch({ channel: process.argv[2] ?? 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
async function open(query, { block = false, human = true } = {}) {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(), hits = [], errs = []; let script = 0;
  if (human) await p.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  p.on('pageerror', (e) => errs.push(e.message));
  await c.route(SITE + '**', (r) => { const f = path.join('dist', decodeURIComponent(new URL(r.request().url()).pathname.replace('/dung-beetle-origins/', '')) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPE[path.extname(f)] ?? 'application/octet-stream' }) : r.fulfill({ status: 404 }); });
  await c.route('**/gc.zgo.at/**', (r) => { script++; return block ? r.abort() : r.continue(); });
  await c.route('**/toastydoc.goatcounter.com/**', (r) => { const u = new URL(r.request().url()); hits.push({ p: u.searchParams.get('p'), t: u.searchParams.get('t'), e: u.searchParams.get('e') }); return r.fulfill({ status: 200, body: '' }); });
  await p.goto(SITE + query); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); await p.waitForTimeout(800); return { c, p, hits, errs, get script() { return script; }, names: () => hits.map((h) => h.p) };
}
{ const s = await open(''), { p } = s; await p.click('#play'); await p.waitForTimeout(700);
  for (const t of [2, 3]) { await p.evaluate((t) => { game.skipTo(t - 1); }, t); await p.waitForTimeout(500); }
  await p.evaluate(() => { game.store.cheat = true; game.runTime = 600; game.finaleSpace(); }); await p.waitForTimeout(500); console.log(s.hits.map((h) => `${h.p} | ${h.t}`).join('\n'));
  const want = ['visit', 'ready', 'story/1-picnic-blanket', 'story/2-backyard', 'story/3-main-street', 'story/finished', 'story/time-8-to-12']; ok(JSON.stringify(s.names()) === JSON.stringify(want), 'a full run is counted, each step once');
  ok(s.hits.every((h, i) => (h.e === 'true') === i > 0), 'only the visit is a page view'); await p.evaluate(() => { setTimeout(() => { throw new Error('test fault'); }, 0); }); await p.waitForTimeout(300); ok(s.names().at(-1) === 'problem/crash/' + (process.argv[2] === 'msedge' ? 'Edge' : 'Chrome'), 'a crash is counted'); await s.c.close(); }
{ const s = await open(''), { p } = s; await p.click('#play'); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.waitForTimeout(1500); fs.mkdirSync('shots', { recursive: true }); await p.screenshot({ path: 'shots/stats_pause.jpg', type: 'jpeg' });
  await p.setViewportSize({ width: 1100, height: 620 }); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/stats_small.jpg', type: 'jpeg' }); await p.click('#stats'); const n = s.hits.length; await p.click('#resume'); await p.evaluate(() => game.skipTo(1)); await p.waitForTimeout(500); ok(s.hits.length === n, 'switched off, it stops at once');
  await p.reload(); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); await p.waitForTimeout(500); ok(s.hits.length === n && s.script === 1, 'and stays off, without fetching the script'); ok(!s.errs.length, 'no errors ' + s.errs); await s.c.close(); }
{ const s = await open('', { block: true }); await s.p.click('#play'); await s.p.waitForTimeout(500); ok(await s.p.evaluate(() => game.mode === 'play') && !s.hits.length && !s.errs.length, 'plays normally with the counter blocked'); await s.c.close(); }
for (const [q, o, w] of [['?test=1', {}, 'test runs'], ['?tier=3', {}, 'tier starts'], ['', { human: false }, 'automated browsers']]) { const s = await open(q, o); ok(!s.hits.length && !s.script, w + ' are not counted'); await s.c.close(); }
{ const s = await open('?stats=log'); ok(!s.hits.length && !s.script, 'stats=log sends nothing'); await s.c.close(); }
{ const s = await open('#toggle-goatcounter'), { p } = s; let popups = 0; p.on('dialog', (d) => { popups++; d.dismiss(); }); const load = async (h) => { await p.goto('about:blank'); await p.goto(SITE + h); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); await p.waitForTimeout(800); };
  ok(!s.hits.length && !s.script && !(await p.evaluate(() => location.hash)), 'the old opt-out link leaves you out'); await load('#toggle-goatcounter'); ok(!s.hits.length, 'opening it twice does not put you back'); await load(''); ok(!s.hits.length, 'and it is remembered');
  await load('#count-me'); ok(s.names().join() === 'visit,ready', 'count-me puts you back'); await load('#dont-count-me'); ok(s.hits.length === 2, 'dont-count-me leaves you out'); ok(!popups && !s.errs.length, 'no popups'); await s.c.close(); }
await b.close();
