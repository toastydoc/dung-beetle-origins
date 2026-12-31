import * as THREE from 'three';
import { sweepable } from './sweep';
import { pack, tex } from './assets';
import { Build } from './geo';
import './geo2';
import { simplify } from './props';
import './geo3';
import './geo4';
import { COUNTRY, Country } from './country';
import { Globe, WORLD } from './globe';
import { SPACE, Space } from './space';
import { METRO, metro } from './metro';
import { CITY, Movers, town, townRoads } from './town';
import { STREET, TOWN, roads, street } from './street';
import type { Traffic } from './traffic';
export { onStreet } from './street';
import { NOISE, SUN, look, prep } from './materials';
import type { Props } from './props';
import type { Critters } from './critters';
import { TAU, mulberry, rnd, smooth } from './util';

export const BLANKET = { x: 1.55, z: 1.32 };
/** Inside of the garden fence. */
export const YARD = { x0: -16, x1: 16, z0: -12.6, z1: 11.6 };
const PATIO = { x0: -5.6, x1: 3.7, z0: -8.4, z1: -3.3 };
/** Where the ball may go at a given size: the blanket, then the garden, then the town. */
export const gate = { tier: 0 };
export const limits = (r: number) => (r < 0.085 ? { x0: -BLANKET.x + 0.06, x1: BLANKET.x - 0.06, z0: -BLANKET.z + 0.06, z1: BLANKET.z - 0.06 } : gate.tier > 6 ? SPACE : gate.tier > 5 ? WORLD : gate.tier > 4 ? COUNTRY : gate.tier > 3 ? METRO : gate.tier > 2 ? CITY : gate.tier > 1 ? TOWN : YARD);
const sunG = `vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)})`;

function blanket(root: THREE.Object3D) {
  const g = new THREE.PlaneGeometry(BLANKET.x * 2, BLANKET.z * 2, 260, 220); g.rotateX(-Math.PI / 2); const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const edge = Math.min(BLANKET.x - Math.abs(x), BLANKET.z - Math.abs(z)); const k = Math.exp(-edge * 11);
    const fold = 0.0011 * Math.sin(x * 9 + Math.sin(z * 5) * 1.6) * Math.sin(z * 7 + x * 2); const hem = k * (0.012 * Math.sin(x * 21 + z * 17) + 0.010 * Math.sin(x * 8 - z * 11) + 0.012);
    p.setXYZ(i, x + k * 0.02 * Math.sin(z * 14), Math.max(-0.0005, fold + hem) + 0.0004, z + k * 0.02 * Math.sin(x * 13)); uv.setXY(i, x / 0.42, z / 0.42); }
  g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ map: tex.gingham_check_diff, normalMap: tex.gingham_check_nor_gl, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: tex.gingham_check_rough, roughness: 1, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffb98a'), side: THREE.DoubleSide });
  prep(m, 'blanket', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}
      float weaveH(vec2 u, out float w){ vec2 c = u / .00085; vec2 f = fract(c) - .5; float ck = mod(floor(c.x) + floor(c.y), 2.); float a = cos(f.x * 3.14159) , b = cos(f.y * 3.14159); w = 1. - smoothstep(.10, .42, max(fwidth(c.x), fwidth(c.y))); return ck > .5 ? a * (.6 + .4 * cos(f.y * 6.2831)) : b * (.6 + .4 * cos(f.x * 6.2831)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ww; float wh = weaveH(vW.xz, ww); float g0 = dot(diffuseColor.rgb, vec3(.33));
        // recolour the CC0 gingham to a sun-faded tomato red and cream
        float red = smoothstep(.02, .55, g0); diffuseColor.rgb = mix(vec3(.34, .012, .016), vec3(.80, .66, .46), red);
        diffuseColor.rgb *= mix(1., .55 + .62 * wh, ww); diffuseColor.rgb *= .82 + .3 * fbm3(vW * 7.) ; diffuseColor.rgb *= .92 + .16 * vn3(vW * 900.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float bx = dFdx(wh), by = dFdy(wh); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1); vec3 nn = abs(dt) * normal - sign(dt) * (bx * r1 + by * r2) * ww * .34 * (length(px) + length(py)); if (dot(nn, nn) > 1e-20) normal = normalize(nn); }`);
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; root.add(mesh);
  // fringe
  const t = new Build(); for (let i = -1; i <= 1; i++) t.limb('#e9d3a8', [i * 0.0012, 0.001, 0], [i * 0.004, 0.0012, 0.026 + i * 0.002], 0.0011, 0.0008, 5); const fg = t.done(); const step = 0.011; const spots: [number, number, number][] = [];
  for (let x = -BLANKET.x; x <= BLANKET.x; x += step) spots.push([x, BLANKET.z, 0], [x, -BLANKET.z, Math.PI]); for (let z = -BLANKET.z; z <= BLANKET.z; z += step) spots.push([BLANKET.x, z, Math.PI / 2], [-BLANKET.x, z, -Math.PI / 2]);
  const im = new THREE.InstancedMesh(fg, look('matte'), spots.length); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(); spots.forEach(([x, z, r], i) => im.setMatrixAt(i, mt.compose(new THREE.Vector3(x, 0.004, z), q.setFromEuler(new THREE.Euler(0.12, r + rnd(-0.3, 0.3), 0)), new THREE.Vector3().setScalar(rnd(0.85, 1.2))))); im.receiveShadow = true; root.add(im); return im;
}

function lawn(root: THREE.Object3D) {
  const g = new THREE.CircleGeometry(1500, 96); g.rotateX(-Math.PI / 2); g.translate(0, -0.004, 0);
  const m = new THREE.MeshStandardMaterial({ map: tex.leafy_grass_diff, normalMap: tex.leafy_grass_nor_gl, roughness: 1 });
  prep(m, 'lawn', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = position.xz / 1.1; vNormalMapUv = vMapUv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}`).replace('#include <map_fragment>', `
      vec3 a = texture2D(map, vMapUv).rgb, b = texture2D(map, vMapUv * .137).rgb; float far = smoothstep(4., 40., length(vW.xz)); vec3 gc = mix(a, b, .35 + .5 * far); float lum = dot(gc, vec3(.3,.6,.1));
      float n = fbm3(vec3(vW.x * .35, 0., vW.z * .35)), n2 = fbm3(vec3(vW.x * .02, 4., vW.z * .02));
      diffuseColor.rgb = mix(vec3(.075,.115,.022), vec3(.25,.27,.07), clamp(lum * 1.8 * (.5 + n), 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.26,.09), n2 * .55 * far);
      // a patchwork of farmland beyond the town, with hedges between the fields
      { vec2 fw = mat2(.94, .34, -.34, .94) * vW.xz / vec2(96., 68.); fw.x += .5 * mod(floor(fw.y), 2.); vec2 id = floor(fw), ff = fract(fw); float out1 = smoothstep(0., 24., max(max(-232.0 - vW.x, vW.x - 232.0), max(-322.0 - vW.z, vW.z - 104.0))); float hh = h31(vec3(id, 9.)), h2 = h31(vec3(id, 4.)); vec3 fc = hh < .3 ? vec3(.42, .31, .10) : hh < .5 ? vec3(.23, .145, .075) : hh < .75 ? vec3(.16, .2, .045) : vec3(.27, .29, .07); float rows = sin((h2 > .5 ? vW.x : vW.z) * 1.6) * (1. - smoothstep(.2, 1.2, fwidth(vW.x) + fwidth(vW.z))); fc *= .8 + .4 * n2 + .1 * rows; float hedge = step(min(min(ff.x, 1. - ff.x) * 96., min(ff.y, 1. - ff.y) * 68.), 1.7); fc = mix(fc, vec3(.05, .075, .015), hedge); diffuseColor.rgb = mix(diffuseColor.rgb, fc, out1 * .9); }
      float mow = sin(vW.x * 5.2) ; diffuseColor.rgb *= 1. + .07 * mow * smoothstep(30., 6., length(vW.xz));`);
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; root.add(mesh);
  // hills
  const hg = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true); const p = hg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const up = p.getY(i) > 0; const r = up ? 1250 : 700; p.setXYZ(i, Math.cos(a) * r, up ? 62 + 34 * Math.sin(a * 5 + 1) + 20 * Math.sin(a * 11) + 9 * Math.sin(a * 23) : -4, Math.sin(a) * r); } hg.computeVertexNormals();
  const hm = prep(new THREE.MeshStandardMaterial({ color: '#59683a', roughness: 1, side: THREE.DoubleSide }), 'hills'); root.add(new THREE.Mesh(hg, hm));
}

