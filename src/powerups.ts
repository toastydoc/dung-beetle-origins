import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Build } from './geo';
import { BEND, U, look, type Look } from './materials';
import type { Particles } from './particles';
import type { BallState } from './physics';
import type { Props } from './props';
import { TAU, clamp, damp, lerp, rnd } from './util';
import { limits } from './world';

export type PowerKey = 'espresso' | 'magnet' | 'mindset';
export interface Power { key: PowerKey; name: string; desc: string; effect: string; dur: number; color: string }
export const POWERS: Record<PowerKey, Power> = {
  espresso: { key: 'espresso', name: 'Espresso', desc: 'A single shot. For a beetle, a swimming pool.', effect: 'Faster', dur: 9, color: '#ff8a3c' },
  magnet: { key: 'magnet', name: 'Magnet', desc: 'Nobody is sure how they work. Especially on cheese.', effect: 'Pulls things in', dur: 8, color: '#8fd4ff' },
  mindset: { key: 'mindset', name: 'Growth Mindset', desc: 'Episode 12. Nothing has changed physically.', effect: 'Grabs bigger things', dur: 9, color: '#ffe27a' },
};
const MODEL: Record<PowerKey, () => [Build, Look][]> = {
  espresso: () => { const cup = [[0, -0.3], [0.2, -0.3], [0.3, -0.18], [0.37, 0.12], [0.39, 0.3], [0.35, 0.3], [0.33, 0.12], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)); const sau = [[0, -0.4], [0.3, -0.4], [0.62, -0.28], [0.6, -0.25], [0.28, -0.34], [0, -0.34]].map(([x, y]) => new THREE.Vector2(x, y));
    return [[new Build().add(new THREE.LatheGeometry(cup, 40), '#e4572e').add(new THREE.LatheGeometry(sau, 40), '#fff1d8').add(new THREE.TorusGeometry(0.14, 0.04, 12, 28), '#e4572e', [0.46, 0.05, 0]).add(new THREE.CylinderGeometry(0.345, 0.345, 0.03, 36), (p, c) => c.set(Math.hypot(p.x, p.z) > 0.27 ? '#c98544' : '#3a1a0c'), [0, 0.2, 0]), 'gloss']]; },
  magnet: () => { /* the horseshoe sort: red, with bare steel ends */ const b = new Build(), arc = new THREE.TorusGeometry(0.3, 0.125, 20, 40, Math.PI); b.add(arc, '#d42a20', [0, 0.1, 0]); for (const x of [-0.3, 0.3]) b.add(new THREE.CylinderGeometry(0.125, 0.125, 0.26, 28), '#d42a20', [x, -0.03, 0]).add(new THREE.CylinderGeometry(0.128, 0.128, 0.24, 28), '#dfe6ec', [x, -0.28, 0]);
    return [[b, 'gloss']]; },
  mindset: () => [[new Build().ball('#ffc94a', [0, 0.22, 0], [0.25, 0.27, 0.23], [0, 0, 0], 28).ball('#fff6de', [0.17, 0.25, 0.08], [0.15, 0.15, 0.14], [0, 0, 0.4], 22).ball('#4a2d14', [0.3, 0.28, 0.12], [0.035, 0.07, 0.07], [0, 0, 0], 14).limb('#ffc94a', [-0.05, 0.12, 0], [-0.09, -0.42, 0], 0.095, 0.085, 18).ball('#fff6de', [-0.092, -0.49, 0], [0.075, 0.04, 0.075]), 'gloss']],
};
interface Drop { power: Power; g: THREE.Group; model: THREE.Group; p: THREE.Vector3; size: number; age: number }
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), col = new THREE.Color();

