// Offline asset bake: CC0 GLB/GLTF -> smoothed, palette-unified, vertex-coloured geometry pack.
// Output: public/assets/props.json (index) + props.bin (interleaved-by-block quantised attributes).
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import * as THREE from 'three';
import { LoopSubdivision } from 'three-subdivide';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
// name -> [subdivisions, split-flat-faces-first, crease angle in degrees]
const DEFAULT = [2, false, 70];
const CFG = {
  cutting_board: [2, true, 50], books: [0, true, 25], radio: [1, true, 40], sandwich: [2, true, 60],
  chocolate: [2, true, 50], cheese: [2, true, 60], fork: [2, true, 70], knife: [2, true, 70], spoon: [2, true, 70],
  sub: [1, false, 70], grapes: [1, false, 80], watermelon: [2, false, 80], donut: [2, false, 80],
  soda_can: [2, true, 50], ketchup: [2, true, 60], mustard: [2, true, 60], salt: [2, true, 60], mug: [2, true, 60],
  wine_glass: [2, true, 70], wine_bottle: [2, true, 70], pie: [1, true, 60], plate: [2, false, 70],
  shed: [0, false, 30], coop: [0, false, 30], ladder: [0, false, 30], tent: [0, false, 40], box: [0, false, 30], pizza_box: [0, false, 30], chair: [0, false, 35], stool: [0, false, 40], pizza: [1, false, 60], birthday_cake: [1, false, 60], corn: [2, false, 80],
  doormat: [0, false, 30], hay: [1, true, 60], skateboard: [1, false, 50], propane: [1, false, 60], steak: [1, false, 70],
  car_a: [0, false, 40], car_b: [0, false, 40], suv: [0, false, 40], taxi: [0, false, 40], police_car: [0, false, 40], sports_car: [0, false, 40], pickup: [0, false, 40], sushi_truck: [0, false, 40], truck: [0, false, 40],
  bench: [0, false, 35], cafe_table: [0, false, 40], crate: [0, false, 30], dumpster: [0, false, 30], horse_statue: [1, false, 70], hydrant: [0, false, 50], road_barrier: [0, false, 35], shopping_bag: [0, false, 40], sofa: [1, true, 50], street_light: [0, false, 45], television: [0, false, 30], traffic_cone: [1, false, 50], traffic_light: [0, false, 45], trash_bag: [1, false, 80], trashcan: [0, false, 40],
  tree_a: [1, false, 80], tree_b: [1, false, 80], tree_c: [1, false, 80], tree_d: [1, false, 80],
};
const HARD = /^(house|building|fence|watertower)/;

function harmonise(c, name) {
  // Pull every pack toward one palette: natural greens, warm whites, capped saturation.
  const h = {}; c.getHSL(h, THREE.SRGBColorSpace);
  let { h: H, s: S, l: L } = h; let deg = H * 360;
  const building = HARD.test(name);
  if (!building && deg > 85 && deg < 190 && S > 0.12) { deg = 72 + (deg - 85) * 0.24; S = Math.min(0.55, S * 0.95); L *= 0.72; }
  if (building && deg > 130 && deg < 200) { deg = 205; S *= 0.35; L *= 0.75; }
  // three houses, three paint jobs: brick pink, mustard, sea green
  const pink = building && S > 0.3 && (deg < 30 || deg > 330);
  if (name === 'house_b' && pink) return c.setHSL(40 / 360, 0.58, Math.min(0.72, L * 1.05), THREE.SRGBColorSpace);
  if (name === 'house_c' && pink) return c.setHSL(172 / 360, 0.26, L * 0.92, THREE.SRGBColorSpace);
  if (S < 0.12) { deg = 38; S = 0.10 + S * 0.3; L = Math.min(L, 0.9); }
  if (deg < 12 || deg > 345) { deg = 6; S = Math.min(0.82, S * 1.12); L *= 0.86; }
  if (/tree/.test(name) && deg > 40 && deg < 130) { deg = 74; S = 0.42; L = Math.min(L, 0.36); }
  if (name === 'fence') { deg = 28; S = 0.26; L *= 0.62; }
  if (name === 'pumpkin' && deg < 45 && deg > 5) { deg = 24; S = 0.85; L = Math.max(L, 0.5); }
  if (name === 'ribs' && deg < 45) { S = 0.62; L *= 0.55; }
  if (name === 'steak' && deg < 45) L *= 0.8;
  if (name === 'pizza_box' || name === 'box') { if (S < 0.15) { deg = 36; S = 0.35; L = Math.min(L, 0.72); } }
  S = Math.min(S, 0.85);
  return c.setHSL(deg / 360, S, L, THREE.SRGBColorSpace);
}

