import * as THREE from 'three';
import { grown } from './sweep';
import { PROC } from './geo';
import { SPIN } from './geo4';
import { NOISE, look, prep } from './materials';
import type { BallState } from './physics';
import type { Critters } from './critters';
import type { Prop, Props } from './props';
import type { Rect } from './street';
import type { Traffic } from './traffic';
import { TAU, clamp, damp, lerp, mulberry, smooth } from './util';

/** Everywhere the ball can go in the last tier. */
export const CITY: Rect = { x0: -228, x1: 228, z0: -318, z1: 100 };
/** The crew's base camp, just over the garden's back fence. They have been there all along. */
export const CREW = new THREE.Vector3(1, 0, 25);
export const STUDIO = new THREE.Vector3(172, 0, -122);
const RAIL_Z = -141, DOWN: Rect = { x0: -134, x1: 158, z0: -312, z1: -174 };
type Kind = 'road' | 'rail' | 'blocks';
/** Strips of ground: centre, half length, half width, turn. */
const STRIPS: { x: number; z: number; l: number; w: number; a: number; kind: Kind }[] = [
  { x: (DOWN.x0 + DOWN.x1) / 2, z: (DOWN.z0 + DOWN.z1) / 2, l: (DOWN.x1 - DOWN.x0) / 2, w: (DOWN.z1 - DOWN.z0) / 2, a: 0, kind: 'blocks' },
  { x: 0, z: RAIL_Z, l: 240, w: 3, a: 0, kind: 'rail' },
  { x: 62, z: -82.5, l: 164, w: 6, a: 0, kind: 'road' }, { x: 38, z: -110, l: 140, w: 6, a: 0, kind: 'road' }, { x: 0, z: 55, l: 226, w: 6, a: 0, kind: 'road' },
  { x: -84.5, z: -52, l: 124, w: 5, a: Math.PI / 2, kind: 'road' }, { x: 84.5, z: -52, l: 124, w: 5, a: Math.PI / 2, kind: 'road' }, { x: 178, z: -90, l: 146, w: 6, a: Math.PI / 2, kind: 'road' },
  { x: -18, z: -132, l: 73, w: 6, a: Math.atan2(150, 24), kind: 'road' }, // the avenue to the water tower: the sight line from the blanket
];
export function townRoads(root: THREE.Object3D) {
  STRIPS.forEach((s, i) => {
    const g = new THREE.PlaneGeometry(s.l * 2, s.w * 2, 24, 4); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1.2 - i * 0.12, polygonOffsetUnits: -1.2 - i * 0.12 });
    prep(m, 'town-' + s.kind + (s.kind === 'blocks' ? '' : s.w), (k) => { k.vertexShader = k.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      const body = s.kind === 'road' ? `float e = ${s.w.toFixed(1)} - abs(w.y); float n = fbm3(vec3(w * .5, 1.)); float mk = step(abs(w.y), .1) * step(.5, fract(w.x / 5.)); vec3 tar = vec3(.105, .098, .1) * (.75 + .5 * n); tar = mix(tar, vec3(.6, .55, .45), mk * .7); vec3 slab = vec3(.42, .345, .26) * (.8 + .36 * n) * (1. - .3 * step(.93, fract(w.x / 1.4))); diffuseColor.rgb = mix(slab, tar, step(1.9, e)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52, .47, .39), step(1.65, e) * step(e, 1.9));`
        : s.kind === 'rail' ? `float n = fbm3(vec3(w * 2., 1.)); vec3 c = vec3(.3, .25, .2) * (.6 + .8 * n); c = mix(c, vec3(.13, .08, .05), step(fract(w.x / 1.1), .32) * step(abs(w.y), 1.9)); c = mix(c, vec3(.55, .5, .46), step(abs(abs(w.y) - 1.35), .1)); diffuseColor.rgb = c;`
        : `vec2 p = w + vec2(${((DOWN.x0 + DOWN.x1) / 2).toFixed(1)}, ${((DOWN.z0 + DOWN.z1) / 2).toFixed(1)}); float n = fbm3(vec3(p * .3, 1.)); float ez = abs(mod(p.y + 211. + 16., 32.) - 16.), ex = abs(mod(p.x + 108. + 24., 48.) - 24.); float r = max(step(ez, 3.6), step(ex, 2.1)); float mk = step(ez, .12) * step(.5, fract(p.x / 5.)) * step(2.1, ex); vec3 tar = vec3(.105, .098, .1) * (.75 + .5 * n); tar = mix(tar, vec3(.6, .55, .45), mk * .7); vec3 slab = mix(vec3(.4, .33, .25), vec3(.47, .4, .31), h31(vec3(floor(p / 2.4), 1.))) * (.8 + .36 * n); diffuseColor.rgb = mix(slab, tar, r);`;
      k.fragmentShader = k.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}`).replace('#include <map_fragment>', `vec2 w = vW.xz; ${body}`); });
    const k = new THREE.Mesh(g, m); k.position.set(s.x, 0.0002, s.z); k.rotation.y = s.a; k.receiveShadow = true; root.add(k);
  });
}
/** Distance from a point to the edge of the nearest road, rail or paved block; negative when on it. */
function clearOf(x: number, z: number) { let d = 1e9; for (const s of STRIPS) { const c = Math.cos(s.a), n = Math.sin(s.a), dx = x - s.x, dz = z - s.z; const u = dx * c - dz * n, w = dx * n + dz * c; d = Math.min(d, Math.max(Math.abs(u) - s.l, Math.abs(w) - s.w)); } return d; }

export interface Town { blimp: Prop; heli: Prop; studio: Prop; spinners: Prop[] }
export function town(P: Props, C: Critters, T: Traffic, clearView: (x: number, z: number) => boolean): Town {
  const R = mulberry(5150); const busy: [number, number, number][] = [[CREW.x, CREW.z, 20], [STUDIO.x, STUDIO.z, 26]];
  const at = (key: string, x: number, z: number, o: Parameters<Props['add']>[3] = {}, k = 0.8) => { const p = P.add(key, x, z, { scale: 1, yaw: 0, ...o }); if (!o.base) busy.push([x, z, p.type.item.trunk ? 1.2 : p.rad * k]); return p; };
  // houses: three rows north of the shops, a street to the south, and the far ends of Main Street
  const H = ['house_a', 'house_b', 'house_c']; let h = 0; const house = (x: number, z: number, yaw: number) => { if (Math.abs(Math.abs(x) - 84.5) < 11.5 || !clearView(x + 4, z) || !clearView(x - 4, z)) return; at(H[h++ % 3], x, z, { yaw }); };
  for (let row = 0; row < 3; row++) for (let i = -4; i <= 10; i++) { const x = i * 19 + (row % 2) * 8 + R() * 2; if (x > 160) continue; house(x, [-69.5, -96.2, -123.5][row], row % 2 ? Math.PI : 0); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { house(s * (99 + i * 17), -46, 0); house(s * (99 + i * 17), -9, Math.PI); }
  for (let i = -10; i <= 10; i++) { const x = i * 19 + R() * 3; if (Math.abs(x) > 14) house(x, 68.5, Math.PI); if (Math.abs(x) > 24 && Math.abs(x + 128) > 18 && Math.abs(x - 125) > 20) house(x, 41.5, 0); }
  // downtown
  const B = 'ABCDEFGH'; let n = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) { const x = i * 24 - 120, z = -195 - j * 32; if (Math.hypot(x + 31, z + 215) < 24 || (j === 0 && !clearView(x, z)) || (x === 72 && j === 1)) continue; const c = B[(i * 3 + j * 5) % 8], wide = c < 'C'; at('building_' + c.toLowerCase(), x, z, { yaw: Math.floor(R() * 4) * Math.PI / 2, scale: wide ? 0.62 + R() * 0.06 : c === 'E' || c === 'F' ? 0.68 + R() * 0.1 : 0.74 + R() * 0.26 }); n++; }
  at('water_tower', -31, -215, { yaw: 0.4 }).grab = 31; at('town_hall', 4, -179, {}); at('crane', 72, -227, { yaw: 0.7 }); const blimp = P.add('blimp', 35, -170, { base: 23, yaw: 0.35, scale: 1 });
  // landmarks
  const mill = [at('windmill', -188, 34, { yaw: 0.5 }), at('windmill', 196, 72, { yaw: -2.4 }), at('windmill', -196, -38, { yaw: 0.9 })];
  at('church', 125, 28, { yaw: Math.PI }); at('lighthouse', 208, -28, { yaw: -1 }); at('big_gnome', -128, 34, { yaw: 2.6 }); at('big_duck', -158, 80, { yaw: 2.2 }); at('big_donut', 118, -66, { tilt: new THREE.Euler(1.25, 0.4, 0) }); at('fuel_station', 0, 69, { yaw: Math.PI }); at('billboard', -23, -58, { yaw: 0.1 }); at('station', 58, -150.5, { yaw: 0 }); at('stadium', -181, -232, {});
  at('circus_tent', -146, -92, { yaw: 0.4 }); const wheel = at('ferris_wheel', -196, -106, { yaw: 0.95 }); for (let i = 0; i < 7; i++) { const a = 0.4 + i * 0.42; at('market_stall', -146 + Math.cos(a) * 24, -92 + Math.sin(a) * 24, { yaw: -a + Math.PI / 2 }); at('balloons', -146 + Math.cos(a + 0.2) * 23, -92 + Math.sin(a + 0.2) * 23, { scale: 1.6 }); } for (const [x, z] of [[-168, -118], [-122, -118], [-174, -76]]) at('tent', x, z, { scale: 2.4, yaw: R() * 6 });
  const studio = P.add('studio', STUDIO.x, STUDIO.z, { yaw: -1.05, scale: 1 }); for (const [x, z] of [[70, -96], [-112, -30], [122, -182], [-66, -252], [62, 34], [-44, 78], [150, 40], [-196, -160]]) at('hot_air_balloon', x, z, { base: 6 + R() * 9, yaw: R() * 6, scale: 0.8 + R() * 0.35 });
  // the documentary crew: vans behind, then the kit, all pointing at the garden
  for (const [k, x, z, y] of [['ob_van', -10.5, 32.5, 1.9], ['ob_van', 13.5, 32.2, -1.7], ['truck', 2, 34, 1.57], ['camera_crane', 7.4, 26.4, Math.PI - 0.15], ['film_camera', -8.4, 22.4, Math.PI + 0.1], ['film_camera', 8.2, 22.2, Math.PI - 0.1], ['film_light', -6, 23.5, 2.8], ['film_light', 10.4, 22.6, 3.5], ['film_light', 0.4, 26.4, 3.1], ['directors_chair', 0.2, 23.6, Math.PI], ['directors_chair', 1.4, 23.9, Math.PI - 0.3], ['directors_chair', -1.1, 24, Math.PI + 0.3], ['cafe_table', -7.4, 28, 0], ['crate', -4.6, 28.6, 0.4], ['crate', -3.6, 29, 1.2], ['crate', 4.4, 29, 0.2], ['suitcase', 5.4, 28.6, 0.9], ['tent', -14, 26, 1.5], ['bbq', -8.8, 26.6, 0]] as const) P.add(k, x, z, { yaw: y, scale: 1 });
  const crew = (key: string, x: number, z: number, o: Parameters<Critters['add']>[3] = {}) => C.add(key, x, z, { yaw: Math.PI, range: 0, town: true, ...o }); crew('cameraman', -1.9, 21.9, { behave: 'film' }); crew('cameraman', 5.6, 22, { behave: 'film', size: 0.95 }); crew('boom', 1.7, 21.4, { behave: 'film' }); crew('director', 0.1, 22.2, { behave: 'film' }); crew('producer', -4.8, 25.6, { range: 2.2 }); crew('runner', 3.4, 26, { range: 3 }); crew('runner', -7, 27, { range: 2.4, size: 0.95 }); crew('producer', 63, -132, { range: 4 }); crew('cameraman', 60, -134, { behave: 'film' }); crew('boom', 57.5, -134, { behave: 'film' }); at('ob_van', 66, -133.4, { yaw: 1.2 });
  // residents, and three elephants who have seen this sort of act before
  const CL = ['#d9574a', '#4f9aa0', '#e3b04b', '#7d9a55', '#8a6fa8', '#5f7fb0', '#f0e2c4'], SK = ['#ffffff', '#e6d6cc', '#c4a898', '#9a7a6c', '#745a50']; for (let i = 0; i < 26; i++) { const z = [-76, -89, -103.5, -117, 48.5, 61.5][i % 6], x = -72 + R() * 215; C.add(i % 2 ? 'shopper' : 'shopper_w', x, z, { town: true, range: 5, tint: { cloth: new THREE.Color(CL[Math.floor(R() * 7)]), skin: new THREE.Color(SK[Math.floor(R() * 5)]) } }); }
  C.add('mayor', 4, -160, { town: true, range: 3, yaw: 0 }); C.add('ringmaster', -133, -74, { town: true, range: 3 }); C.add('strongman', -150, -72, { town: true, range: 2 }); C.add('strongman', -118, -112, { town: true, range: 2, size: 0.95 }); C.add('horseman', 112, 42, { town: true, range: 16 });
  for (const [x, z, s] of [[-122, -84, 1], [-127, -106, 0.92], [-160, -64, 1.06], [-112, -96, 0.6]]) C.add('elephant', x, z, { town: true, range: 9, size: s });
  // trees fill whatever is left
  const TK = ['tree_a', 'tree_b', 'tree_c', 'tree_d']; let k = 0, t = 0; while (k < 210 && t++ < 6000) { const x = CITY.x0 + 6 + R() * (CITY.x1 - CITY.x0 - 12), z = CITY.z0 + 6 + R() * (CITY.z1 - CITY.z0 - 12); if ((x > -88 && x < 88 && z > -60 && z < 24) || clearOf(x, z) < 2.4 || (Math.abs(z + 28) < 14) || !clearView(x, z) || busy.some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < (q + 2.6) ** 2)) continue; const key = TK[Math.floor(R() * 4)]; at(key, x, z, { scale: (8 + R() * 6) / P.type(key).item.size, base: -0.12, yaw: R() * 6 }); busy[busy.length - 1][2] = 2.6; k++; }
  // traffic on the back roads, and the 4:10
  const V = ['car_a', 'taxi', 'suv', 'bus', 'car_b', 'pickup', 'truck', 'sports_car']; let c = 0; for (const [z, x0, x1, m] of [[-82.5, -98, 222, 9], [-110, -98, 174, 7], [55, -222, 222, 12], [-211, -130, 154, 8], [-243, -130, 154, 7]] as const) for (let i = 0; i < m; i++) { const dir = i % 2 ? 1 : -1, x = x0 + (x1 - x0) * (i + R() * 0.7) / m; T.add(P.add(V[c++ % 8], x, z + (dir > 0 ? 1.8 : -1.8), { yaw: dir * Math.PI / 2, scale: 1 }), dir, x0, x1); }
  for (let i = 0; i < 6; i++) T.add(P.add(i ? 'carriage' : 'locomotive', -40 - i * 18.4 + (i ? 0.6 : 0), RAIL_Z, { yaw: Math.PI / 2, scale: 1 }), 1, -226, 226, 11);
  const heli = P.add('helicopter', 24, 62, { base: 26, scale: 1, yaw: 0 }); return { blimp, heli, studio, spinners: [wheel, ...mill, heli] };
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qs = new THREE.Quaternion(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), e = new THREE.Euler();
/** Rotor blades, sails, the big wheel, and the crew's helicopter. */
export class Movers {
  private spin: { p: Prop; mesh: THREE.Mesh; hub: THREE.Vector3; axis: THREE.Vector3; k: number; speed: number; a: number }[] = []; metro = false; private a = 2; private age = 0; private vel = new THREE.Vector3(); /** seconds the helicopter has been following him */ chase = 0;
  constructor(root: THREE.Object3D, private t: Town, private local: (p: Prop, out: THREE.Matrix4) => THREE.Matrix4) {
    for (const p of t.spinners) { const key = p.type.item.key, S = SPIN[key], raw = PROC[key](); raw.computeBoundingBox(); const c: THREE.Vector3 = raw.userData.center, z = raw.boundingBox!.getSize(new THREE.Vector3()), k = 1 / Math.max(z.x, z.y, z.z); const mesh = new THREE.Mesh(S.geo(), look('paint')); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; root.add(mesh); this.spin.push({ p, mesh, hub: new THREE.Vector3(...S.hub).sub(c).multiplyScalar(k), axis: new THREE.Vector3(...S.axis), k, speed: S.speed, a: Math.random() * TAU }); }
  }
  update(dt: number, time: number, b: BallState, live: boolean) {
    const { blimp, heli } = this.t; if (blimp.state === 'idle') { blimp.p.x = 35 + Math.sin(time * 0.03) * 9; blimp.pp.copy(blimp.p); }
    if (heli.state === 'idle') { // circles him for the wide shot, then comes down for the close-up
      if (live) { this.age += dt; const near = Math.hypot(heli.p.x - b.p.x, heli.p.z - b.p.z); if (near < b.r * 5) this.chase += dt; const dip = smooth(16, 26, this.chase); this.a += dt * lerp(0.35, 0.2, dip); const d = b.r * lerp(3.3, 0.6, dip), y = b.r * lerp(2.7, 1.5, dip); v.set(b.p.x + b.v.x * 0.5 + Math.sin(this.a) * d, y + Math.sin(time * 1.3) * 0.5, b.p.z + b.v.z * 0.5 + Math.cos(this.a) * d).sub(heli.p); const sp = Math.max(26, b.r * 13); if (v.length() > sp) v.setLength(sp); }
      else v.set(24 + Math.sin(time * 0.12) * 50, 26 + Math.sin(time * 0.7), 74 + Math.cos(time * 0.12) * 18).sub(heli.p).multiplyScalar(0.5);
      this.vel.set(damp(this.vel.x, v.x, 1.8, dt), damp(this.vel.y, v.y, 1.8, dt), damp(this.vel.z, v.z, 1.8, dt)); heli.p.addScaledVector(this.vel, dt); heli.p.y = Math.max(heli.p.y, 4); heli.pp.copy(heli.p); const yaw = Math.atan2(b.p.x - heli.p.x, b.p.z - heli.p.z), fw = clamp((this.vel.x * Math.sin(yaw) + this.vel.z * Math.cos(yaw)) * 0.012, -0.3, 0.3), sd = clamp((this.vel.x * Math.cos(yaw) - this.vel.z * Math.sin(yaw)) * -0.012, -0.35, 0.35); heli.q.slerp(qs.setFromEuler(e.set(fw + 0.12, yaw, sd, 'YXZ')), 1 - Math.exp(-dt * 3)); heli.pq.copy(heli.q);
    }
  }
  render(dt: number, ballP: THREE.Vector3, ballQ: THREE.Quaternion, r: number) {
    for (const s of this.spin) { const p = s.p; s.mesh.visible = p.state !== 'buried' && r > 0.05 && (this.metro || p.type.item.tier < 5); if (!s.mesh.visible) continue; s.a += dt * s.speed * (p.state === 'stuck' && s.speed > 5 ? 0.6 : 1); if (p.state === 'stuck') { s.mesh.matrix.compose(ballP, ballQ, s3.setScalar(1)).multiply(this.local(p, m4)).multiply(m4.compose(v.copy(s.hub), qs.setFromAxisAngle(s.axis, s.a), s3.setScalar(s.k))); s.mesh.matrixWorldNeedsUpdate = true; continue; } v.copy(p.p); q.copy(p.q); const g = grown(p.p.x, p.p.z, p.type.item.tier); v.add(s3.copy(s.hub).multiplyScalar(p.s).applyQuaternion(q)); v.set(p.p.x + (v.x - p.p.x) * g, v.y * g, p.p.z + (v.z - p.p.z) * g); q.multiply(qs.setFromAxisAngle(s.axis, s.a)); s.mesh.matrix.copy(m4.compose(v, q, s3.setScalar(Math.max(p.s * s.k * g, 1e-6)))); s.mesh.matrixWorldNeedsUpdate = true; }
  }
}
