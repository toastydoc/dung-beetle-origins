/** What the player keeps between visits. Everything is in this browser; if storage is blocked, it lasts until the tab closes. */
export type Mode = 'story' | 'timed' | 'endless';
export interface Run { u: number; tier: number; count: number; /** what those are, by name */ pieces?: Record<string, number>; time: number; /** what the narrator has already said */ used: string[] }
export interface Launch { mode: Mode; tier: number; run?: Run }
export interface Save { seen: Record<string, number>; /** logged since the log was last opened */ fresh: string[]; /** furthest place reached, from 0 */ reached: number; story: { done: number; time: number; items: number; combo: number }; /** by starting place: ball width in metres, or DONE plus the seconds left */ timed: Record<number, { score: number; items: number }>; endless: { universes: number; items: number }; run: Run | null }
const KEY = 'gary.save.v1', GO = 'gary.go';
export const TIME_LIMIT = 180;
/** Picking up everything beats any size, and doing it sooner beats that. */ export const DONE = 1e12;
const empty = (): Save => ({ seen: {}, fresh: [], reached: 0, story: { done: 0, time: 0, items: 0, combo: 0 }, timed: {}, endless: { universes: 0, items: 0 }, run: null });
/** The magnet used to be honey. Anyone who had found one still has. */ function moved(s: Record<string, number>) { if (s['power:honey']) { s['power:magnet'] = (s['power:magnet'] ?? 0) + s['power:honey']; delete s['power:honey']; } return s; }
function read(): Save { const d = empty(); try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Save>; return { ...d, ...s, story: { ...d.story, ...s.story }, endless: { ...d.endless, ...s.endless }, seen: moved(s.seen ?? {}), fresh: s.fresh ?? [], timed: s.timed ?? {} }; } catch { return d; } }
export class Store {
  data = read(); private dirty = false; private t = 0; /** set for test starts, which must not count as records */ cheat = false;
  /** Adds one to the log. True the first time ever. */
  see(key: string) { const s = this.data.seen, first = !s[key]; s[key] = (s[key] ?? 0) + 1; if (first) this.data.fresh.push(key); this.dirty = true; return first; }
  touch() { this.dirty = true; }
  tick(dt: number) { if ((this.t += dt) > 4) this.flush(); }
  flush() { this.t = 0; if (!this.dirty) return; this.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* blocked or full: carry on without */ } }
  finishStory(time: number, items: number, combo: number) { const s = this.data.story, best = !s.done || time < s.time; if (this.cheat) return false; s.done++; if (best) s.time = time; s.items = Math.max(s.items, items); s.combo = Math.max(s.combo, combo); this.dirty = true; this.flush(); return best; }
  finishTimed(tier: number, score: number, items: number) { const was = this.data.timed[tier], best = !was || score > was.score; if (this.cheat) return { best: false, was }; if (best) { this.data.timed[tier] = { score, items }; this.dirty = true; } this.flush(); return { best, was }; }
}
/** Hand the next run to the page after a reload. `window.name` is the fallback where storage is blocked. */
export function handOver(l: Launch) { const s = JSON.stringify(l); try { sessionStorage.setItem(GO, s); } catch { window.name = GO + s; } }
export function takeOver(): Launch | null { let s: string | null = null; try { s = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); } catch { /* blocked */ } if (!s && window.name.startsWith(GO)) { s = window.name.slice(GO.length); window.name = ''; } try { return s ? JSON.parse(s) as Launch : null; } catch { return null; } }
/** Every universe after the first is slightly wrong in one way. */
export type Twist = 'none' | 'nervous' | 'coffee' | 'light' | 'sticky';
const TWISTS: [Twist, string][] = [['nervous', 'Everyone here has heard about him.'], ['coffee', 'There is more coffee in this one.'], ['light', 'Gravity here is more of a suggestion.'], ['sticky', 'Everything here is slightly stickier.']];
export const twist = (u: number): [Twist, string] => (u < 2 ? ['none', 'The original.'] : TWISTS[(u - 2) % TWISTS.length]);
/** How far round the colours are turned in each universe, in radians. */
export const hue = (u: number) => (u < 2 ? 0 : [0.3, -0.34, 0.62, -0.7][(u - 2) % 4]);
export const clock = (s: number) => { const t = Math.max(0, Math.round(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