const GRASS_H = 0.062;
function tuft(blades: number, seed: number, spread = 0.022, wide = 1, seg = 3) {
  const R = mulberry(seed), pos: number[] = [], h: number[] = [], idx: number[] = [], col: number[] = [];
  for (let b = 0; b < blades; b++) { const a = R() * TAU, off = Math.sqrt(R()) * spread, L = 0.6 + R() * 0.6, lean = 0.15 + R() * 0.55, w = (0.0019 + R() * 0.0012) * wide, la = a + (R() - 0.5) * 1.5; const bx = Math.cos(a) * off, bz = Math.sin(a) * off, dx = Math.cos(la), dz = Math.sin(la), sx = -dz, sz = dx; const o = pos.length / 3, tone = R();
    for (let i = 0; i <= seg; i++) { const t = i / seg, y = GRASS_H * L * (t - 0.18 * lean * t * t), d = GRASS_H * L * lean * t * t, ww = w * (1 - t * t * 0.92); for (const s of i === seg ? [0] : [-1, 1]) { pos.push(bx + dx * d + sx * ww * s, y, bz + dz * d + sz * ww * s); h.push(t); col.push(tone); } }
    for (let i = 0; i < seg - 1; i++) { const k = o + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } const k = o + (seg - 1) * 2; idx.push(k, k + 1, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(col, 1)); g.setIndex(idx); return g;
}
const rectG = (r: { x0: number; x1: number; z0: number; z1: number }) => `(step(${r.x0.toFixed(3)}, ip.x) * step(ip.x, ${r.x1.toFixed(3)}) * step(${r.z0.toFixed(3)}, ip.z) * step(ip.z, ${r.z1.toFixed(3)}))`;
/** Static turf around the blanket, plus two carpets that wrap around the ball so the whole lawn looks planted. */
export class Grass {
  /** Meshes nobody can see once the ball is this big. */
  tiny: [THREE.Object3D, number][] = []; private f = 1; private layers: { ms: { m: THREE.InstancedMesh; full: number }[]; show: { value: number } }[] = [];
  private material(key: string, wrap: number, show: { value: number }) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
    return prep(m, 'grass-' + key, (s) => { s.uniforms.uShow = show;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uShow; uniform vec4 uBall, uFlat; attribute float aH; attribute float aT; varying float vH; varying float vT;')
        .replace('#include <begin_vertex>', `vec3 transformed = position; vH = aH; { vec3 ip = instanceMatrix[3].xyz; vec3 off = vec3(0.); float up = uShow;
          ${wrap ? `vec2 c = ip.xz / ${wrap.toFixed(2)} - uBall.xz / ${wrap.toFixed(2)}; vec2 fr = fract(c) - .5; vec2 np = fr * ${wrap.toFixed(2)} + uBall.xz; off.xz = np - ip.xz; ip.xz = np; up *= smoothstep(.5, .4, max(abs(fr.x), abs(fr.y))) * (1. - ${rectG({ x0: -BLANKET.x - 0.03, x1: BLANKET.x + 0.03, z0: -BLANKET.z - 0.03, z1: BLANKET.z + 0.03 })}) * (1. - ${rectG(PATIO)}) * (1. - ${rectG(STREET)});` : ''}
          up *= 1. - .96 * uFlat.w * smoothstep(uFlat.z, uFlat.z * .55, length(ip.xz - uFlat.xy)); transformed *= vec3(step(.02, up), up, step(.02, up)); vT = fract(aT + sin(ip.x * 37. + ip.z * 91.) * .5);
          float gust = sin(uTime * 1.3 + ip.x * 1.7 + ip.z * 1.1) * .5 + sin(uTime * 2.9 + ip.x * 6. - ip.z * 4.) * .25; off += vec3(.55, 0., .28) * gust * aH * aH * .013 * up;
          vec2 d = ip.xz - uBall.xz; float dl = length(d) + 1e-5; float push = smoothstep(uBall.w * 1.5 + .012, uBall.w * .75, dl) * smoothstep(uBall.w * 2., uBall.w, uBall.y - uBall.w * .5) * (1. - uFlat.w); off.xz += d / dl * push * aH * max(.03, min(uBall.w * .7, .12)) * up; off.y -= push * aH * .05 * up;
          float s2 = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); transformed += (vec4(off, 0.) * instanceMatrix).xyz / s2; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying float vT;')
        .replace('#include <color_fragment>', `vec3 lo = vec3(.030,.052,.010), hi = mix(vec3(.17,.25,.045), vec3(.36,.34,.09), vT * vT); diffuseColor.rgb = mix(lo, hi, vH * .9 + .1);`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.,1.,0.,0.)).xyz); nonPerturbedNormal = normal;')
        .replace('#include <emissivemap_fragment>', `{ vec3 V = normalize(vViewPosition); vec3 sv = (viewMatrix * vec4(${sunG}, 0.)).xyz; float back = pow(clamp(dot(-V, sv) * .5 + .5, 0., 1.), 4.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, 1.15, .35) * back * vH * 1.5; }`);
    });
  }
  constructor(root: THREE.Object3D) {
    const R = mulberry(77); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); const inPatio = (x: number, z: number) => x > PATIO.x0 && x < PATIO.x1 && z > PATIO.z0 && z < PATIO.z1;
    const layer = () => { const l = { ms: [] as { m: THREE.InstancedMesh; full: number }[], show: { value: 1 } }; this.layers.push(l); return l; };
    const field = (l: ReturnType<typeof layer>, geo: THREE.BufferGeometry, m: THREE.Material, n: number, r0: number, r1: number, s0: number, s1: number, cell: number, far: boolean) => { const buckets = new Map<string, number[][]>(); let k = 0;
      while (k < n) { const a = R() * TAU, r = r0 + (r1 - r0) * Math.pow(R(), 0.72), x = Math.cos(a) * r * 1.1, z = Math.sin(a) * r; if (Math.abs(x) < BLANKET.x + 0.02 && Math.abs(z) < BLANKET.z + 0.02) { if (r1 < 6) { k += 0.02; } continue; } if (inPatio(x, z)) { k += 0.5; continue; } const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`; if (!buckets.has(key)) buckets.set(key, []); buckets.get(key)!.push([x, z, R() * TAU, s0 + R() * (s1 - s0)]); k++; }
      for (const list of buckets.values()) { const im = new THREE.InstancedMesh(geo, m, list.length); list.forEach(([x, z, y, s], i) => im.setMatrixAt(i, mt.compose(new THREE.Vector3(x, -0.003, z), q.setFromAxisAngle(up, y), new THREE.Vector3(s, s, s)))); im.computeBoundingSphere(); im.receiveShadow = !far; root.add(im); l.ms.push({ m: im, full: list.length }); } };
    const carpet = (key: string, geo: THREE.BufferGeometry, n: number, size: number, s0: number, s1: number) => { const l = layer(); const im = new THREE.InstancedMesh(geo, this.material(key, size, l.show), n); for (let i = 0; i < n; i++) { const s = s0 + R() * (s1 - s0); im.setMatrixAt(i, mt.compose(new THREE.Vector3(R() * size, -0.003, R() * size), q.setFromAxisAngle(up, R() * TAU), new THREE.Vector3(s, s, s))); } im.frustumCulled = false; im.receiveShadow = true; root.add(im); l.ms.push({ m: im, full: n }); };
    const old = layer(), om = this.material('turf', 0, old.show); field(old, tuft(9, 1), om, 24000, 1.2, 3.6, 0.75, 1.45, 0.9, false); field(old, tuft(7, 2), om, 9000, 3.3, 11, 1.3, 2.3, 3.2, true);
    carpet('near', tuft(9, 3), 20000, 6, 0.8, 1.6); carpet('wide', tuft(20, 4, 0.12, 2.3, 2), 9500, 20, 1.1, 2); this.update(0.01);
  }
  /** Swap layers as the ball grows (and bring blades back for a close-up of Gary): short blades stop being worth drawing once he towers over them. */
  update(r: number, near = 0) { const v = [1 - smooth(0.32, 0.5, r), smooth(0.075, 0.105, r) * (1 - smooth(0.34, 0.52, r)), smooth(0.075, 0.12, r) * Math.max(1 - smooth(1.3, 1.7, r), smooth(0.1, 0.5, near))]; for (const [m, max] of this.tiny) m.visible = r < max; this.layers.forEach((l, i) => { l.show.value = v[i]; for (const c of l.ms) c.m.visible = v[i] > 0.01; }); }
  density(f: number) { this.f = f; for (const l of this.layers) for (const c of l.ms) c.m.count = Math.floor(c.full * this.f); }
}

/** Sight lines from the blanket to the water tower and blimp are kept clear. */
const clearView = (x: number, z: number) => z > -14 || (Math.abs(x / z - 0.14) > 0.075 && Math.abs(x / z + 0.2) > 0.07);
function backdrop(root: THREE.Object3D) {
  const R = mulberry(12); const put = (g: THREE.BufferGeometry, lk: Parameters<typeof look>[0], list: [number, number, number, number][], shadow = true) => { g.computeBoundingBox(); const lo = g.boundingBox!.min.y; if (!list.length) return null; const im = new THREE.InstancedMesh(g, look(lk), list.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(); list.forEach(([x, z, s, y], i) => { im.setMatrixAt(i, m.compose(new THREE.Vector3(x, -lo * s - 0.01, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), y), new THREE.Vector3(s, s, s))); im.setColorAt(i, new THREE.Color().setScalar(0.85 + R() * 0.25)); }); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); return im; };
  // trees beyond the edge of town: the town itself is made of real items, in town.ts
  const kinds = ['tree_a', 'tree_b', 'tree_c', 'tree_d']; const lists: [number, number, number, number][][] = [[], [], [], []];
  for (let i = 0; i < 620; i++) { const a = R() * TAU, r = 200 + Math.pow(R(), 1.3) * 520, x = Math.cos(a) * r, z = -110 + Math.sin(a) * r; if (clearView(x, z) && !(x > CITY.x0 - 8 && x < CITY.x1 + 8 && z > CITY.z0 - 8 && z < CITY.z1 + 8)) lists[Math.floor(R() * 4)].push([x, z, 8 + R() * 8, R() * 6]); } kinds.forEach((k, i) => put(simplify(pack.get(k + '_lo')!, 0.13, 0.2, 900) ?? pack.get(k + '_lo')!, 'matte', lists[i], false));
  // patio slabs under the barbecue and table, and bare earth in the vegetable patch and chicken run
  const slab = new THREE.BoxGeometry(1, 0.05, 1, 2, 1, 2), sl = new Build().add(slab, '#c9b79a').done(); const im = new THREE.InstancedMesh(sl, look('matte'), 200); let n = 0; const mm = new THREE.Matrix4(); for (let x = PATIO.x0 + 0.33; x < PATIO.x1; x += 0.665) for (let z = PATIO.z0 + 0.33; z < PATIO.z1; z += 0.665) { im.setMatrixAt(n, mm.compose(new THREE.Vector3(x, -0.0235 + R() * 0.002, z), new THREE.Quaternion(), new THREE.Vector3(0.645, 1, 0.645))); im.setColorAt(n++, new THREE.Color().setScalar(0.78 + R() * 0.3)); if (n >= 200) break; } im.count = n; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
  for (const [x, z, w, d] of [[10.5, 1.6, 3.1, 2.5], [-10, 2.6, 2.9, 2.6]]) { const g = new THREE.CircleGeometry(1, 60); g.rotateX(-Math.PI / 2); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 2); p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k); } const m = new THREE.Mesh(new Build().add(g, '#6b4a30').done(), look('biscuit')); m.scale.set(w, 1, d); m.position.set(x, 0.003, z); m.receiveShadow = true; root.add(m); }
  // daisies
  const d = new Build().limb('#5d7a2a', [0, 0, 0], [0.003, 0.062, 0], 0.0011, 0.0009, 5).ball('#f0b62e', [0.003, 0.064, 0], [0.0052, 0.0032, 0.0052], [0, 0, 0], 10); for (let i = 0; i < 13; i++) { const a = i / 13 * TAU; d.ball('#fdf6e6', [0.003 + Math.cos(a) * 0.0105, 0.0635, Math.sin(a) * 0.0105], [0.0072, 0.0009, 0.0026], [0, -a, 0.12], 5); } const dl: [number, number, number, number][] = []; while (dl.length < 150) { const x = (R() - 0.5) * 8, z = (R() - 0.5) * 7; if (Math.abs(x) > 1.62 || Math.abs(z) > 1.4) dl.push([x, z, 1 + R() * 0.7, R() * 6]); } return put(d.done(), 'food', dl, false)!;
}

