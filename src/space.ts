import * as THREE from 'three';
import './geo8';
import type { Critters } from './critters';
import { NOISE, SUN, prep } from './materials';
import type { Prop, Props } from './props';
import type { Rect } from './street';
import { TAU, clamp, lerp, mulberry, smooth } from './util';

/** Outside. Bigger things are further out, so whatever size he is there is something ahead of him he can just manage. */
const R1 = 190000000, MID = 13000; export const SPACE: Rect = { x0: -R1, x1: R1, z0: -R1, z1: R1 };
/** Every size band: item, smallest and largest it comes (km), how often. */
const KINDS: [string, number, number, number][] = [
  ['asteroid', 28, 420, 5], ['moonlet', 40, 300, 4], ['comet', 50, 700, 3], ['probe', 36, 110, 1.6], ['saucer', 40, 200, 2], ['sock', 30, 130, 3], ['golf', 30, 90, 1.6], ['toolbag', 34, 90, 1.2], ['balloon_l', 45, 150, 1.4], ['teapot_sp', 50, 90, 1.4], ['cheese_moon', 110, 240, 1], ['services', 130, 260, 1],
  ['planet_moss', 130, 1300, 2.6], ['planet_sand', 130, 1300, 2.6], ['planet_ice', 130, 1500, 2.6], ['planet_plum', 300, 1900, 2.6], ['planet_hot', 150, 900, 1], ['planet_blue', 250, 900, 0.7], ['dice', 500, 1300, 0.6], ['belt', 320, 700, 0.5],
  ['star_red', 1100, 4200, 3], ['star_gold', 1500, 5200, 3], ['star_blue', 2000, 6500, 2.6], ['nebula_a', 2200, 8000, 2.2], ['nebula_b', 2200, 8000, 2.2], ['pulsar', 1800, 4600, 1.2], ['white_dwarf', 1700, 3800, 1.2], ['dipper_big', 3200, 6000, 0.6], ['dipper_small', 1300, 2600, 0.6], ['supernova', 2400, 6500, 1.3], ['black_hole', 2600, 6500, 1.1],
  ['galaxy_a', 4600, 26000, 3.4], ['galaxy_b', 4600, 26000, 3], ['galaxy_c', 4600, 22000, 2], ['galaxy_d', 4600, 26000, 3], ['dark_matter', 5000, 11000, 0.8], ['latte', 7000, 13000, 0.5], ['multiverse', 7000, 13000, 0.6], ['edge', 9000, 15000, 0.5],
];
/** The ones with names, in the order he will be able to manage them. */
const HEROES: [string, number][] = [['planet_tiny', 0.7], ['planet_hot', 1.6], ['planet_red', 2.9], ['planet_cloud', 4.3], ['planet_blue', 5.4], ['belt', 0.2], ['planet_side', 1.9], ['planet_far', 3.4], ['planet_ring', 5], ['planet_big', 0.9]];

