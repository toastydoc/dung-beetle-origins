import * as THREE from 'three';
import './geo5';
import type { Critters } from './critters';
import { NOISE, prep } from './materials';
import type { BallState } from './physics';
import type { Prop, Props } from './props';
import type { Rect } from './street';
import { TAU, mulberry } from './util';

/** Everything past the hills: a city, its river and its harbour. */
export const METRO: Rect = { x0: -1350, x1: 1750, z0: -2950, z1: 100 };
const P0 = 130, RIVER = -1300, SHORE = -2345, CORE = 1105, TOP = -455;
const river = (x: number) => RIVER + 25 * Math.sin(x / 260);
const park = (x: number, z: number) => x > -325 && x < 65 && z > -1105 && z < -715;
export interface Metro { tower: Prop; update: (dt: number, time: number, b: BallState) => void; wheel: Prop; land: THREE.Object3D }

function ground(root: THREE.Object3D) {
  const g = new THREE.CircleGeometry(12000, 96); g.rotateX(-Math.PI / 2); g.translate(0, -0.06, 0); const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  prep(m, 'metro-land', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; float gWet = 0.;\n${NOISE}
      // lanes of moving traffic: u runs along the road, w across it
      vec3 lanes(vec2 c, float id, vec3 tar, float px){ float side = c.y > 0. ? 1. : -1.; float lane = floor(abs(c.y) / 3.4); if (lane > 2.) return tar; float u = c.x + side * (uTime * (9. + 5. * h31(vec3(id, lane, side)))) + lane * 5.; float k = floor(u / 13.); float h = h31(vec3(k, id + lane * 3., side + 5.)); vec2 f = vec2(fract(u / 13.) * 13. - 6.5, mod(abs(c.y), 3.4) - 1.7); float car = step(abs(f.x), 2.3) * step(abs(f.y), 1.05) * step(.45, h); vec3 cc = h < .55 ? vec3(.62, .05, .03) : h < .65 ? vec3(.8, .45, .05) : h < .78 ? vec3(.75, .68, .55) : h < .9 ? vec3(.08, .28, .34) : vec3(.12, .11, .11); cc *= .6 + .5 * step(abs(f.x + .3), 1.1); return mix(tar, cc, car * (1. - smoothstep(1.2, 3., px))); }`)
      .replace('#include <map_fragment>', `vec2 w = vW.xz; float px = length(fwidth(w)); float n = fbm3(vec3(w * .02, 2.)), n1 = fbm3(vec3(w * .11, 5.)); float n2 = fbm3(vec3(w * .004, 8.));
        // farmland
        vec2 wf = w + 130. * (vec2(n2, fbm3(vec3(w * .004, 21.))) - .5); vec2 fw = mat2(.94, .34, -.34, .94) * wf / vec2(96., 68.); fw.x = fw.x * (.55 + .8 * h31(vec3(floor(fw.y), 1., 6.))) + 7. * h31(vec3(floor(fw.y), 4., 2.)); vec2 id = floor(fw), ff = fract(fw); float hh = h31(vec3(id, 9.)); vec3 fc = hh < .3 ? vec3(.42, .31, .10) : hh < .5 ? vec3(.23, .145, .075) : hh < .75 ? vec3(.16, .2, .045) : vec3(.27, .29, .07); fc *= .75 + .5 * n1; fc = mix(fc, vec3(.05, .075, .015), step(min(min(ff.x, 1. - ff.x) * 96., min(ff.y, 1. - ff.y) * 68.), 1.8)); fc = mix(fc, vec3(.045, .075, .018) * (.7 + .6 * n1), smoothstep(.56, .6, fbm3(vec3(w * .0035, 33.)))); vec3 grass = mix(vec3(.12, .165, .035), vec3(.25, .26, .075), n);
        float town = 1. - smoothstep(0., 16., max(max(-232. - w.x, w.x - 232.), max(-322. - w.y, w.y - 104.))); vec3 c = mix(fc, grass, town);
        // city blocks
        float core = max(abs(w.x) - ${CORE.toFixed(1)}, max(w.y - ${TOP.toFixed(1)}, ${(SHORE + 22).toFixed(1)} - w.y)); bool pk = w.x > -325. && w.x < 65. && w.y > -1105. && w.y < -715.;
        if (core < 0.) { vec2 q = vec2(mod(w.x, 130.) - 65., mod(w.y + 520., 130.) - 65.); vec2 ci = floor(vec2(w.x + 65., w.y + 585.) / 130.); float hb = h31(vec3(ci, 3.)); vec3 slab = mix(vec3(.44, .36, .27), vec3(.36, .33, .29), hb) * (.8 + .35 * n1); vec2 tl = abs(fract(w / 6.) - .5); slab *= 1. - .16 * step(.47, max(tl.x, tl.y)) * (1. - smoothstep(.5, 2., px)); vec3 tar = vec3(.1, .094, .097) * (.8 + .4 * n1);
          if (pk) { c = grass * 1.1; vec2 pc = w - vec2(-130., -910.); float path = abs(length(pc * vec2(1., .9)) - 150. - 12. * sin(atan(pc.y, pc.x) * 3.)); c = mix(vec3(.55, .43, .27), c, smoothstep(3., 4., path)); float lake = length(pc * vec2(.8, 1.2) + vec2(14. * n1, 0.)) - 70.; c = mix(c, vec3(.5, .42, .25), step(lake, 5.)); if (lake < 0.) { c = vec3(.03, .12, .14); gWet = 1.; } }
          else { c = slab; }
          bool rx = abs(q.y) < 11. && !(pk && abs(w.x + 130.) < 180. && abs(w.y + 910.) < 180.), rz = abs(q.x) < 11. && !(pk && abs(w.x + 130.) < 180. && abs(w.y + 910.) < 180.);
          if (rx && rz) c = tar; else if (rx) { c = mix(lanes(vec2(w.x, q.y), floor(w.y / 130.), tar, px), vec3(.62, .57, .46), step(abs(q.y), .16) * step(.5, fract(w.x / 6.))); } else if (rz) { c = mix(lanes(vec2(w.y, q.x), floor(w.x / 130.) + 40., tar, px), vec3(.62, .57, .46), step(abs(q.x), .16) * step(.5, fract(w.y / 6.))); }
          if (!pk && (rx || rz) && !(rx && rz)) { float ed = rx ? abs(q.y) : abs(q.x); c = mix(c, vec3(.5, .45, .37), step(10.3, ed)); }
        }
        // airfield
        { vec2 a = w - vec2(1430., -900.); if (abs(a.x) < 270. && abs(a.y) < 420.) { c = grass * .95; vec3 tar = vec3(.2, .185, .17) * (.8 + .4 * n1); if (a.x < -20.) c = tar * 1.25; for (int i = 0; i < 2; i++) { float x = a.x - (i == 0 ? 80. : 200.); if (abs(x) < 24.) { c = tar; c = mix(c, vec3(.75, .7, .6), step(abs(x), .9) * step(.5, fract(a.y / 34.))); c = mix(c, vec3(.75, .7, .6), step(360., abs(a.y)) * step(abs(a.y), 392.) * step(.5, fract(x / 7.))); } } } }
        // the riverside line
        if (abs(w.y + 1235.) < 4. && abs(w.x) < 1350.) c = mix(vec3(.26, .22, .18), vec3(.6, .55, .5), step(abs(abs(w.y + 1235.) - 1.6), .3));
        // river and sea
        float rv = abs(w.y - (${RIVER.toFixed(1)} + 25. * sin(w.x / 260.))) - 50.; float sea = w.y - (${SHORE.toFixed(1)} + 16. * sin(w.x / 140.) + 60. * smoothstep(1100., 2600., abs(w.x)) * sin(w.x / 420.)); float wt = min(rv, sea);
        if (wt < 7. && wt >= 0.) c = wt < 2. || rv < sea ? vec3(.5, .42, .31) * (.8 + .3 * n1) : vec3(.62, .5, .3);
        if (wt < 0.) { gWet = 1.; c = mix(vec3(.045, .17, .18), vec3(.012, .07, .1), smoothstep(0., rv < sea ? 40. : 260., -wt)); c = mix(c, vec3(.7, .74, .68), smoothstep(-2.6, -.6, wt + 1.2 * sin(uTime * .8 + w.x * .06)) * .7); }
        c *= .9 + .25 * n2; diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .4, gWet);')
      .replace('#include <normal_fragment_maps>', `if (gWet > .5) { float a = 1. - smoothstep(4., 26., px); vec3 nn = vec3((vn3(vec3(w * .09 + uTime * .35, uTime * .3)) - .5) + (vn3(vec3(w * .31 - uTime * .5, uTime * .5)) - .5) * .7, 6., (vn3(vec3(w * .09 + 40. - uTime * .3, uTime * .3)) - .5) + (vn3(vec3(w * .31 + 9., uTime * .5)) - .5) * .7); nn.xz *= a; normal = normalize((viewMatrix * vec4(normalize(nn), 0.)).xyz); }`); });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; root.add(mesh);
  // mountains on the landward side, open sea on the other
  const hg = new THREE.CylinderGeometry(1, 1, 1, 220, 3, true), p = hg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = p.getY(i) + 0.5, sea = Math.max(0, -Math.sin(a) - 0.28) * 1.6, h = (420 + 170 * Math.sin(a * 5 + 1) + 110 * Math.sin(a * 11) + 60 * Math.sin(a * 23)) * Math.max(0, 1 - sea * 1.6), r = 4300 + k * 2700; p.setXYZ(i, Math.cos(a) * r, h < 6 ? -60 : k ? h * Math.pow(k, 0.85) * (k > 0.9 ? 1 : 0.8 + 0.3 * Math.sin(a * 41 + k * 9)) : -30, -1100 + Math.sin(a) * r); } hg.computeVertexNormals();
  root.add(new THREE.Mesh(hg, prep(new THREE.MeshStandardMaterial({ color: '#66734a', roughness: 1, side: THREE.DoubleSide }), 'hills')));
}

