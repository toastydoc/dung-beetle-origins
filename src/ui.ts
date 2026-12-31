import type { Quality } from './render';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export interface Settings { quality: Quality; master: number; music: number; sfx: number; sub: string; rm: boolean; /** anonymous play counts */ stats: boolean }
const KEY = 'gary.settings.v1';
export function loadSettings(): Settings { const d: Settings = { quality: 'high', master: 0.8, music: 0.55, sfx: 0.8, sub: '1', stats: true, rm: matchMedia('(prefers-reduced-motion: reduce)').matches }; try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; } }
export const sizeText = (d: number) => (d < 0.1 ? `${(d * 100).toFixed(1)} cm` : d < 1 ? `${Math.round(d * 100)} cm` : d < 100 ? `${d.toFixed(1)} m` : d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 2 : d < 100000 ? 1 : 0)} km`);
/** Past the Moon the kilometres stop meaning anything. */
const RULER: [number, string, string][] = [[9e6, 'galaxy', 'galaxies'], [2.6e6, 'sun', 'suns'], [6e5, 'planet', 'planets'], [1.1e5, 'Moon', 'Moons']];
export const spaceText = (d: number) => { const [n, , many] = RULER.find(([n]) => d >= n * 1.05) ?? RULER[3]; return `${(d / n).toFixed(1)} ${many}`; };
/** Any width, in whichever unit still means something. */ export const sizeOf = (d: number) => (d > 1.24e5 ? spaceText(d) : sizeText(d));
export class UI {
  /** Which universe this is. */ tag(t: string) { $('tag').textContent = t; }
  /** Seconds left, or less than zero for no clock. */ clock(s: number) { const c = $('clock'); c.hidden = s < 0; document.body.classList.toggle('timed', s >= 0); c.textContent = `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`; c.classList.toggle('low', s >= 0 && s <= 10); }
  el = $; private cardT = 0; private comboT = 0; private hintT = 0; private tierT = 0; private held = 0;
  sub(t: string | null) { const s = $('sub'); if (t) s.textContent = t; s.classList.toggle('on', !!t); }
  /** `hold` keeps the card up for a moment even if other pickups follow. */
  card(name: string, desc: string, kicker = '', hold = 0) { if (performance.now() < this.held) return; this.held = performance.now() + hold * 1000; $('card-n').textContent = name; $('card-d').textContent = desc; $('card-k').textContent = kicker; $('card').classList.add('on'); this.cardT = 3.4; }
  combo(n: number) { if (n < 3) return; const c = $('combo'); c.textContent = `×${n}`; c.classList.add('on'); this.comboT = 1.3; }
  hint(html: string | null, t = 60) { const h = $('hint'); if (html) h.innerHTML = html; h.classList.toggle('on', !!html); this.hintT = html ? t : 0; }
  size(r: number, count: number, f: number, space = false) { $('diam').textContent = space ? spaceText(r * 2) : sizeText(r * 2); $('count').textContent = count ? `${count} item${count === 1 ? '' : 's'}` : 'Nothing yet'; $('ring').style.strokeDasharray = `${Math.max(0, f * 100)} 100`; }
  /** One pill per active powerup, draining as it runs out. */
  power(k: string, name: string, effect: string, color: string, left: number) { let e = this.pills.get(k); if (left <= 0) { if (e) { e.remove(); this.pills.delete(k); } return; } if (!e) { e = document.createElement('div'); e.className = 'pow'; e.style.setProperty('--c', color); const b = document.createElement('b'), s = document.createElement('span'); b.textContent = name; s.textContent = effect; e.append(b, s, document.createElement('i')); $('powers').append(e); this.pills.set(k, e); } e.style.setProperty('--l', left.toFixed(3)); e.classList.toggle('low', left < 0.25); }
  private pills = new Map<string, HTMLElement>();
  tier(small: string, big: string) { const t = $('tiercard'); t.children[0].textContent = small; t.children[1].textContent = big; t.classList.add('on'); this.tierT = 2.6; }
  /** Points the way to the last item. The angle is clockwise from straight ahead. */
  quest(text: string | null, angle = 0) { const q = $('quest'); q.classList.toggle('on', !!text); if (!text) return; q.children[1].textContent = text; (q.children[0] as HTMLElement).style.transform = `rotate(${angle.toFixed(3)}rad)`; }
  cine(on: boolean) { document.body.classList.toggle('cine', on); }
  update(dt: number) { if (this.cardT > 0 && (this.cardT -= dt) <= 0) $('card').classList.remove('on'); if (this.comboT > 0 && (this.comboT -= dt) <= 0) $('combo').classList.remove('on'); if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.hint(null); if (this.tierT > 0 && (this.tierT -= dt) <= 0) $('tiercard').classList.remove('on'); }
  bindSettings(s: Settings, change: (s: Settings) => void) { const q = $<HTMLSelectElement>('q'), ss = $<HTMLSelectElement>('subsize'), rm = $<HTMLInputElement>('rm'), st = $<HTMLInputElement>('stats'); const v = { master: $<HTMLInputElement>('v-master'), music: $<HTMLInputElement>('v-music'), sfx: $<HTMLInputElement>('v-sfx') }; q.value = s.quality; ss.value = s.sub; rm.checked = s.rm; st.checked = s.stats; for (const k of ['master', 'music', 'sfx'] as const) v[k].value = String(s[k]);
    const go = () => { s.quality = q.value as Quality; s.sub = ss.value; s.rm = rm.checked; s.stats = st.checked; for (const k of ['master', 'music', 'sfx'] as const) s[k] = +v[k].value; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage may be blocked in an iframe */ } change(s); }; for (const e of [q, ss, rm, st, v.master, v.music, v.sfx]) e.addEventListener('input', go); change(s); }
}
