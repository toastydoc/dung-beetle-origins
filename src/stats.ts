/** Anonymous play counts, through GoatCounter: no cookies, no ids, nothing typed or saved is sent. Off in the pause menu.
 *  Only the published site counts. `?stats=log` prints what would be sent instead, on any host. Nothing here may ever stop the game. */
import type { Game } from './game'; import { TIERS } from './game';
const HOST = 'toastydoc.github.io', COUNTER = 'https://toastydoc.goatcounter.com/count', SCRIPT = 'https://gc.zgo.at/count.js';
interface Hit { path: string; title: string; event: boolean }
interface Goat { no_onload?: boolean; no_events?: boolean; count?: (h: Hit) => void }
const goat = window as unknown as { goatcounter?: Goat };
const slug = (s: string) => s.replace(/^The /, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const browser = () => { const u = navigator.userAgent; return /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'other'; };
/** `#dont-count-me` leaves this browser out and `#count-me` puts it back, with no popup. GoatCounter's own link flips its switch on every load, "Start over" included,
 *  so it is taken as "leave me out" and removed from the address before its script can see it. */
function mine() { const h = location.hash, out = h === '#dont-count-me' || h === '#toggle-goatcounter'; if (!out && h !== '#count-me') return; try { if (out) localStorage.setItem('skipgc', 't'); else localStorage.removeItem('skipgc'); } catch { /* blocked */ } history.replaceState(null, '', location.pathname + location.search); }
const skipped = () => { try { return localStorage.getItem('skipgc') === 't'; } catch { return false; } };
class Stats {
  private on = false; private live = false; private asked = false; private dry = false; private queue: Hit[] = []; private faults = 0; private at = ''; private u = 0;
  /** `quiet` is for test starts, which are not real plays. */
  init(on: boolean, quiet: boolean) {
    mine(); addEventListener('hashchange', mine);
    this.dry = new URLSearchParams(location.search).get('stats') === 'log'; this.live = this.dry || (location.hostname === HOST && !quiet && !navigator.webdriver); this.set(on);
    addEventListener('error', (e) => { if (e.message) this.fault('crash', e.message); }); addEventListener('unhandledrejection', (e) => this.fault('crash', e.reason)); document.getElementById('c')?.addEventListener('webglcontextlost', () => this.fault('graphics', 'The graphics card let go'));
    this.hit('visit', 'Opened the page', false);
  }
  set(on: boolean) { this.on = on; if (!on) this.queue = []; else if (this.live && !this.dry && !skipped()) this.fetch(); }
  /** The counter's own script, asked for once. If it is blocked, the counts are dropped. */
  private fetch() {
    if (this.asked) return; this.asked = true; goat.goatcounter = { no_onload: true, no_events: true }; const s = document.createElement('script'); s.async = true; s.src = SCRIPT; s.dataset.goatcounter = COUNTER;
    s.onload = () => { const q = this.queue; this.queue = []; for (const h of q) this.send(h); }; s.onerror = () => { this.live = false; this.queue = []; }; document.head.append(s);
  }
  private send(h: Hit) { try { if (this.dry) console.log('[stats]', h.path, '|', h.title); else if (goat.goatcounter?.count) goat.goatcounter.count(h); else if (this.queue.length < 20) this.queue.push(h); } catch { /* never mind */ } }
  hit(path: string, title: string, event = true) { if (this.on && this.live && !skipped()) this.send({ path, title, event }); }
  fault(kind: 'start' | 'crash' | 'graphics', e: unknown) { if (this.faults++ < 3) this.hit(`problem/${kind}/${browser()}`, `${browser()}: ${String(e instanceof Error ? e.message : e).replace(/https?:\S+/g, '').slice(0, 120)}`); }
  /** Called every frame; speaks up only when a run starts or reaches somewhere new. */
  watch(g: Game) {
    if (g.mode === 'title') return; const { mode, run } = g.launch;
    if (!this.u) { this.u = run?.u ?? 1; if (mode === 'timed') { this.at = 'timed'; this.hit(`timed/${g.launch.tier + 1}-${slug(TIERS[g.launch.tier].name)}`, `Three minutes: ${TIERS[g.launch.tier].name}`); } else if (mode === 'endless' && this.u > 1) this.hit(`endless/universe-${this.u}`, `Endless: universe ${this.u}`); }
    if (mode === 'timed') return; const at = `${mode}/${g.tier + 1}-${slug(TIERS[g.tier].name)}`; if (at === this.at) return; this.at = at; this.hit(at, `${mode === 'story' ? 'Full run' : 'Endless'}: reached ${TIERS[g.tier].name}`);
  }
  finished(g: Game) {
    const m = g.launch.mode; if (m === 'timed') { this.hit('timed/finished', 'Three minutes: played to the end'); return; } if (m !== 'story') return;
    const t = g.runTime / 60, b = t < 8 ? 'under 8' : t < 12 ? '8 to 12' : t < 20 ? '12 to 20' : 'over 20'; this.hit('story/finished', 'Full run: finished'); this.hit(`story/time-${slug(b)}`, `Full run: took ${b} minutes`);
  }
}
export const stats = new Stats();