export function metro(root: THREE.Object3D, P: Props, C: Critters): Metro {
  const land = new THREE.Group(); land.visible = false; root.add(land); ground(land); const R = mulberry(8080), PI = Math.PI;
  const at = (k: string, x: number, z: number, o: Parameters<Props['add']>[3] = {}) => P.add(k, x, z, { yaw: 0, scale: 1, ...o }); const turn4 = () => Math.floor(R() * 4) * PI / 2;
  const cell = (i: number, j: number) => [i * P0, -520 - j * P0] as const, taken = new Set<string>(); const mark = (k: string, i: number, j: number, o = {}, w = 0, h = 0) => { const [x, z] = cell(i, j); for (let a = 0; a <= w; a++) for (let b = 0; b <= h; b++) taken.add(`${i + a},${j + b}`); return at(k, x + w * P0 / 2, z - h * P0 / 2, o); };
  // landmarks first, then everything else fills in round them
  const tower = mark('think_tower', 1, 9); mark('stadium_big', -8, 1, {}, 1, 1); mark('stadium_big', 6, 11, { yaw: 0.4 }, 1, 1); mark('cathedral', 2, 3, { yaw: PI }); mark('museum', -4, 4, { yaw: PI / 2 }); mark('mall', 4, 1); mark('mall', -6, 10, { yaw: PI / 2 }); mark('monument', -1, 11, { yaw: PI }); mark('big_mattress', 6, 4, { yaw: 0.2 }); mark('big_donut_l', -3, 8, { tilt: new THREE.Euler(1.25, 0.5, 0) }); const wheel = mark('observation_wheel', -5, 5, { yaw: 0.35 });
  const C0 = [130, -1690]; const sky = ['sky_a', 'sky_b', 'sky_c', 'sky_d', 'sky_e', 'sky_f'], mid = ['mid_a', 'mid_b', 'mid_c', 'block_a', 'mid_a', 'block_b', 'mid_c', 'block_c', 'mid_b', 'block_d']; let s = 0, n = 0;
  for (let j = 0; j < 14; j++) for (let i = -8; i <= 8; i++) { const [x, z] = cell(i, j); if (j === 6 || taken.has(`${i},${j}`) || park(x, z)) continue; const d = Math.hypot(x - C0[0], z - C0[1]);
    if (d < 430 || (d < 900 && R() < 0.42)) { at(sky[s++ % 6], x, z, { yaw: turn4(), scale: d < 430 ? 1.05 + R() * 0.3 : 0.72 + R() * 0.25 }); continue; }
    if (R() < 0.09) { at('car_park', x, z + 24, { yaw: 0 }); at('mid_b', x - 28, z - 30, { scale: 1 }); at('mid_a', x + 28, z - 30); continue; }
    for (const a of [-1, 1]) for (const b of [-1, 1]) at(mid[n++ % 10], x + a * 27, z + b * 27, { yaw: turn4(), scale: 0.78 + R() * 0.34 }); }
  // the suburbs, and what is left of the countryside
  for (let i = -16; i <= 16; i++) { if (Math.abs(i) > 0) at('terrace', i * 66, -432, { yaw: 0 }); if (i % 2) at('terrace', i * 66 + 20, -372, { yaw: PI }); }
  for (let i = 0; i < 44; i++) { const sx = i % 2 ? 1 : -1, x = sx * (290 + R() * 960), z = -310 + R() * 380; if (i % 3) at('grove', x, z, { scale: 0.75 + R() * 0.5, yaw: R() * 6 }); else at('terrace', x, z, { yaw: turn4() }); }
  for (let i = 0; i < 24; i++) { const a = R() * TAU, d = 92 + R() * 92; at('grove', -130 + Math.cos(a) * d, -910 + Math.sin(a) * d, { scale: 0.7 + R() * 0.4, yaw: R() * 6 }); }
  for (const i of [-5, -2, 2, 5]) at('bridge', (i + 0.5) * P0, river((i + 0.5) * P0), {}); for (let i = 0; i < 26; i++) { const along = i % 2, a = Math.floor(R() * 16) - 8, b = Math.floor(R() * 13); if (along) at('traffic_jam', a * P0, -585 - b * P0, { yaw: PI / 2 }); else if (b !== 5) at('traffic_jam', (a + 0.5) * P0, -520 - b * P0, {}); }
  for (const [x, z] of [[-1235, -900], [-1235, -1020], [-1230, -1140]]) at('cooling_tower', x, z, { yaw: 0 }); for (let i = 0; i < 9; i++) at('grove', -1240 + (i % 2) * 50, -500 - i * 42, { scale: 0.8, yaw: i });
  // airport
  at('terminal', 1290, -900, { yaw: 0 }); at('control_tower', 1375, -1080); at('control_tower', 1385, -660, { scale: 0.8 }); const jets: Prop[] = []; for (let i = 0; i < 7; i++) at('plane', 1390, -1015 + i * 60, { yaw: -PI / 2 }); at('plane', 1510, -640, { yaw: PI }); at('plane', 1630, -1200, {}); for (let i = 0; i < 3; i++) jets.push(at('plane', 400 * i, -900, { base: 150 + i * 45 }));
  // harbour
  for (let i = 0; i < 6; i++) at('port_crane', -900 + i * 74, SHORE + 14, { yaw: PI / 2 }); at('container_ship', -760, -2440, { yaw: PI / 2, base: -5 }); at('container_ship', -330, -2560, { yaw: -1.2, base: -5 }); at('container_ship', 1180, -2600, { yaw: 1.9, base: -5 }); at('cruise_ship', 420, -2430, { yaw: -PI / 2, base: -5 }); at('cruise_ship', -1040, -2720, { yaw: 0.7, base: -5 }); at('monument', 60, -2660, { yaw: PI, scale: 1.35 }); at('lighthouse_l', 860, -2420, {});
  const trains = [at('express', -500, -1235, { yaw: PI / 2 }), at('express', 450, -1235, { yaw: PI / 2 })];
  // what the city frightens its children with, a few tube men, and the whales
  const M = { metro: true } as const; for (const [k, x, z, size, o] of [['ape', 65, -560, 0.9], ['ape', -455, -1620, 1.35], ['lizard', 60, -1050, 0.85], ['lizard', 715, -1845, 1.25], ['robot', -585, -455, 0.8], ['robot', 325, -2140, 1.2], ['robot', 845, -1000, 1], ['statue', 68, -760, 0.9], ['statue', -845, -780, 1], ['statue', 455, -1170, 1.1], ['gator', 62, -650, 0.8], ['gator', -715, -2010, 1.4], ['gator', 520, -585, 1], ['gargoyle', -200, -585, 1.1, { air: 1.4 }], ['gargoyle', 200, -850, 1.2, { air: 1.6 }], ['gargoyle', -330, -1170, 1.5, { air: 1.8 }], ['gargoyle', 700, -1455, 1.7, { air: 1.6 }], ['gargoyle', -65, -1845, 1.9, { air: 1.5 }]] as [string, number, number, number, object?][]) C.add(k, x, z, { ...M, range: 50, size, ...o });
  for (const [x, z] of [[-40, -452], [610, -410], [-195, -1170], [715, -2275]]) C.add('tube', x, z, { ...M, behave: 'tube', size: 0.8 + R() * 0.7 });
  for (const [x, z, k] of [[-120, -2480, 1], [700, -2620, 1.25], [-560, -2790, 1.5], [250, -2830, 1.1]]) C.add('whale', x, z, { ...M, sea: true, range: 120, size: k });
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const update = (dt: number, time: number, b: BallState) => {
    jets.forEach((p, i) => { if (p.state !== 'idle') return; const a = -time * 0.09 + i * 2.1, r = 760 + i * 150; p.p.x = 150 + Math.cos(a) * r; p.p.z = -1350 + Math.sin(a) * r; p.q.setFromAxisAngle(up, Math.atan2(Math.sin(a), -Math.cos(a))).multiply(q.setFromAxisAngle(v.set(0, 0, 1), 0.28)); p.pp.copy(p.p); p.pq.copy(p.q); });
    trains.forEach((p, i) => { if (p.state !== 'idle' || Math.abs(p.p.z + 1235) > 1) return; const d = i ? 1 : -1; if (Math.abs(p.p.x + d * 90 - b.p.x) < b.r + 40 && Math.abs(p.p.z - b.p.z) < b.r) return; p.p.x += d * dt * 55; if (Math.abs(p.p.x) > 1340) p.p.x = -d * 1335; p.pp.copy(p.p); });
  };
  return { tower, update, wheel, land };
}