/** Tier 1 layout: small food near the start, meals as landmarks, a basket at the far end. */
function picnic(P: Props, C: Critters) {
  const R = mulberry(2024); const busy: [number, number, number][] = [[0, 0.98, 0.03]];
  const at = (key: string, x: number, z: number, o: Parameters<Props['add']>[3] = {}) => { const p = P.add(key, x, z, { scale: 1, ...o }); busy.push([x, z, p.rad * 0.8]); return p; };
  // landmarks
  at('basket', 0.78, -0.86, { yaw: -0.35 }); at('watermelon', 0.16, -1.02, { yaw: 1 }); at('radio', -0.98, -0.98, { yaw: 0.45 }); at('books', 1.18, 0.12, { yaw: 1.3 });
  const board = at('cutting_board', -0.58, -0.5, { yaw: 1.15 }), bt = P.topOf(board); P.add('baguette', -0.62, -0.57, { yaw: 0.35, base: bt, scale: 0.8 }); P.add('cheese', -0.47, -0.43, { base: bt, scale: 1 }); P.add('tomato', -0.68, -0.39, { base: bt }); P.add('knife', -0.52, -0.33, { base: bt, yaw: 0.2 });
  const pl = at('plate', 0.42, -0.2), pt = P.topOf(pl) - 0.028; P.add('sandwich', 0.38, -0.2, { base: pt, yaw: 0.7, scale: 1 }); P.add('grape', 0.475, -0.17, { base: pt }); P.add('green_grape', 0.47, -0.21, { base: pt }); P.add('olive', 0.45, -0.25, { base: pt });
  const pl2 = at('plate', -0.95, 0.4), p2 = P.topOf(pl2) - 0.028; for (let i = 0; i < 7; i++) P.add('cookie', -0.95 + Math.cos(i * 2.2) * 0.045, 0.4 + Math.sin(i * 2.2) * 0.045, { base: p2 + Math.floor(i / 3) * 0.013, scale: 1 });
  at('pie', -0.2, -0.8, { scale: 1 }); at('wine_bottle', 0.9, -0.3); at('wine_glass', 0.72, -0.42); at('wine_glass', 1.08, -0.42); at('sub', -1.22, -0.25, { yaw: 0.6 }); at('ketchup', 0.62, 0.3); at('mustard', 0.70, 0.34); at('mug', -0.35, 0.16); at('mug', 1.2, 0.72); at('soda_can', -1.2, 0.86); at('soda_can', 0.05, -0.42); at('soda_can', 1.05, 0.95); at('salt', 0.22, 0.12);
  for (const [k, x, z] of [['donut', 0.2, 0.42], ['donut', -0.62, 0.72], ['muffin', -0.55, 0.02], ['muffin', 0.88, 0.62], ['croissant', -0.1, -0.12], ['croissant', 1.2, -0.75], ['apple', 0.5, 0.66], ['apple', -1.3, 0.12], ['orange', -0.75, 1.02], ['orange', 0.98, 0.32], ['lemon', -0.28, -0.36], ['banana', 0.75, 0.02], ['banana', -1.15, -0.62], ['carrot', -0.3, 0.62], ['carrot', 0.35, -0.62], ['fork', 0.58, -0.1], ['spoon', 0.62, 0.08], ['knife', -0.78, 0.5], ['fork', -1.12, 0.52], ['chocolate', 0.42, 0.95], ['chocolate', -1.05, 0.02], ['tomato', 1.32, 0.42], ['napkin', -0.42, 0.42], ['napkin', 0.9, 1.08], ['lollipop', 0.18, 0.74], ['lollipop', -0.9, 0.82], ['umbrella', -0.12, 0.66], ['umbrella', 0.62, 0.86], ['umbrella', -0.5, -0.1]] as const) at(k, x, z);
  // scattered small things, in clumps
  const free = (x: number, z: number, r: number) => Math.abs(x) < 1.47 && Math.abs(z) < 1.24 && busy.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2);
  const scatter = (key: string, n: number, cx = 0, cz = 0, spread = 0) => { let k = 0, tries = 0; const rad = P.type(key).item.size * 0.55; while (k < n && tries++ < n * 40) { const a = R() * TAU, d = spread * Math.sqrt(R()); const x = spread ? cx + Math.cos(a) * d : (R() - 0.5) * 2.9, z = spread ? cz + Math.sin(a) * d : (R() - 0.5) * 2.44; if (!free(x, z, rad)) continue; P.add(key, x, z); if (rad > 0.009) busy.push([x, z, rad]); k++; } };
  // guaranteed breakfast directly ahead of the start
  scatter('crumb', 26, 0, 0.82, 0.12); scatter('sprinkle', 14, 0.05, 0.75, 0.13); scatter('seed', 7, -0.08, 0.76, 0.1); scatter('choc_chip', 5, 0.06, 0.8, 0.09); scatter('crust', 6, 0, 0.7, 0.14); scatter('blueberry', 4, -0.05, 0.62, 0.1); scatter('grape', 2, 0.02, 0.6, 0.07); scatter('sugar', 3, 0.1, 0.66, 0.08);
  for (const [x, z] of [[0.2, 0.42], [-0.62, 0.72], [-0.95, 0.4], [0.42, -0.2], [-0.55, 0.02], [0.88, 0.62], [-0.58, -0.5], [-0.2, -0.8], [0.4, 0.9]]) { scatter('crumb', 24, x, z, 0.24); scatter('crust', 9, x, z, 0.26); scatter('sprinkle', 11, x, z, 0.22); scatter('choc_chip', 4, x, z, 0.2); }
  for (const [k, n] of [['seed', 46], ['raisin', 26], ['pea', 34], ['sugar', 24], ['blueberry', 40], ['button', 7], ['grape', 34], ['green_grape', 28], ['olive', 20], ['popcorn', 42], ['bottlecap', 13], ['match', 14], ['toothpick', 14], ['chip', 26], ['pretzel', 22], ['strawberry', 22], ['cherries', 15], ['mushroom', 8], ['radish', 6], ['egg', 9], ['cookie', 9], ['cookie_sandwich', 10], ['cheese', 6], ['lemon_half', 7]] as const) scatter(k, n);
  // cast
  const trail = [[1.42, 0.55], [1.0, 0.5], [0.72, 0.52], [0.36, 0.3], [0.3, 0.02], [0.36, -0.06], [0.2, 0.2], [0.44, 0.44], [0.8, 0.74], [1.4, 0.8]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  for (let i = 0; i < 26; i++) { const k = Math.floor(R() * trail.length), a = trail[k], b = trail[(k + 1) % trail.length], t = R(); C.add('ant', a.x + (b.x - a.x) * t + (R() - 0.5) * 0.03, a.z + (b.z - a.z) * t + (R() - 0.5) * 0.03, { path: trail, pathI: (k + 1) % trail.length }); }
  for (let i = 0; i < 12; i++) C.add('ant', 0.0 + (R() - 0.5) * 0.7, 0.62 + (R() - 0.5) * 0.4, { range: 0.12 });
  for (const [x, z] of [[-0.62, 0.34], [-0.72, 0.28], [0.1, 0.3], [0.62, -0.02], [-0.12, -0.58], [-0.3, 0.9], [0.95, 0.8], [0.2, -0.42]]) C.add('ginger', x, z, { range: 0.14, size: rnd(0.9, 1.1) });
  for (const [x, z] of [[-0.34, 0.52], [0.36, 0.42], [-0.08, 0.16], [0.75, 0.32], [-0.95, 0.05]]) C.add('ladybird', x, z, { range: 0.16, size: rnd(0.9, 1.15) }); for (const [x, z] of [[-0.42, 0.72], [0.5, -0.45], [1.1, 0.35]]) C.add('snail', x, z, { range: 0.1, size: rnd(0.9, 1.15) }); for (const [x, z] of [[0.3, 0.62], [-0.8, 0.62], [0.05, -0.3], [-0.3, -0.25]]) C.add('caterpillar', x, z, { range: 0.15, size: rnd(0.85, 1.2) });
  C.add('squirrel', 0.1, -0.62, { behave: 'sit', yaw: 0 }); C.add('squirrel', -1.2, -1.05, { behave: 'sit', yaw: 0.9, size: 0.92 });
}

