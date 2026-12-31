// Lists every character in the game, tier by tier: name, how many, real height. Needs the dev server.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu'] }); const p = await b.newPage(); await p.goto((process.env.URL ?? 'http://localhost:5179/') + '?test=1'); await p.waitForFunction(() => window.ready, null, { timeout: 40000 });
console.log(await p.evaluate(() => { const o = {}; for (const c of game.critters.list) { const t = c.space ? 8 : c.world ? 7 : c.country ? 6 : c.metro ? 5 : c.town ? 4 : c.street ? 3 : c.yard ? 2 : 1, k = t + ' ' + c.key; (o[k] ??= { n: 0, h: c.def.size * c.scale / (c.scale || 1), s: c.scale, b: new Set() }).n++; o[k].b.add(c.behave); } return Object.entries(o).sort().map(([k, v]) => `${k} x${v.n} size ${(+v.h).toPrecision(3)} scale ${(+v.s).toPrecision(3)} ${[...v.b]}`).join('\n'); }));
await b.close();