async function load(file, name) {
  const doc = await io.read(file); const root = doc.getRoot();
  const tex = new Map();
  for (const t of root.listTextures()) {
    const { data, info } = await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    tex.set(t, { data, w: info.width, h: info.height });
  }
  const P = [], C = [];
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Color();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  scene.traverse((node) => {
    const mesh = node.getMesh(); if (!mesh) return;
    m.fromArray(node.getWorldMatrix()); const flip = m.determinant() < 0;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices(), mat = prim.getMaterial();
      const t = mat && tex.get(mat.getBaseColorTexture()); const f = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
      const n = idx ? idx.getCount() : pos.getCount(); const e = [];
      for (let i = 0; i < n; i += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
        const j = idx ? idx.getScalar(i + k) : i + k;
        v.fromArray(pos.getElement(j, e)).applyMatrix4(m); P.push(v.x, v.y, v.z);
        if (t && uv) {
          uv.getElement(j, e); const x = Math.min(t.w - 1, Math.floor((((e[0] % 1) + 1) % 1) * t.w)), y = Math.min(t.h - 1, Math.floor((((e[1] % 1) + 1) % 1) * t.h));
          const o = (y * t.w + x) * 4; c.setRGB(t.data[o] / 255, t.data[o + 1] / 255, t.data[o + 2] / 255, THREE.SRGBColorSpace);
          c.r *= f[0]; c.g *= f[1]; c.b *= f[2];
        } else c.setRGB(f[0], f[1], f[2]);
        harmonise(c, name); C.push(c.r, c.g, c.b);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

const jobs = fs.readdirSync('assets-src/models').filter((f) => f.endsWith('.glb')).map((f) => [path.join('assets-src/models', f), f.slice(0, -4)])
  .concat(fs.readdirSync('assets-src/kaykit').filter((f) => f.endsWith('.gltf')).map((f) => [path.join('assets-src/kaykit', f), f.slice(0, -5)]));
const index = {}, chunks = []; let off = 0;
const push = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); const o = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
for (const [f, n] of [...jobs]) if (!HARD.test(n)) jobs.push([f, n + '_lo']);
for (const [file, name] of jobs) {
  let g = await load(file, name.replace(/_lo$/, '')); g.computeBoundingBox();
  const s0 = g.boundingBox.getSize(new THREE.Vector3()), L0 = Math.max(s0.x, s0.y, s0.z); g.scale(1 / L0, 1 / L0, 1 / L0);
  let crease = 25;
  if (!HARD.test(name)) {
    const [it, split, ang] = name.endsWith('_lo') ? [0, false, CFG[name.slice(0, -3)]?.[2] ?? 70] : CFG[name] ?? DEFAULT; crease = ang;
    if (it) g = LoopSubdivision.modify(g, it, { split, uvSmooth: false, preserveEdges: false, flatOnly: false, maxTriangles: name === 'watermelon' ? 30000 : 9000 });
    if (g.index) g = g.toNonIndexed();
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = toCreasedNormals(g, THREE.MathUtils.degToRad(crease));
  g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()); const L = Math.max(s.x, s.y, s.z);
  g.translate(-c.x, -c.y, -c.z); g.scale(1 / L, 1 / L, 1 / L);
  // de-duplicate identical vertices after quantisation
  const p = g.attributes.position.array, nn = g.attributes.normal.array, cc = g.attributes.color.array; const map = new Map(), qp = [], qn = [], qc = [], ix = [];
  for (let i = 0; i < p.length / 3; i++) {
    const a = [0, 1, 2].map((k) => Math.round(p[i * 3 + k] * 32767 * 1.9)), b = [0, 1, 2].map((k) => Math.round(nn[i * 3 + k] * 127)), d = [0, 1, 2].map((k) => Math.round(Math.sqrt(Math.min(1, Math.max(0, cc[i * 3 + k]))) * 255));
    const key = a.join() + '|' + b.join() + '|' + d.join(); let j = map.get(key);
    if (j === undefined) { j = qp.length / 3; map.set(key, j); qp.push(...a); qn.push(...b); qc.push(...d); } ix.push(j);
  }
  const verts = qp.length / 3;
  index[name] = { verts, tris: ix.length / 3, size: [s.x / L, s.y / L, s.z / L], p: push(new Int16Array(qp)), n: push(new Int8Array(qn)), c: push(new Uint8Array(qc)), i: push(new Uint16Array(ix)) };
  if (verts > 65535) throw new Error(name + ' too large');
}
fs.writeFileSync('public/assets/props.bin', Buffer.concat(chunks)); fs.writeFileSync('public/assets/props.json', JSON.stringify(index));
console.log(Object.entries(index).map(([k, v]) => `${k}:${v.tris}t ${v.size.map((x) => x.toFixed(2)).join('x')}`).join('\n'), '\nbytes', off);