/** Tier 2 layout: a barbecue and table, a paddling pool, chickens, a vegetable patch, croquet and a shed. */
function yard(P: Props, C: Critters) {
  const R = mulberry(4711); const busy: [number, number, number][] = [];
  const at = (key: string, x: number, z: number, o: Parameters<Props['add']>[3] = {}, k = 0.75) => { const p = P.add(key, x, z, { scale: 1, ...o }); busy.push([x, z, p.type.item.trunk ? 0.5 : p.rad * k]); return p; };
  for (const [k, x, z, s] of [['tree_a', -7.5, -10.5, 6.2], ['tree_b', 9.5, -11, 7.4], ['tree_c', 13, -5, 5.6], ['tree_b', -13.4, -4, 7], ['tree_a', -12, 9, 6], ['tree_c', 9.5, 9, 5.6]] as const) at(k, x, z, { scale: s / P.type(k).item.size, base: -0.12 });
  // barbecue
  const grill = at('bbq', 1.75, -4.4, { yaw: 0.4 }); for (let i = 0; i < 6; i++) P.add('sausage', 1.62 + (i % 3) * 0.1, -4.46 + Math.floor(i / 3) * 0.18, { base: grill.p.y + 0.255, yaw: 0.2, scale: 0.9 }); P.add('burger', 1.95, -4.38, { base: grill.p.y + 0.255 });
  at('propane', 2.75, -4.9); at('charcoal', 2.9, -5.6, { yaw: 0.5 }); at('charcoal', 3.3, -5.1, { yaw: 1.7 }); at('charcoal', 2.5, -6.1); at('charcoal', 3.35, -5.95, { yaw: 2.6 }); at('novelty_apron', 0.35, -3.9, { yaw: 0.4 }); at('tongs', 1.05, -4.1); at('spatula', 2.35, -3.9); at('bbq_fork', 1.3, -3.7); at('doormat', -1, -8.05, { yaw: 0 }); at('speaker', 3.2, -7.7, { yaw: -0.4 }); at('guitar', 0.4, -7.5, { yaw: 1 });
  const top = (t: ReturnType<typeof at>, list: readonly (readonly [string, number, number])[]) => { const y = P.topOf(t); for (const [k, x, z] of list) P.add(k, t.p.x + x, t.p.z + z, { base: y, scale: 1 }); };
  const table = at('picnic_table', -2.6, -5.6, { yaw: 0.12 }); at('parasol', -3.9, -6.9, { yaw: 0.3 });
  top(table, [['birthday_cake', 0.05, 0.02], ['paper_cup', -0.45, 0.2], ['paper_cup', 0.5, 0.22], ['paper_cup', 0.42, -0.22], ['plate', -0.55, -0.12], ['cupcake', -0.25, -0.24], ['cupcake', -0.12, 0.26], ['ketchup', 0.72, 0.05], ['mustard', 0.8, 0.12], ['fries', 0.32, 0.18]]);
  for (const [x, z, y] of [[-4.6, -4.4, 0.9], [-0.6, -4.7, -1.2], [-4.9, -6.2, 1.4], [-0.9, -6.6, -2.2]]) at('chair', x, z, { yaw: y });
  at('cooler', -4.7, -7.7, { yaw: 0.4 }); at('cooler', 0.6, -6.1, { yaw: 1.2 }); at('stool', 1.2, -6.9); at('stool', -1.9, -3.9);
  // paddling pool
  const pool = at('paddling_pool', 5.2, 5.6); for (let i = 0; i < 6; i++) { const a = i * 1.05; P.add('rubber_duck', 5.2 + Math.cos(a) * 0.55, 5.6 + Math.sin(a) * 0.5, { base: pool.p.y - 0.02, scale: 1 }); } P.add('beach_ball', 5.3, 5.5, { base: pool.p.y - 0.02 });
  const seat = at('deck_chair', 7.4, 4.1, { yaw: -0.7 }); at('deck_chair', 3.1, 7.6, { yaw: 2.4 }); at('deck_chair', 6.7, 7.8, { yaw: -2.5 }); at('deck_chair', -3.4, 3.8, { yaw: 2.2 }); at('parasol', 8.3, 3.2); at('beach_ball', 3.4, 4.3); at('bucket', 6.9, 5.7); at('sun_hat', 6.6, 3.4);
  // chickens
  at('coop', -11.9, 4.3, { yaw: 0.75 }); for (const [x, z] of [[-12.4, 1.2], [-8.1, 4.8], [-12.9, 6.3], [-7.6, 0.6]]) at('hay', x, z); at('ladder', -14.6, 1.8, { yaw: 0.3 }); at('barrel', -13.9, 3.2); at('bucket', -10.3, 4.9);
  // vegetable patch
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) at((['cabbage', 'pumpkin', 'cabbage', 'eggplant'] as const)[j], 9 + i * 0.95 + R() * 0.2, 0.3 + j * 0.85 + R() * 0.2); at('wheelbarrow', 7.4, -0.3, { yaw: 0.9 }); at('watering_can', 8.2, 1.1); at('shovel', 12.9, 0.4); at('hoe', 13.2, 2.4, { yaw: 1.3 }); at('barrel', 14.6, 1.3); at('hose', 7.6, 2.2);
  // shed corner
  at('shed', 13.2, -9.6, { yaw: -0.55 }); at('lawn_mower', 10.7, -7.7, { yaw: 0.7 }); at('logs', 6.6, -11.4); at('logs', 5, -11.6, { yaw: 1.4 }); at('ladder', 14.9, -6.7, { yaw: 1.2 }); at('skateboard', 9.6, -6.4, { yaw: 0.4 }); at('watering_can', 11.8, -7); for (const [x, z] of [[11.4, -10.8], [10.8, -10.1], [12, -11.7], [14.9, -8]]) at('box', x, z);
  // croquet lawn, tent, bird bath, borders
  for (const [x, z, y] of [[-6.2, -1.6, 0.2], [-8.4, -0.4, 1.2], [-9.9, -2.3, 0.4], [-8.1, -4.1, 1.5], [-6.3, -5.6, 0.1], [-9.9, -6.2, 0.9]]) at('hoop', x, z, { yaw: y }); for (const [x, z] of [[-6.9, -2.7], [-9.1, -5], [-7.3, 0.2], [-10.8, -4.3]]) at('mallet', x, z);
  at('tent', -4.9, 8.4, { yaw: 2.6 }); at('logs', -2.2, 9.5, { yaw: 0.6 }); at('bird_bath', 0.7, 7.3); at('pinwheel', 1.5, 6.6); at('birthday_cake', -4.2, 5.9); at('hose', -8.6, 9.6); at('sprinkler', -1, 5); at('sprinkler', 6.3, -2.2); at('sprinkler', -7.6, 7); at('football', 2.3, 3.5); at('frisbee', -3, 2.4); at('pizza_box', 2.7, 1.7);
  for (let i = 0; i < 11; i++) { const s = i % 2; at(s ? 'berry_bush' : 'flower_pot', -14.8 + i * 2.75 + R(), s ? 10.9 : 10.5); } for (const [x, z] of [[-15.2, -7], [-15.1, -1], [15.2, 4.2], [15, 7.4], [-3.4, -11.8], [1.4, -11.9]]) at('berry_bush', x, z); for (const [x, z] of [[-5.3, -3.3], [3.8, -3.5], [3.7, -8.3], [-5.6, -8.3], [-1.9, -8.9], [1.6, -8.9]]) at('potted_plant', x, z);
  // a parliament of gnomes, and the ones who left it
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; at(i % 3 ? 'gnome' : 'gnome_fisher', 3.6 + Math.cos(a) * 0.95, 9.7 + Math.sin(a) * 0.8, { yaw: -a - Math.PI / 2 }); } for (const [x, z, y] of [[2.6, 0.5, -1.5], [-2.5, -1.4, 1], [0.6, -2.7, 0], [-1.6, 2.6, 2.7], [6.8, -5, 0], [-6.6, 3.2, 1.4], [12.4, 6, 3.6]]) at(R() > 0.35 ? 'gnome' : 'gnome_fisher', x, z, { yaw: y });
  const free = (x: number, z: number, r: number) => x > YARD.x0 + 0.5 && x < YARD.x1 - 0.5 && z > YARD.z0 + 0.5 && z < YARD.z1 - 0.5 && !(Math.abs(x) < 1.72 + r && Math.abs(z) < 1.48 + r) && busy.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2);
  const scatter = (key: string, n: number, cx = 0, cz = 0, spread = 0) => { let k = 0, tries = 0; const rad = P.type(key).item.size * 0.55; while (k < n && tries++ < n * 40) { const a = R() * TAU, d = spread * Math.sqrt(R()); const x = spread ? cx + Math.cos(a) * d : YARD.x0 + R() * (YARD.x1 - YARD.x0), z = spread ? cz + Math.sin(a) * d : YARD.z0 + R() * (YARD.z1 - YARD.z0); if (!free(x, z, rad)) continue; P.add(key, x, z); busy.push([x, z, rad * 0.8]); k++; } };
  // a trail of dropped food leads from the blanket to the grill
  for (const [k, n] of [['paper_cup', 14], ['sausage', 12], ['bun', 12], ['burger', 6], ['hotdog', 6], ['tennis_ball', 4], ['popsicle', 5], ['corn', 6], ['cupcake', 6], ['sunglasses', 3], ['flipflop', 6]] as const) scatter(k, n, 0, 0, 3.4);
  for (const [k, n, x, z, s] of [['sausage', 16, 1, -4.6, 2.4], ['briquette', 34, 2.8, -5.2, 1.1], ['bun', 10, 0, -5, 2.6], ['corn', 8, 0, -5.4, 2.6], ['ribs', 5, 0.8, -5.4, 2.2], ['steak', 6, 1, -5.6, 2], ['skewer', 8, 0, -5, 2.6], ['paper_cup', 14, -2.6, -5.6, 2.6], ['ice_cube', 14, -4.5, -7.2, 0.9], ['ice_cube', 12, 0.6, -6, 0.8], ['fries', 8, -2, -6, 2.6], ['cheeseburger', 8, -1, -5, 3], ['cupcake', 6, -2.6, -5.6, 1.8], ['egg', 16, -10.6, 3, 2.4], ['rubber_duck', 9, 5.2, 5.6, 2.6], ['flipflop', 10, 5.4, 5.6, 3], ['ice_cream', 8, 5, 5, 3.4], ['popsicle', 8, 5, 5.2, 3.4], ['croquet_ball', 12, -8, -3, 3], ['apple', 16, 13, -5, 2.2], ['apple', 14, 9.5, 9, 2.4], ['carrot', 18, 10.5, 1.6, 2.4], ['tomato', 14, 10.5, 1.6, 2.4], ['mushroom', 10, -13, -4, 2]] as const) scatter(k, n, x, z, s);
  for (const [k, n] of [['paper_cup', 26], ['tennis_ball', 10], ['bun', 14], ['sausage', 14], ['hotdog', 16], ['burger', 12], ['popsicle', 10], ['ice_cream', 8], ['corn', 10], ['sunglasses', 8], ['frisbee', 5], ['football', 4], ['flipflop', 14], ['cheeseburger', 8], ['pineapple', 5], ['pizza', 5], ['pizza_box', 5], ['bucket', 5], ['flower_pot', 10], ['sun_hat', 4], ['frying_pan', 3], ['pinwheel', 8], ['stool', 5], ['cooler', 3], ['beach_ball', 4], ['box', 4], ['gnome', 6], ['gnome_fisher', 3], ['charcoal', 3], ['potted_plant', 6], ['chair', 4], ['hay', 3], ['novelty_apron', 2]] as const) scatter(k, n);
  // cast
  C.add('uncle', 1.45, -5.05, { behave: 'grill', yaw: 0.35, yard: true }); C.add('colin', -0.4, -5.7, { yaw: -1.4, range: 0.9, yard: true }); C.add('maureen', -3.9, -4.3, { yaw: 1.8, range: 1.2, yard: true }); C.add('barry', -7.3, -2.2, { range: 2.4, yard: true });
  for (const [x, z] of [[3.4, 7.6], [-1.6, 2.6], [6.4, 2.2], [-5.6, 5.4], [1.9, -1.8]]) C.add('gnome_live', x, z, { range: 1.2, yard: true, size: rnd(0.9, 1.12) }); for (const [x, z] of [[-3.1, 3.4], [2.7, 2.9], [7.2, -2.6], [-7.4, 6.6]]) C.add('fairy', x, z, { range: 2, yard: true, air: 1.5, size: rnd(0.9, 1.2) }); for (const [x, z] of [[-2.2, 6.6], [5.2, -5.4], [9.6, 3.4]]) C.add('hedgehog', x, z, { range: 1.4, yard: true, size: rnd(0.9, 1.15) }); C.add('cat', -4.9, 0.4, { range: 1.2, yard: true });
  C.add('geoff', seat.p.x, seat.p.z, { behave: 'lounge', yaw: -0.7, yard: true, seat });
  for (let i = 0; i < 13; i++) { const a = R() * TAU, d = 0.8 + R() * 2; C.add('chicken', -9.9 + Math.cos(a) * d, 2.5 + Math.sin(a) * d * 0.9, { range: 1.5, yard: true, size: 0.88 + R() * 0.24 }); } for (const [x, z] of [[-3.6, 1.2], [4.4, -1], [2.4, 6]]) C.add('chicken', x, z, { range: 2, yard: true });
  for (const [x, z] of [[8.8, -9.8], [-11.6, 7.8], [11.8, -4.2]]) C.add('squirrel', x, z, { behave: 'sit', yaw: Math.atan2(-x, -z), yard: true, size: 1.1 });
}

export function buildWorld(root: THREE.Object3D, props: Props, critters: Critters, traffic: Traffic) {
  const fringe = blanket(root); const near = new THREE.Group(); root.add(near); lawn(near); const grass = new Grass(root); /* where it began, and where it will end */ const first = [...root.children]; grass.tiny.push([fringe, 0.7], [backdrop(near), 1]); picnic(props, critters); yard(props, critters); roads(root); street(props, critters, traffic); townRoads(root); const places = town(props, critters, traffic, clearView); const city = metro(root, props, critters); places.spinners.push(city.wheel); const country = new Country(root, props, critters); const globe = new Globe(root, props, critters); const space = new Space(root, props, critters); for (const l of [near, city.land, country.land, globe.land]) sweepable(l); props.finalize(); critters.finalize(); return { near, first, city, country, globe, space, grass, places, movers: new Movers(root, places, (p, o) => props.local(p, o)) };
}
