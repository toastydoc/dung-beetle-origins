import '@fontsource/eb-garamond/500.css'; import '@fontsource/eb-garamond/400-italic.css'; import '@fontsource/figtree/500.css'; import '@fontsource/figtree/600.css'; import '@fontsource/figtree/700.css';
import './style.css';
import { loadAssets } from './assets';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { Sound } from './audio';
import { Game } from './game';
import { DONE, type Launch, type Run, handOver, takeOver, twist } from './save';
import { Menus } from './menus';
import { Exploded } from './exploded';
import { TIERS } from './game';
import { Input } from './input';
import { Phys } from './physics';
import { Renderer } from './render';
import { stats } from './stats';
import { UI, loadSettings } from './ui';

const $ = (id: string) => document.getElementById(id)!; const params = new URLSearchParams(location.search);
async function main() {
  const canvas = $('c') as HTMLCanvasElement, play = $('play') as HTMLButtonElement, settings = loadSettings(); if (params.get('q')) settings.quality = params.get('q') as typeof settings.quality; stats.init(settings.stats, params.has('test') || params.has('tier'));
  const r = new Renderer(canvas); await Promise.all([Phys.init(), MeshoptSimplifier.ready, loadAssets((f) => { play.textContent = `Loading ${Math.round(f * 100)}%`; })]);
  r.setup(settings.quality); const ui = new UI(), sound = new Sound(), input = new Input(canvas); let game = new Game(r, input, sound, ui); (window as unknown as { game: Game }).game = game;
  let q0 = settings.quality; ui.bindSettings(settings, (s) => { document.documentElement.style.setProperty('--sub', s.sub); game.reducedMotion = s.rm; stats.set(s.stats); Object.assign(sound.vol, { master: s.master, music: s.music, sfx: s.sfx }); sound.apply(); if (s.quality !== q0) { q0 = s.quality; r.setQuality(q0); } });
  addEventListener('resize', () => r.resize());
  const cover = $('cover'), waiting = takeOver(), dev = Number(params.get('tier')); let shown = false; game.store.cheat = dev > 1; let menus: Menus | null = null;
  /** What the screen says while the next run is being set up. */
  const words = (l: Launch): string[] => (l.mode === 'timed' ? ['Three minutes', TIERS[l.tier].name, 'As big as he can.'] : l.mode === 'endless' && (l.run?.u ?? 1) + l.tier > 1 ? ['Universe', String(l.run!.u), twist(l.run!.u)[1]] : ['', 'Dung Beetle: Origins', l.mode === 'endless' ? 'No clock. No credits.' : 'From the top.']);
  const curtain = (l: Launch) => { words(l).forEach((t, i) => { cover.children[i].textContent = t; }); cover.hidden = false; cover.classList.add('off'); void cover.offsetWidth; cover.classList.remove('off'); };
  const run = (l: Launch) => { if (game.mode !== 'title' || shown) return; shown = true; sound.start(); game.start(l); $('title').classList.add('out'); setTimeout(() => { $('title').hidden = true; }, 500); $('hud').hidden = false; $('dashbtn').hidden = !matchMedia('(pointer: coarse)').matches; (document.activeElement as HTMLElement)?.blur(); };
  /** The page is loaded again between runs, which is the quickest way to put a universe back. */
  const reload = (l: Launch) => { curtain(l); game.store.flush(); handOver(Object.assign({}, l, { cover: words(l) })); setTimeout(() => location.reload(), 650); };
  const launch = (l: Launch) => { if (game.mode !== 'title') { reload(l); return; } sound.start(); if (l.mode === 'story' || (l.mode === 'endless' && !l.tier && (l.run?.u ?? 1) < 2)) { run(l); return; } curtain(l); setTimeout(() => { run(l); setTimeout(() => cover.classList.add('off'), 900); }, 700); };
  const begin = () => launch({ mode: 'story', tier: dev > 1 ? dev - 1 : 0 });
  const pause = (on: boolean) => { if (on && game.mode !== 'play') return; if (!on && game.mode !== 'pause') return; game.mode = on ? 'pause' : 'play'; $('pause').hidden = !on; document.body.classList.toggle('paused', on); if (on) game.view?.open(); else game.view?.close(); if (on) $('resume').focus(); else (document.activeElement as HTMLElement)?.blur(); };
  play.onclick = begin; $('go-new').onclick = () => { menus!.close(); launch({ mode: 'endless', tier: 0, run: fresh() }); }; $('go-on').onclick = () => { menus!.close(); const r = game.store.data.run!; launch({ mode: 'endless', tier: r.tier, run: r }); }; const fresh = (): Run => ({ u: 1, tier: 0, count: 0, time: 0, used: [] }); $('pausebtn').onclick = () => pause(true); $('resume').onclick = () => pause(false); $('dashbtn').onpointerdown = () => input.press('Space');
  const restart = () => reload(game.launch.mode === 'endless' ? { mode: 'endless', tier: 0, run: fresh() } : { ...game.launch }); $('restart').onclick = restart; $('again').onclick = restart; for (const b of document.querySelectorAll<HTMLElement>('[data-home]')) b.onclick = () => { game.store.flush(); location.reload(); };
  game.onFinish = () => stats.finished(game); game.onNext = (r) => reload({ mode: 'endless', tier: 0, run: r });
  game.onReport = () => { const timed = game.launch.mode === 'timed'; $('rep').replaceChildren(...game.report().flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; })); $('rep-t').textContent = timed ? (game.score >= DONE ? 'Everything' : game.record.best && game.record.was ? 'A new best' : 'Out of time') : 'End of programme'; $('rep-sub').textContent = timed && game.score >= DONE ? 'All of it, inside three minutes. The snooker has nowhere to go.' : timed ? `Three minutes ${[0, 2].includes(game.launch.tier) ? 'on' : 'in'} ${TIERS[game.launch.tier].name.replace(/^The /, 'the ')}. He would like it noted that he was only getting started.` : 'Everything is in the ball. The ball is a crumb. Sandra has it now.'; $('again').textContent = timed ? 'Try again' : 'Start over'; $('hud').hidden = true; $('report').hidden = false; $('again').focus(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { game.store.flush(); if (!params.has('test')) pause(true); } }); addEventListener('pagehide', () => game.store.flush());
  await r.warm(); game.prime(); play.disabled = false; play.textContent = 'Begin'; stats.hit('ready', 'Game loaded'); if (!params.has('test')) play.focus({ focusVisible: false } as FocusOptions);
  $('modes').hidden = false; menus = new Menus(game, (tier) => launch({ mode: 'timed', tier })); game.view = new Exploded(game, menus.all, menus.stamps); (window as unknown as { menus: Menus }).menus = menus;
  if (waiting) { for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => sound.start(), { once: true }); $('title').hidden = true; run(waiting); setTimeout(() => cover.classList.add('off'), 700); } setTimeout(() => { if (!waiting) cover.hidden = true; }, 0);
  /** Gamepad focus: along, or by rows in a grid. */
  const step = (d: number) => { const scr = [...document.querySelectorAll<HTMLElement>('.screen')].filter((s) => !s.hidden).pop(); if (!scr) return; const l = [...scr.querySelectorAll<HTMLElement>('button, select, input')].filter((b) => !(b as HTMLButtonElement).disabled && b.offsetParent), i = l.indexOf(document.activeElement as HTMLElement); const n = l[Math.max(0, Math.min(l.length - 1, i + d))]; n?.focus(); n?.scrollIntoView({ block: 'nearest' }); };
  let last = performance.now(); const loop = (t: number) => { requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; input.poll(); const on = document.activeElement as HTMLElement | null; if (game.mode !== 'play' && input.padMove) step(input.padMove); if (game.mode !== 'play' && input.padA && on && on.tagName === 'BUTTON' && on !== play) on.click(); else if (input.hit('Space', 'Enter') && game.mode === 'title' && !menus!.open && (!on || on === document.body || on === play)) begin(); const esc = input.hit('Escape', 'KeyP'); if (esc && menus!.close()) input.end(); else if (esc && !game.busy) { if (game.mode === 'pause') pause(false); else pause(true); } game.frame(Math.max(0, dt)); stats.watch(game); menus!.tick(); if (!params.has('test') && game.mode !== 'pause') r.auto(dt * 1000); }; requestAnimationFrame(loop); (window as unknown as { ready: boolean }).ready = true;
}
main().catch((e) => { console.error(e); stats.fault('start', e); const p = $('play') as HTMLButtonElement; p.textContent = 'Could not start'; const m = document.querySelector('#title p'); if (m) m.textContent = `Something went wrong: ${e instanceof Error ? e.message : e}. Check that your browser supports WebGL 2, then reload.`; });