/** What he is rolling on, and what is on it. */
export class Space {
  land = new THREE.Group(); heroes: Prop[] = []; sun!: Prop; last!: Prop; sheet: THREE.Mesh;
  private u = { uO: { value: new THREE.Vector4() }, uLv: { value: new THREE.Vector4(1, 0, 0, 0) }, uK: { value: 0 }, uWave: { value: new THREE.Vector2(1, 0) }, uBig: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 1, 0)) }, uFade: { value: 1 }, uLit: { value: new THREE.Color('#ffd9a0') } }; private t = 0; private mat: THREE.MeshStandardMaterial;
  constructor(root: THREE.Object3D, private props: Props, C: Critters) {
    root.add(this.land); this.land.visible = false; this.mat = this.cloth(); this.sheet = new THREE.Mesh(this.geometry(), this.mat); this.sheet.receiveShadow = true; this.sheet.frustumCulled = false; this.sheet.renderOrder = -10; this.land.add(this.sheet); this.fill(C);
  }
  /** One big disc that travels with him: fine rings where he is, wide ones at the horizon. */
  private geometry() { const N = 128, M = 96, pos: number[] = [0, 0, 0], ix: number[] = []; for (let j = 0; j < M; j++) { const r = 0.14 * Math.pow(900 / 0.14, j / (M - 1)); for (let i = 0; i < N; i++) { const a = i / N * TAU; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (!j) ix.push(0, 1 + (i + 1) % N, 1 + i); else { const p = 1 + (j - 1) * N, q = p + N, n = (i + 1) % N; ix.push(p + i, p + n, q + i, p + n, q + n, q + i); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); return g; }
  /** The fabric of space, stitched in squares. It dips under anything heavy. */
  private cloth() {
    const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.85, fog: false });
    m.userData.sw = { value: 0 }; return prep(m, 'fabric', (s) => { Object.assign(s.uniforms, this.u, { uGR: { value: 0 } });
      const dip = `uniform vec4 uO, uBig[10]; float dip(vec2 w){ float h = smoothstep(uO.w * .7, uO.w * 3.2, length(w - uO.xz)) * uO.w * .11; for (int i = 0; i < 10; i++) { vec4 b = uBig[i]; if (b.w > 0.) h = min(h, uO.w * .11 * smoothstep(b.z * .45, b.z * 1.9, length(w - b.xy))); } return h; }`;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vL; ${dip}`).replace('#include <beginnormal_vertex>', `vec2 wp = position.xz * uO.w; float e0 = max(uO.w * .03, length(wp) * .03); vec3 objectNormal = normalize(vec3(dip(wp + uO.xz - vec2(e0, 0.)) - dip(wp + uO.xz + vec2(e0, 0.)), 2. * e0, dip(wp + uO.xz - vec2(0., e0)) - dip(wp + uO.xz + vec2(0., e0))));`).replace('#include <begin_vertex>', 'vL = position.xz * uO.w; vec3 transformed = vec3(position.x, dip(vL + uO.xz) / uO.w, position.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vL; uniform vec4 uLv; uniform vec2 uWave; uniform float uK, uFade, uTime; uniform vec3 uLit; ${dip}\n${NOISE}
        float gA = 1.; vec3 gG = vec3(0.);
        float grid(vec2 w, float cell, float px, float wd, out float al){ vec2 q = w / cell, d = abs(fract(q + .5) - .5); float t = min(d.x, d.y); al = (d.x < d.y ? q.y : q.x); float p = px / cell; return smoothstep(wd + p, max(wd - p, 0.), t) * min(1., wd * 2.2 / max(p, 1e-6) + .25) * smoothstep(.42, .14, p); }`)
        .replace('#include <color_fragment>', `vec2 w = vL + uO.xz; float R = uO.w, rd = length(vL), px = length(fwidth(vL)) * .7; float al, bl, cl; float g1 = grid(w, uLv.x, px, .011, al), g2 = grid(w, uLv.x * 4., px, .0065, bl), g3 = grid(w, uLv.x * 16., px, .0035, cl);
          float st1 = mix(.55, step(.3, fract(al * 14.)), smoothstep(.12, .04, px / uLv.x)), st2 = mix(.6, step(.3, fract(bl * 40.)), smoothstep(.04, .012, px / uLv.x)); float ln = max(g1 * st1 * (1. - uLv.y) * .75, max(g2 * st2 * mix(.75, 1., uLv.y), g3 * mix(.8, 1., uLv.y)));
          float hp = dip(w) / (R * .11); vec2 th = w / uLv.x * 46.; float tw = (sin(th.x * 6.283) * sin(th.y * 6.283)) * smoothstep(.5, .12, px / uLv.x * 46.); float n = fbm3(vec3(w / uLv.x * .23, 3.)), nb = fbm3(vec3(vL / R * .035 + uO.xz / (R * 28.), 8.));
          vec3 c = mix(vec3(.03, .032, .085), vec3(.075, .05, .13), smoothstep(.35, .7, nb)) * (1. + .35 * tw) * (.8 + .4 * n); c *= .45 + .55 * hp; diffuseColor.rgb = c;
          float wv = uWave.y * exp(-pow((rd / uWave.x - 1.) * 5., 2.)); float fade = exp(-rd / (R * 95.)); gG = uLit * ln * (.3 + .5 * (1. - hp)) * (.25 + .75 * fade) + vec3(.5, .62, 1.) * wv * (.25 + ln * 2.); gG += vec3(.10, .13, .3) * (1. - hp) * smoothstep(R * 3., R * 1.1, rd) * .5;
          float hz = smoothstep(R * 60., R * 520., rd); gA = max(mix(clamp(ln * .8 + wv * .5, 0., 1.), 1., uK), 0.) * (1. - hz) * uFade; diffuseColor.a = gA;`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gG;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .06; reflectedLight.indirectSpecular *= .15;'); });
  }
  private fill(C: Critters) {
    const R = mulberry(8181), P = this.props, taken: [number, number, number][] = [], free = (x: number, z: number, r: number) => taken.every(([a, b, c]) => Math.hypot(a - x, b - z) > (c + r) * 1.05); const flt = /comet|probe|saucer|toolbag|balloon|dipper|nebula|galaxy|supernova/;
    const put = (k: string, x: number, z: number, km: number) => { const s = km * 1000 / P.type(k).item.size; const p = P.add(k, x, z, { yaw: R() * TAU, scale: s, base: flt.test(k) ? km * 1000 * R() * 0.4 : 0 }); taken.push([x, z, km * 560]); return p; };
    const sa = Math.atan2(SUN.x, SUN.z); this.sun = P.add('sun', Math.sin(sa) * 27000000, Math.cos(sa) * 27000000, { yaw: sa + Math.PI, scale: 1 }); taken.push([this.sun.p.x, this.sun.p.z, 2600000]);
    for (const [k, a] of HEROES) { const km = P.type(k).item.size / 1000, d = km * 1000 / 0.105 + 500000; this.heroes.push(put(k, Math.sin(a) * d, MID + Math.cos(a) * d, km)); }
    const pick = (km: number) => { const l = KINDS.filter(([, a, b]) => km >= a && km <= b); let t = R() * l.reduce((s, e) => s + e[3], 0); for (const e of l) if ((t -= e[3]) <= 0) return e[0]; return l[0][0]; };
    // breakfast: a crowd of small things right where he comes out
    for (let i = 0, t = 0; i < 120 && t < 9000; t++) { const a = R() * TAU, d = Math.sqrt(R()) * 860000, x = Math.sin(a) * d, z = MID + Math.cos(a) * d, km = 30 + 62 * R() * R() + d / 30000; if (!free(x, z, km * 560)) continue; put(pick(km), x, z, km); i++; }
    for (let i = 0, t = 0; i < 620 && t < 30000; t++) { const a = R() * TAU, d = 760000 * Math.pow(R1 * 0.93 / 760000, Math.pow(R(), 0.92)), x = Math.sin(a) * d, z = MID + Math.cos(a) * d, km = d * (0.04 + 0.1 * R() ** 1.4) / 1000; if (!free(x, z, km * 560)) continue; put(pick(Math.max(31, km)), x, z, Math.max(31, km)); i++; }
    this.last = P.add('last_star', 0, R1 * 3, { yaw: 0, scale: 1 }); this.last.state = 'buried';
    const f = { metro: true, country: true, world: true, space: true }; const cast = (k: string, n: number, s0: number, s1: number) => { const size = C.add(k, 0, 0, f), base = size.scale; C.list.pop(); for (let i = 0; i < n; i++) { const km = s0 * Math.pow(s1 / s0, (i + R()) / n), d = Math.max(170000 + R() * 450000, km * 1000 / (0.09 + 0.05 * R())), a = R() * TAU; C.add(k, Math.sin(a) * d, MID + Math.cos(a) * d, { ...f, range: km * 2500, size: km * 1000 / base }); } };
    cast('astronaut', 13, 46, 330); cast('alien', 13, 90, 1500); cast('turtle', 1, 1500, 1500); cast('red_giant', 5, 2600, 9000); cast('worm', 4, 2200, 7000); cast('hunter', 2, 2600, 6500); cast('great_bear', 2, 2400, 6000); cast('centaur', 2, 2500, 6200);
  }
  /** Move the sheet with him, choose which squares are the right size, and find out what is heavy nearby. */
  update(dt: number, p: THREE.Vector3, r: number, seen: number, front: number) {
    const u = this.u; this.sheet.position.set(p.x, 0, p.z); this.sheet.scale.setScalar(r); u.uO.value.set(p.x, 0, p.z, r); const l = Math.log(r * 1.15) / Math.log(4), f = Math.floor(l); u.uLv.value.set(Math.pow(4, f), l - f, 0, 0); u.uK.value = seen; u.uWave.value.set(Math.max(front, 1), front ? 1.4 * smooth(0, 6 * r, front) : 0); this.mat.depthWrite = seen > 0.9; if ((this.t -= dt) > 0) return; this.t = 0.12;
    const near = this.props.all.filter((q) => q.state !== 'stuck' && q.type.item.tier === 8 && q.rad > r * 0.22 && q.p.y < q.rad * 1.4).map((q) => ({ q, d: Math.hypot(q.p.x - p.x, q.p.z - p.z) - q.rad })).sort((a, b) => a.d - b.d); u.uBig.value.forEach((b, i) => { const n = near[i]?.q; if (n) b.set(n.p.x, n.p.z, Math.min(n.rad, r * 6), 1); else b.w = 0; });
  }
  set fade(k: number) { this.u.uFade.value = k; } tint(c: THREE.Color) { this.u.uLit.value.copy(c); }
  /** The next thing worth pointing at. */
  next(p: THREE.Vector3, lim: number): Prop | null { let b: Prop | null = null, d = 1e30; for (const h of this.heroes) { if (h.state === 'stuck' || h.state === 'buried' || h.grab > lim * 1.15) continue; const k = Math.hypot(h.p.x - p.x, h.p.z - p.z); if (k < d) { d = k; b = h; } } return b; }
  /** Galaxies still out there. */
  far() { return this.props.all.filter((p) => (p.state === 'idle' || p.state === 'fixed') && p.type.item.key.startsWith('galaxy')); }
  /** Everything left comes to him, shrinking to fit as it arrives. True when there is nothing left. */
  gather(dt: number, t: number, p: THREE.Vector3, r: number, C: Critters) {
    let n = 0; const P = this.props; for (const q of P.all) { if (q.type.item.tier !== 8 || q === this.last || q.state === 'stuck' || q.state === 'buried') continue; n++; if (q.body) P.deactivate(q); const dx = p.x - q.p.x, dy = p.y - q.p.y, dz = p.z - q.p.z, d = Math.hypot(dx, dy, dz) || 1, v = Math.min(d, (r * 3 + d * 0.95) * dt * smooth(0, 3, t)), a = clamp(v * 0.45 / d, 0, 0.12); q.p.x += dx / d * v + dz * a; q.p.z += dz / d * v - dx * a; q.p.y += dy / d * v; q.pp.copy(q.p); const want = lerp(0.42, 1.0, (q.s * 7919) % 1) * r * 0.75, s = q.s > want ? Math.max(want, q.s * Math.exp(-dt * 1.4 * smooth(40, 6, d / r))) / q.s : 1; if (s < 1) { q.s *= s; q.rad *= s; q.grab *= s; q.vol *= s ** 3; } if (t > 11) q.state = 'buried'; }
    for (const c of C.list) if (c.space && c.mode === 'anim') { const dx = p.x - c.p.x, dz = p.z - c.p.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d, (r * 3 + d * 0.8) * dt * smooth(0, 3, t)); c.p.x += dx / d * v; c.p.z += dz / d * v; if (t > 11) c.mode = 'gone'; } return n === 0;
  }
}
