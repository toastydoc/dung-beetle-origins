import { type Entry, Stamps, entries } from './stamps';
import type { Game } from './game';
import { TIERS } from './game';
import { DONE, clock } from './save';
import { sizeOf } from './ui';
import { POWERS } from './powerups';

const $ = (id: string) => document.getElementById(id)!; const el = (t: string, c = '', s = '') => { const e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; };
const SUBS = ['timed', 'endless', 'records', 'log']; export const num = (n: number) => n.toLocaleString('en');
export const scoreText = (s: number) => (s >= DONE ? `Everything, ${clock(s - DONE)} to spare` : sizeOf(s));
/** The screens that open over the title, the pause menu and the results. */
export class Menus {
  stamps: Stamps; all: Entry[]; private tab = 0; private back: HTMLElement | null = null; private pick: Entry | null = null; open = '';
  constructor(private g: Game, private start: (tier: number) => void) {
    this.all = entries(g); this.stamps = new Stamps(g); for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => this.show(b.dataset.open!); for (const b of document.querySelectorAll<HTMLElement>('[data-close]')) b.onclick = () => this.close();
    const tabs = $('tabs'); TIERS.forEach((t, i) => { const b = el('button', 'tab'); b.setAttribute('role', 'tab'); b.append(el('span', '', t.name.replace('The ', '').replace('Picnic Blanket', 'Picnic')), el('small')); b.onclick = () => this.turn(i); tabs.append(b); });
    tabs.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { this.turn((this.tab + d + 8) % 8); (tabs.children[this.tab] as HTMLElement).focus(); e.preventDefault(); } });
  }
  show(id: string) { document.body.classList.add('sub'); this.back = document.activeElement as HTMLElement; this.open = id; for (const s of SUBS) $(s).hidden = s !== id; if (id === 'timed') this.starts(); else if (id === 'records') this.records(); else if (id === 'endless') this.endless(); else { this.tab = this.g.mode === 'title' ? this.tab : this.g.tier; this.turn(this.tab); } ($(id).querySelector(id === 'log' ? '.tab.on' : id === 'endless' ? 'nav button:not([hidden])' : 'button:not(:disabled)') as HTMLElement | null)?.focus({ preventScroll: true }); }
  close() { if (!this.open) return false; if (this.open === 'log') { this.stamps.drop(); this.g.store.data.fresh = []; this.g.store.touch(); this.g.store.flush(); } $(this.open).hidden = true; this.open = ''; document.body.classList.remove('sub'); this.back?.focus(); return true; }
  /** Draws a few more portraits. Call once a frame. */
  tick() { if (this.open === 'log' && this.stamps.waiting) this.stamps.tick(); }
  private starts() {
    const D = this.g.store.data, box = $('starts'); box.replaceChildren(...TIERS.map((t, i) => { const b = el('button', 'start') as HTMLButtonElement, was = D.timed[i]; b.disabled = i > D.reached; b.append(el('b', '', t.name), el('span', '', b.disabled ? `Locked. Reach it first` : was ? `Best: ${scoreText(was.score)}` : 'Not tried yet')); b.onclick = () => { this.close(); this.start(i); }; return b; }));
  }
  private endless() { const r = this.g.store.data.run, on = !!r && (r.u > 1 || r.tier > 0); $('go-on').hidden = !on; $('go-new').textContent = on ? 'New run' : 'Begin'; $('go-new').classList.toggle('quiet', on); $('run').textContent = on ? `He is in universe ${r!.u}, at the start of ${TIERS[r!.tier].name}, with ${num(r!.count)} items. A new run replaces this one.` : 'It saves each time he reaches a new place, so you can leave and come back.'; }
  private records() {
    const D = this.g.store.data, dl = (rows: [string, string][]) => { const d = el('dl'); for (const [a, b] of rows) d.append(el('dt', '', a), el('dd', '', b)); return d; }, S = D.story, E = D.endless, T = TIERS.map((t, i) => [t.name, D.timed[i] ? scoreText(D.timed[i].score) : 'Not tried yet'] as [string, string]);
    $('rec').replaceChildren(el('h3', '', 'The programme'), dl(S.done ? [['Fastest', clock(S.time)], ['Most items', num(S.items)], ['Longest combo', `×${S.combo}`], ['Times finished', num(S.done)]] : [['Fastest', 'Not finished yet']]), el('h3', '', 'Three minutes'), dl(T), el('h3', '', 'Endless'), dl([['Universes finished', num(E.universes)], ['Most items', num(E.items)]]), el('h3', '', 'The log'), dl([['Found', `${num(this.found().length)} of ${num(this.all.length)}`]]));
  }
  private found(l = this.all) { const s = this.g.store.data.seen; return l.filter((e) => s[e.key]); }
  private turn(i: number) {
    this.stamps.drop(); this.tab = i; const D = this.g.store.data, box = $('tiles'), fresh = new Set(D.fresh), n = this.found().length; $('log-n').textContent = n === this.all.length ? `All ${num(n)}. There is nothing left to write down.` : `${num(n)} of ${num(this.all.length)} found`;
    [...$('tabs').children].forEach((b, k) => { const l = this.all.filter((e) => e.place === k), f = this.found(l); b.classList.toggle('on', k === i); b.setAttribute('aria-selected', String(k === i)); (b as HTMLElement).tabIndex = k === i ? 0 : -1; b.lastElementChild!.textContent = f.length === l.length ? 'Complete' : `${f.length} of ${l.length}`; b.classList.toggle('new', f.some((e) => fresh.has(e.key))); });
    ($('tabs').children[i] as HTMLElement).scrollIntoView({ inline: 'nearest', block: 'nearest' }); box.replaceChildren(); this.pick = null; const heads: [Entry['kind'], string][] = [['folk', 'Living, more or less'], ['thing', 'Things'], ['land', i === 5 ? 'States' : 'Countries, continents, oceans'], ['power', 'Powerups']];
    for (const [k, h] of heads) { const l = this.all.filter((e) => e.place === i && e.kind === k); if (!l.length) continue; box.append(el('h3', '', h)); const grid = el('div', 'grid'); for (const e of l) { const got = !!D.seen[e.key], b = el('button', 'tile' + (got ? '' : ' un') + (fresh.has(e.key) ? ' new' : '')); b.append(this.stamps.get(e, got, 160)); b.setAttribute('aria-label', got ? e.name : 'Not found yet'); b.onclick = () => this.look(e, b); b.onfocus = () => this.look(e, b); grid.append(b); if (!this.pick && got) this.look(e, b); } box.append(grid); }
    if (!this.pick) { const e = this.all.find((x) => x.place === i && x.kind === (k0(this.all, i))); if (e) this.look(e, box.querySelector('.tile')!); } $('tiles').scrollTop = 0;
  }
  private look(e: Entry, b: Element) {
    if (this.pick === e) return; this.pick = e; for (const t of document.querySelectorAll('.tile.on')) t.classList.remove('on'); b.classList.add('on'); const n = this.g.store.data.seen[e.key] ?? 0, about = e.size > 0 ? `About ${sizeOf(e.size)}` : '';
    const info = el('div'); if (n) { info.append(el('b', '', e.name), el('p', '', e.desc), el('small', '', [n === 1 ? 'Picked up once' : `Picked up ${num(n)} times`, about].filter(Boolean).join('. '))); if (e.kind === 'power') info.append(el('small', '', `${POWERS[e.key.slice(6) as keyof typeof POWERS].effect} for ${POWERS[e.key.slice(6) as keyof typeof POWERS].dur} seconds`)); } else info.append(el('b', '', 'Not found yet'), el('p', '', e.kind === 'land' ? 'A gap on the map, for now.' : 'It is out there. It has not noticed him.'), el('small', '', about)); $('spec').replaceChildren(this.stamps.get(e, !!n, 480), info);
  }
}
const k0 = (all: Entry[], i: number) => (['folk', 'thing', 'land', 'power'] as const).find((k) => all.some((e) => e.place === i && e.kind === k));