/** Glowing pickups that appear ahead of the ball, sized to it, one or two at a time. */
export class Powerups {
  drops: Drop[] = []; active = new Map<PowerKey, number>(); private bag: PowerKey[] = []; private next = 9; private geos = new Map<PowerKey, [THREE.BufferGeometry, Look][]>(); still = false; taken = 0; /** share of the usual wait between them */ rate = 1;
  /** A copy of one, for the log. */ model(k: PowerKey) { const g = new THREE.Group(); for (const [geo, l] of this.geos.get(k)!) g.add(new THREE.Mesh(geo, look(l))); return g; }
  private beamG = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0); private discG = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  constructor(private root: THREE.Object3D, private props: Props, private fx: Particles) { for (const k of Object.keys(MODEL) as PowerKey[]) this.geos.set(k, MODEL[k]().map(([b, l]) => [b.done(), l])); }
  on(k: PowerKey) { return this.active.has(k); }
  /** Fraction of time left, or 0. */
  left(k: PowerKey) { return (this.active.get(k) ?? 0) / POWERS[k].dur; }
  private glow(color: string, frag: string) { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 0 }, uGB: U.uGB, uGR: U.uGR }, vertexShader: BEND + 'varying vec3 q; varying float f; void main(){ q = position; vec4 m = toGlobe(modelViewMatrix * vec4(position, 1.)); f = abs(dot(normalize(normalMatrix * normal), normalize(-m.xyz))); gl_Position = projectionMatrix * m; }', fragmentShader: `uniform vec3 c; uniform float a; varying vec3 q; varying float f; void main(){ ${frag} }` }); }
  spawn(key: PowerKey, x: number, z: number, r: number) {
    const power = POWERS[key], size = r * 1.7, g = new THREE.Group(), model = new THREE.Group(); for (const [geo, l] of this.geos.get(key)!) { const m = new THREE.Mesh(geo, look(l)); m.castShadow = true; model.add(m); }
    const beam = new THREE.Mesh(this.beamG, this.glow(power.color, 'float h = 1. - q.y; gl_FragColor = vec4(c * 1.35, a * ' + (key === 'magnet' ? '.22' : '.5') + ' * h * h * pow(smoothstep(.05, 1., f), 1.6));')); beam.scale.set(0.62, 3.6, 0.62); const disc = new THREE.Mesh(this.discG, this.glow(power.color, 'float d = length(q.xz); gl_FragColor = vec4(c * 1.5, a * (smoothstep(.86, .93, d) * smoothstep(1., .96, d) * .95 + .3 * (1. - d)));')); disc.scale.setScalar(0.72); disc.position.y = 0.05;
    for (const m of [beam, disc]) m.frustumCulled = false; g.add(model, beam, disc); g.position.set(x, 0, z); g.scale.setScalar(1e-6); this.root.add(g); const d: Drop = { power, g, model, p: new THREE.Vector3(x, 0, z), size, age: 0 }; this.drops.push(d); return d;
  }
  private lines: THREE.Mesh | null = null; private pull = 0;
  /** Lines of force round the ball while the magnet is on, with the pull running inwards along them. */
  field(p: THREE.Vector3, r: number, dt: number, time: number) {
    if (!this.lines) { const parts: THREE.BufferGeometry[] = []; for (let i = 0; i < 9; i++) for (const L of [1.7, 2.5]) { const a = (i / 9) * TAU + (L > 2 ? 0.35 : 0), t0 = Math.asin(Math.sqrt(1 / L)), pts = Array.from({ length: 25 }, (_, k) => { const t = lerp(t0, Math.PI - t0, k / 24), d = L * Math.sin(t) ** 2; return new THREE.Vector3(Math.sin(t) * d * Math.cos(a), Math.cos(t) * d, Math.sin(t) * d * Math.sin(a)); }); parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.016, 5)); }
      const m = this.glow(POWERS.magnet.color, 'float h = 1. - abs(q.y) * .9; gl_FragColor = vec4(c * 1.5, a * (.16 + .84 * smoothstep(.72, 1., fract(length(q) * 1.6 + t))) * clamp(h + .35, 0., 1.));'); m.uniforms.t = { value: 0 }; m.fragmentShader = 'uniform float t; ' + m.fragmentShader; m.blending = THREE.AdditiveBlending; this.lines = new THREE.Mesh(mergeGeometries(parts)!, m); this.lines.frustumCulled = false; this.root.add(this.lines); }
    this.pull = damp(this.pull, this.on('magnet') ? 1 : 0, 6, dt); const l = this.lines; l.visible = this.pull > 0.01; if (!l.visible) return; const u = (l.material as THREE.ShaderMaterial).uniforms; u.a.value = this.pull * 0.8; u.t.value = this.still ? 0 : (time * 1.5) % 1; l.position.copy(p); l.scale.setScalar(r); l.rotation.set(0.42, time * (this.still ? 0 : 0.5), 0.2);
  }
  /** End everything at once and clear the field. */
  clear(end: (p: Power) => void) { for (const k of [...this.active.keys()]) { this.active.delete(k); end(POWERS[k]); } for (const d of [...this.drops]) this.remove(d); }
  private remove(d: Drop) { this.root.remove(d.g); for (const m of d.g.children) if (m instanceof THREE.Mesh) (m.material as THREE.Material).dispose(); this.drops.splice(this.drops.indexOf(d), 1); }
  /** Find open ground ahead of the player that the ball can actually reach. */
  private place(b: BallState, yaw: number) {
    const lim = this.props.limit(b.r), L = limits(b.r), m = b.r * 1.6;
    for (let i = 0; i < 24; i++) { const a = yaw + rnd(-1, 1) * (0.5 + i * 0.12), d = b.r * rnd(11, 19); const x = b.p.x + Math.sin(a) * d, z = b.p.z + Math.cos(a) * d; if (x < L.x0 + m || x > L.x1 - m || z < L.z0 + m || z > L.z1 - m) continue;
      if (this.drops.some((o) => Math.hypot(o.p.x - x, o.p.z - z) < b.r * 8)) continue; if (this.props.all.some((p) => p.state !== 'stuck' && p.state !== 'buried' && p.grab >= lim && Math.hypot(p.p.x - x, p.p.z - z) < p.rad + b.r * 2)) continue;
      if (!this.bag.length) this.bag = (['espresso', 'magnet', 'mindset'] as PowerKey[]).sort(() => Math.random() - 0.5); this.spawn(this.bag.pop()!, x, z, b.r); return true; }
    return false;
  }
  update(dt: number, b: BallState, yaw: number, time: number, playing: boolean, take: (p: Power) => void, end: (p: Power) => void) {
    if (playing && (this.next -= dt) <= 0) this.next = this.drops.length < (this.rate < 1 ? 3 : 2) && this.place(b, yaw) ? rnd(11, 16) * this.rate : 0.6;
    for (const [k, t] of this.active) { if (t - dt <= 0) { this.active.delete(k); end(POWERS[k]); } else this.active.set(k, t - dt); }
    for (const d of [...this.drops]) { d.age += dt; const dist = Math.hypot(d.p.x - b.p.x, d.p.z - b.p.z); if (d.size < b.r * 0.75 || dist > b.r * 55) { this.remove(d); this.next = Math.min(this.next, 1.5); continue; }
      const e = clamp(d.age / 0.45), pop = 1 + 2.7 * (e - 1) ** 3 + 1.7 * (e - 1) ** 2; d.g.scale.setScalar(Math.max(1e-6, d.size * pop)); d.model.position.y = 0.72 + (this.still ? 0 : Math.sin(time * 2.3 + d.p.x * 40) * 0.07); d.model.rotation.set(0.12, time * 1.3, 0); for (const m of d.g.children) if (m instanceof THREE.Mesh) (m.material as THREE.ShaderMaterial).uniforms.a.value = e * (0.88 + 0.12 * Math.sin(time * 3));
      if (Math.random() < dt * 9) { const a = rnd(TAU); this.fx.emit(v.set(d.p.x + Math.cos(a) * d.size * 0.6, d.size * 0.1, d.p.z + Math.sin(a) * d.size * 0.6), v2.set(0, d.size * rnd(0.7, 1.3), 0), d.size * rnd(0.03, 0.06), rnd(0.7, 1.2), col.set(d.power.color).multiplyScalar(1.6), 1, 0, true); }
      if (dist < b.r + d.size * 0.5 && b.p.y < b.r + d.size * 1.6 && d.age > 0.3) { this.remove(d); this.taken++; this.active.set(d.power.key, d.power.dur); this.fx.burst(v.set(d.p.x, d.size * 0.7, d.p.z), b.r * 0.9, 26, d.power.color, true, 1.3); take(d.power); } }
    // a trail in the colour of whatever he is on
    for (const k of this.active.keys()) if (Math.random() < dt * 26) { const a = rnd(TAU), h = rnd(-0.5, 1); this.fx.emit(v.set(b.p.x + Math.cos(a) * b.r * 1.05, b.p.y + h * b.r, b.p.z + Math.sin(a) * b.r * 1.05), v2.set(0, b.r * rnd(0.6, 2), 0), b.r * rnd(0.04, 0.1), rnd(0.4, 0.8), col.set(POWERS[k].color).multiplyScalar(1.6), 1, 0, true); }
  }
}
