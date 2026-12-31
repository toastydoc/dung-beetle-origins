import * as THREE from 'three';
import { NOISE, look, prep } from './materials';
import { Build } from './geo';
import type { Critters } from './critters';
import type { Props } from './props';
import type { Traffic } from './traffic';
import { TAU, mulberry, rnd } from './util';

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** Everywhere the ball can go once it leaves the garden. */
export const TOWN: Rect = { x0: -82, x1: 82, z0: -56, z1: 16.5 };
export const STREET: Rect = { x0: -228, x1: 228, z0: -36.6, z1: -19.4 };
const ROAD = { z0: -33, z1: -23 }, SQUARE: Rect = { x0: 2.6, x1: 14.6, z0: -50, z1: -36.6 }, LANE: Rect = { x0: -9.2, x1: -2.6, z0: -62, z1: -36.6 }, GREEN: Rect = { x0: 18.5, x1: 40, z0: -19.4, z1: -3 }, PARK: Rect = { x0: -40, x1: -18.5, z0: -19.4, z1: -3 };
const inside = (r: Rect, x: number, z: number, m = 0) => x > r.x0 + m && x < r.x1 - m && z > r.z0 + m && z < r.z1 - m;
/** Where people on foot may be: never through a shop. */
export const onStreet = (x: number, z: number) => (z > -36.2 && z < -19.4 && Math.abs(x) < 80) || inside({ ...SQUARE, z1: -36 }, x, z, 0.3) || inside({ ...GREEN, z0: -20 }, x, z, 0.3) || inside({ ...PARK, z0: -20 }, x, z, 0.3) || inside({ ...LANE, z1: -36 }, x, z, 0.3);

export function roads(root: THREE.Object3D) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  prep(m, 'street', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}
      float band(float x, float w){ float f = fwidth(x) + 1e-4; return smoothstep(w + f, w - f, abs(x)) * min(1., w * 2. / f); }`).replace('#include <map_fragment>', `
      vec2 w = vW.xz; float n = fbm3(vec3(w.x * .7, 0., w.y * .7)), fine = vn3(vec3(w * 46., 1.)); float fd = 1. - smoothstep(.2, 1.2, length(fwidth(w)) * 9.);
      float lane = step(${LANE.x0.toFixed(1)} + 1.1, w.x) * step(w.x, ${LANE.x1.toFixed(1)} - 1.1) * step(w.y, -30.); float road = max(step(${ROAD.z0}., w.y) * step(w.y, ${ROAD.z1}.), lane);
      vec3 tar = vec3(.098, .092, .094) * (.72 + .55 * n) * (1. + (fine - .5) * .5 * fd); tar = mix(tar, tar * .62, smoothstep(.62, .7, fbm3(vec3(w.x * .16, 3., w.y * .3))));
      float white = band(w.y + 28., .075) * smoothstep(.02, .0, abs(fract(w.x / 4.) - .5) - .25);
      for (int i = -1; i <= 1; i++) { float cx = w.x - float(i) * 36.; float z = step(abs(cx), 1.7) * step(${ROAD.z0}. + .4, w.y) * step(w.y, ${ROAD.z1}. - .4); white = mix(white, smoothstep(-.04, .04, abs(fract(w.y / 1.24) - .5) - .25), z); }
      tar = mix(tar, vec3(.62, .57, .47), white * (.62 + .35 * n) * step(-33., w.y));
      vec2 g = w / vec2(1.2, .86); g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g); float j = max(band(fract(g.x) - .5 + .5 * sign(.5 - fract(g.x)), .012), band(fract(g.y) - .5 + .5 * sign(.5 - fract(g.y)), .016));
      vec3 slab = mix(vec3(.36, .29, .215), vec3(.45, .375, .285), h31(vec3(id, 2.))) * (.8 + .36 * n) * (1. - .55 * j) * (1. + (fine - .5) * .16 * fd);
      vec2 q = w - vec2(7.4, -43.2); float sq = step(${SQUARE.x0.toFixed(1)}, w.x) * step(w.x, ${SQUARE.x1.toFixed(1)}) * step(w.y, -36.8); float rad = length(q), ring = floor(rad / .5), an = atan(q.y, q.x) / 6.28318 * floor(ring * 6. + 5.); vec3 sett = mix(vec3(.42, .27, .19), vec3(.5, .39, .28), h31(vec3(ring, floor(an), 5.))) * (.8 + .36 * n) * (1. - .5 * band(fract(rad / .5) - .5 + .5 * sign(.5 - fract(rad / .5)), .035)); slab = mix(slab, sett, sq);
      float e = lane > .5 ? 9. : min(abs(w.y - ${ROAD.z0}.), abs(w.y - ${ROAD.z1}.)); slab = mix(slab, vec3(.52, .47, .39), step(e, .22)); tar *= 1. - .35 * smoothstep(.5, .0, e);
      float g1 = vn3(vec3(w * 380., 2.)), g2 = vn3(vec3(w * 1100., 6.)), near = 1. - smoothstep(.0006, .004, length(fwidth(w))); vec3 grit = mix(vec3(.72), vec3(1.5, 1.42, 1.32), smoothstep(.45, .75, g1)) * (.8 + .4 * g2);
      diffuseColor.rgb = mix(slab, tar, road) * mix(vec3(1.), grit, near);`);
  });
  for (const r of [STREET, SQUARE, LANE]) { const g = new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0, 24, 6); g.rotateX(-Math.PI / 2); g.translate((r.x0 + r.x1) / 2, 0.0002, (r.z0 + r.z1) / 2); const k = new THREE.Mesh(g, m); k.receiveShadow = true; root.add(k); }
  // kerbs, and an aisle carpet on the green
  const b = new Build(); for (const z of [ROAD.z0 - 0.11, ROAD.z1 + 0.11]) b.add(new THREE.BoxGeometry(456, 0.09, 0.22), '#b3a68e', [0, 0.02, z]); const k = new THREE.Mesh(b.done(), look('matte')); k.receiveShadow = true; root.add(k);
  const c = new THREE.PlaneGeometry(1.5, 11.6, 8, 60); c.rotateX(-Math.PI / 2); const p = c.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, 0.0006 + 0.001 * Math.sin(p.getZ(i) * 3 + p.getX(i) * 2) ** 2); c.computeVertexNormals(); const am = new THREE.Mesh(new Build().add(c, '#c8352a').done(), look('matte').clone()); { const k = am.material as THREE.MeshPhysicalMaterial, s = look('matte'); k.onBeforeCompile = s.onBeforeCompile; k.customProgramCacheKey = s.customProgramCacheKey; k.polygonOffset = true; k.polygonOffsetFactor = k.polygonOffsetUnits = -4; } am.position.set(AISLE, 0, -13); am.receiveShadow = true; root.add(am);
}
const AISLE = 29;

const CLOTH = ['#d9574a', '#4f9aa0', '#e3b04b', '#7d9a55', '#8a6fa8', '#e88f6a', '#5f7fb0', '#f0e2c4', '#b8644a', '#6fae9a', '#d98aa0', '#9a8a70'], SKIN = ['#ffffff', '#ffffff', '#e6d6cc', '#c4a898', '#9a7a6c', '#745a50'];
export function street(P: Props, C: Critters, T: Traffic) {
  const R = mulberry(909); const busy: [number, number, number][] = [];
  const at = (key: string, x: number, z: number, o: Parameters<Props['add']>[3] = {}, k = 0.8) => { const p = P.add(key, x, z, { scale: 1, ...o }); busy.push([x, z, p.type.item.trunk ? 0.6 : p.rad * k]); return p; };
  const tint = () => ({ cloth: new THREE.Color(CLOTH[Math.floor(R() * CLOTH.length)]), skin: new THREE.Color(SKIN[Math.floor(R() * SKIN.length)]) });
  // the garden fence, now a fence he can take with him
  const fence = (x: number, z: number, yaw: number) => P.add('fence', x, z, { yaw, scale: 1, base: -0.01 }); for (let x = -16; x <= 16; x += 1.26) { fence(x, -13, 0); fence(x, 12, 0); } for (let z = -12; z <= 12; z += 1.26) { fence(-16.4, z, Math.PI / 2); fence(16.4, z, Math.PI / 2); }
  // shops: both sides, with gaps that keep the water tower and the blimp in view from the blanket
  const N = ['shop_bakery', 'shop_clocks', 'shop_florist', 'shop_fish', 'shop_books', 'shop_cheese', 'shop_hats', 'shop_lamps', 'shop_barber', 'shop_shoes']; let n = 0; const fronts: [number, number][] = []; const shop = (x: number, z: number, yaw: number) => { P.add(N[(n * 3 + (n >= 10 ? 1 : 0)) % N.length], x, z, { yaw, scale: 1 }); n++; fronts.push([x, yaw ? -20.1 : -35.9]); };
  for (let i = 0; i < 8; i++) shop(-13.6 - i * 8.1, -40.3, 0); for (let i = 0; i < 8; i++) shop(19.5 + i * 8.1, -40.3, 0); for (let i = 0; i < 4; i++) { shop(45 + i * 8.1, -15.7, Math.PI); shop(-45 - i * 8.1, -15.7, Math.PI); }
  // furniture along both kerbs
  for (const [z, s] of [[-33.7, 1], [-22.3, -1]] as const) { const yaw = s > 0 ? 0 : Math.PI;
    for (let x = -76; x <= 76; x += 19) { at('street_light', x + (s > 0 ? 0 : 9.5), z, { yaw: yaw + Math.PI }); at('street_tree', x + (s > 0 ? 9.5 : 0), z, { scale: 0.85 + R() * 0.3 }); }
    for (let x = -73; x < 76; x += 4.6) { const k = R(); if (Math.abs(x) < 3 || Math.abs(Math.abs(x) - 36) < 3 || (s > 0 && x > LANE.x0 - 1 && x < LANE.x1 + 1)) continue; if (busy.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + 0.8)) continue; at(k < 0.34 ? 'parking_meter' : k < 0.5 ? 'trashcan' : k < 0.62 ? 'hydrant' : k < 0.76 ? 'bicycle' : k < 0.9 ? 'bench' : 'flower_bush', x, z, { yaw: yaw + (k > 0.62 && k < 0.76 ? Math.PI / 2 : Math.PI) }); } }
  for (const [x, z] of [[-3.2, -33.8], [3.2, -22.2], [-39.2, -22.2], [39.2, -33.8]]) at('traffic_light', x, z, { yaw: z < -30 ? 0 : Math.PI }); for (const [x, z] of [[-28, -33.8], [26, -22.1], [57, -33.8]]) at('pillar_box', x, z, { yaw: z < -30 ? 0 : Math.PI }); for (const [x, z] of [[14.4, -35.4], [-16.6, -21.2], [-52, -21]]) at('phone_box', x, z, { yaw: z < -30 ? 0 : Math.PI });
  at('bus_shelter', -24, -20.6, { yaw: Math.PI }); at('bus_stop', -20.6, -22.3, { yaw: Math.PI }); at('bus_shelter', 48, -35.4, {}); at('bus_stop', 51.5, -33.7); at('newsstand', 12, -20.6, { yaw: Math.PI }); at('newsstand', -46, -35.3); at('road_sign', 4.6, -22.2, { yaw: 0.2 }); at('road_sign', -61, -33.7, { yaw: 1.4 });
  // outside the shops
  fronts.forEach(([x, z], i) => { const s = z < -30 ? 1 : -1, yaw = s > 0 ? 0 : Math.PI, k = i % 5; at('sandwich_board', x + 2.4 * s, z + s * 0.5, { yaw: yaw + 0.3 }); if (k === 0) { for (const d of [-1.9, -3.4]) { at('cafe_table', x + d * s, z + s * 0.4); P.add('white_chair', x + (d - 0.62) * s, z + s * 0.5, { yaw: Math.PI / 2 * s, scale: 0.9 }); P.add('white_chair', x + (d + 0.62) * s, z + s * 0.4, { yaw: -Math.PI / 2 * s, scale: 0.9 }); } } else if (k === 1) for (let j = 0; j < 3; j++) at('crate', x - (1.8 + j * 0.85) * s, z + s * 0.35, { yaw: R(), scale: 0.8 + R() * 0.3 }); else if (k === 2) { at('flower_bush', x - 2.2 * s, z + s * 0.3); at('flower_bush', x - 3.4 * s, z + s * 0.3, { scale: 0.8 }); } else if (k === 3) { at('trash_bag', x - 2 * s, z + s * 0.3); at('trash_bag', x - 2.7 * s, z + s * 0.45); at('trash_bag', x - 2.35 * s, z + s * 0.8); } else at('bench', x - 2.4 * s, z + s * 0.4, { yaw }); });
  // fountain square, back lane, roadworks
  at('fountain', 7.4, -43.2); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.5; at('bench', 7.4 + Math.cos(a) * 3.9, -43.2 + Math.sin(a) * 4, { yaw: -a - Math.PI / 2 }); } for (const [x, z] of [[4.2, -48.6], [12, -48.6], [4, -38.2], [12.2, -38.2]]) at('flower_bush', x, z, { scale: 1.1 }); at('balloons', 5.6, -38);
  at('dumpster', -8.2, -41, { yaw: Math.PI / 2 }); at('dumpster', -3.7, -46.5, { yaw: -Math.PI / 2 }); for (let i = 0; i < 9; i++) at('trash_bag', -8.4 + R() * 1.4, -43 - i * 0.9); at('sofa', -4.1, -40.4, { yaw: -1.3 }); at('television', -4, -42.2, { yaw: -1.6 }); for (let i = 0; i < 6; i++) at('crate', -3.7 - (i % 2) * 0.8, -49 - i * 0.7); at('trolley', -6, -39.5, { yaw: 0.8 });
  for (let i = 0; i < 9; i++) at('traffic_cone', -56 + i * 1.05, -30.9 + Math.sin(i * 0.9) * 0.3); for (let i = 0; i < 4; i++) at('road_barrier', -55.4 + i * 2, -32, { yaw: R() * 0.2 }); for (let i = 0; i < 6; i++) at('traffic_cone', 60 + i * 1.1, -24.2 + R() * 0.4); for (let i = 0; i < 3; i++) at('road_barrier', 61 + i * 1.8, -23.6);
  // market and bandstand in the park
  for (const [x, z, y] of [[-21, -14.5, -1.2], [-21, -9.5, -1.4], [-25.4, -5.6, 3.1], [-30.5, -5.2, 3.2]]) at('market_stall', x, z, { yaw: y }); at('bandstand', -31.5, -12.4, { yaw: 0.4 }); at('horse_statue', -24.6, -16.6, { yaw: 2.6 }); for (const [x, z, y] of [[-36.8, -9, 1.5], [-36.8, -14, 1.6], [-27, -17.6, 3.1]]) at('bench', x, z, { yaw: y }); for (let i = 0; i < 10; i++) at('crate', -22.6 - R() * 9, -6.8 - R() * 1.6, { yaw: R() * 3, scale: 0.7 + R() * 0.3 }); for (let i = 0; i < 9; i++) at('flower_bush', -39 + i * 2.3, -3.6, { scale: 0.9 });
  // the wedding: guests face the arch, the arch faces the street
  at('wedding_arch', AISLE, -6.4, { yaw: 0 }); for (let row = 0; row < 5; row++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = AISLE + s * (1.5 + k * 0.95), z = -9.6 - row * 1.55; const p = P.add('white_chair', x, z, { yaw: 0, scale: 1 }); busy.push([x, z, 0.45]); if ((row * 7 + k * 3 + (s > 0 ? 1 : 0)) % 9 < 7) C.add((row + k) % 2 ? 'guest_m' : 'shopper_w', x, z + 0.06, { behave: 'pew', yaw: 0, street: true, seat: p, range: 1, tint: tint() }); }
  C.add('vicar', AISLE, -6.9, { behave: 'preach', yaw: Math.PI, street: true }); C.add('bride', AISLE - 0.62, -7.9, { yaw: Math.PI / 2, range: 0, street: true }); C.add('groom', AISLE + 0.62, -7.9, { yaw: -Math.PI / 2, range: 0, street: true }); for (let i = 0; i < 3; i++) C.add('bridesmaid', AISLE - 1.9 - i * 0.85, -7.4 + i * 0.15, { yaw: 1.2, range: 0, street: true });
  const table = at('cake_table', 36.4, -7.4); P.add('wedding_cake', 36.4, -7.4, { base: P.topOf(table), scale: 1 }); for (let i = 0; i < 9; i++) at('gift', 35.4 + (i % 3) * 0.75, -10 - Math.floor(i / 3) * 0.75, { yaw: R(), scale: 0.7 + R() * 0.5 }); for (const [x, z] of [[26.4, -6.2], [31.6, -6.2], [27.4, -18.2], [30.6, -18.2], [37.8, -7]]) at('balloons', x, z); for (const [x, z] of [[27.9, -9], [30.1, -9], [27.9, -12.1], [30.1, -12.1], [27.9, -15.2], [30.1, -15.2]]) at('bouquet', x, z); for (let i = 0; i < 9; i++) at('flower_bush', 19.6 + i * 2.4, -3.6, { scale: 0.9 });
  // parked cars, then moving ones
  const kinds = ['car_a', 'suv', 'sports_car', 'car_b', 'pickup', 'taxi']; let c = 0; for (const [z, dir] of [[-24.15, 1], [-31.85, -1]] as const) for (let x = -70; x < 74; x += 7.4) { const px = x + R() * 1.6; if (R() < 0.3 || Math.abs(px) < 5.4 || Math.abs(Math.abs(px) - 36) < 5 || (z < -30 && px > -14 && px < 2) || (z < -30 && px < -44 && px > -60) || (z > -30 && px > 56 && px < 70)) continue; at(kinds[c++ % kinds.length], px, z, { yaw: dir * Math.PI / 2 }); }
  at('sushi_truck', 13.5, -31.7, { yaw: -Math.PI / 2 }); at('police_car', 41.6, -24.15, { yaw: Math.PI / 2 }); at('truck', -64, -24.4, { yaw: Math.PI / 2 }); at('sports_car', 29, -24.15, { yaw: Math.PI / 2 }); for (const x of [27.6, 30.4]) at('balloons', x, -24.2, { base: 0.9, scale: 0.6 });
  (['taxi', 'bus', 'car_a', 'suv', 'car_b', 'pickup', 'police_car', 'truck', 'sports_car', 'taxi', 'bus', 'suv'] as const).forEach((k, i) => { const dir = i % 2 ? 1 : -1; T.add(P.add(k, -100 + i * 17 + R() * 5, dir > 0 ? -26.6 : -29.4, { yaw: dir * Math.PI / 2, scale: 1 }), dir); });
  // trees round the edges, solid until he is big enough
  const tree = (k: string, x: number, z: number, s: number) => at(k, x, z, { scale: s / P.type(k).item.size, base: -0.12 }); const TK = ['tree_a', 'tree_b', 'tree_c'] as const; for (let i = 0; i < 26; i++) { const a = i / 26; const [x, z] = i < 8 ? [-80 + i * 5.4 + R() * 3, -8 + R() * 18] : i < 16 ? [42 + (i - 8) * 5 + R() * 3, -8 + R() * 18] : i < 21 ? [-37 + (i - 16) * 4.2, 3 + R() * 10] : [20 + (i - 21) * 4.6, 3 + R() * 10]; tree(TK[Math.floor(a * 97) % 3], x, z, 5.6 + R() * 2.6); }
  // loose shopping, dropped in a hurry
  const drop = (key: string, count: number, r: Rect) => { let k = 0, t = 0; const rad = P.type(key).item.size * 0.6; while (k < count && t++ < count * 30) { const x = r.x0 + R() * (r.x1 - r.x0), z = r.z0 + R() * (r.z1 - r.z0); if (busy.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + rad)) continue; at(key, x, z, { yaw: R() * TAU, scale: 0.85 + R() * 0.35 }); k++; } };
  const near: Rect = { x0: -75, x1: 75, z0: -22.4, z1: -20 }, far: Rect = { x0: -75, x1: 75, z0: -35.8, z1: -33.6 }; for (const r of [near, far]) { drop('shopping_bag', 22, r); drop('suitcase', 6, r); drop('crate', 5, r); drop('trolley', 5, r); drop('pram', 3, r); drop('trash_bag', 9, r); drop('traffic_cone', 5, r); drop('bicycle', 5, r); }
  drop('gift', 8, { x0: 33.6, x1: 39, z0: -17, z1: -8 }); drop('shopping_bag', 14, { x0: -39, x1: -19.5, z0: -18, z1: -4.6 }); for (const [x, z] of [[-24, 1], [-34, 6], [24, 4], [35, 8], [50, 2], [-50, 4], [64, 6], [-66, 2]]) { at('sofa', x, z); at('crate', x + 2.2, z + 0.8); at('trash_bag', x - 1.8, z); at('bicycle', x + 0.6, z - 2.4); }
  // people
  const walk = (key: string, x: number, z: number, o: Parameters<Critters['add']>[3] = {}) => C.add(key, x, z, { street: true, range: 2.5, size: 0.94 + R() * 0.13, tint: tint(), ...o });
  for (let i = 0; i < 34; i++) { const side = i % 2, z = side ? -34.6 + R() * 0.7 : -21.5 + R() * 0.8, x = -72 + i * 4.3 + R() * 3, e = x > 0 ? -1 : 1; walk(R() < 0.5 ? 'shopper' : 'shopper_w', x, z, i % 3 ? { path: [new THREE.Vector3(x + e * (12 + R() * 14), 0, z), new THREE.Vector3(x - e * 4, 0, z)] } : {}); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; walk(i % 2 ? 'shopper' : 'shopper_w', 7.4 + Math.cos(a) * 3.2, -43.2 + Math.sin(a) * 3.2, { range: 1 }); } for (let i = 0; i < 9; i++) walk(i % 2 ? 'shopper' : 'shopper_w', -38 + R() * 17, -17 + R() * 10);
  C.add('postman', -9, -34.6, { street: true, range: 3 }); C.add('warden', 12, -21.4, { street: true, range: 3 }); C.add('warden', -40, -34.6, { street: true, range: 3, size: 1.03 }); C.add('busker', 29, -34.8, { behave: 'busk', yaw: 0, street: true, range: 0 });
  C.add('mime', 6.4, -34.7, { behave: 'mime', yaw: 0, street: true, range: 0 }); C.add('mime', -26.5, -15.2, { behave: 'mime', yaw: 2, street: true, range: 0 });
  for (const [x, z] of [[-14, -21], [18, -34.6], [-34, -9], [55, -21]]) C.add('dog', x, z, { behave: 'dog', street: true, size: rnd(0.9, 1.15) });
}
