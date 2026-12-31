import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry } from './util';

type V3 = [number, number, number];
const _c = new THREE.Color();
/** Accumulates coloured primitives and merges them into one geometry. */
export class Build {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | ((p: THREE.Vector3, c: THREE.Color) => void), pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scl: V3 | number = 1) {
    if (!g.index) g = mergeVertices(g);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), p = new THREE.Vector3();
    if (typeof color !== 'function') _c.set(color);
    for (let i = 0; i < n; i++) { if (typeof color === 'function') { p.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i); color(p, _c); } _c.toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const s = typeof scl === 'number' ? [scl, scl, scl] : scl;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(s[0], s[1], s[2])));
    this.parts.push(g); return this;
  }
  ball(color: THREE.ColorRepresentation, pos: V3, r: number | V3, rot: V3 = [0, 0, 0], seg = 14) { return this.add(new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))), color, pos, rot, r); }
  /** Tapered capsule between two points. */
  limb(color: THREE.ColorRepresentation, a: V3, b: V3, ra: number, rb = ra, seg = 9) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CapsuleGeometry(1, L, 4, seg); const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = THREE.MathUtils.clamp(y / L + 0.5, 0, 1), r = ra + (rb - ra) * t; const cap = y > L / 2 ? y - L / 2 : y < -L / 2 ? y + L / 2 : 0; p.setXYZ(i, p.getX(i) * r, (y - cap) + cap * r, p.getZ(i) * r); }
    g.computeVertexNormals(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(g, color, A.add(B).multiplyScalar(0.5).toArray() as V3);
  }
  done(center = false) { const g = mergeGeometries(this.parts)!; if (center) { g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.userData.center = c; } return g; }
}

function lumpy(r: number, detail: number, amp: number, seed: number, squash: V3 = [1, 1, 1]) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, detail).deleteAttribute('uv').deleteAttribute('normal')); const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), R = mulberry(seed);
  const dirs = Array.from({ length: 9 }, () => [new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), R() * 2 - 1] as const);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); let k = 0; for (const [d, w] of dirs) k += w * Math.pow(Math.max(0, n.dot(d)), 4); v.multiplyScalar(1 + k * amp).multiply(new THREE.Vector3(...squash)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
const lathe = (pts: number[][], seg = 24) => new THREE.LatheGeometry([...pts].reverse().map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** Procedural hero props. Returned at arbitrary scale; the catalogue normalises them. */
export const PROC: Record<string, () => THREE.BufferGeometry> = {
  crumb: () => new Build().add(lumpy(1, 2, 0.45, 3, [1, 0.75, 0.9]), '#d9a45c').done(),
  crust: () => new Build().add(lumpy(1, 2, 0.5, 8, [1.3, 0.6, 0.8]), (p, c) => { c.set(p.y > 0.1 ? '#8d4f22' : '#e6bd7c'); }).done(),
  sugar: () => { const b = new Build(); const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5); const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize().multiplyScalar(0.62); v.lerp(n, 0.22); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return b.add(g, '#fff6e8').done(); },
  sprinkle: () => new Build().limb('#ffffff', [-0.4, 0, 0], [0.4, 0, 0], 0.14, 0.14, 8).done(),
  seed: () => new Build().add(new THREE.SphereGeometry(1, 12, 8), (p, c) => { c.set(Math.sin(Math.atan2(p.y, p.z) * 7) > 0.1 ? '#2b2622' : '#cfc3ae'); }, [0, 0, 0], [0, 0, 0], [1, 0.3, 0.5]).done(),
  pea: () => new Build().ball('#7fa52f', [0, 0, 0], 1, [0, 0, 0], 18).done(),
  blueberry: () => { const b = new Build().add(new THREE.SphereGeometry(1, 22, 16), (p, c) => { c.set('#2c3560').lerp(new THREE.Color('#77839f'), Math.max(0, p.y) * 0.45); }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.ball('#1c2140', [Math.cos(a) * 0.3, 0.98, Math.sin(a) * 0.3], [0.16, 0.1, 0.09], [0, -a, 0.4], 8); } return b.done(true); },
  grape: () => new Build().add(new THREE.SphereGeometry(1, 26, 18), (p, c) => { c.set('#7b2347').lerp(new THREE.Color('#b9486a'), Math.max(0, p.y) * 0.5); }, [0, 0, 0], [0, 0, 0], [0.86, 1, 0.86]).limb('#7d8a3a', [0, 0.95, 0], [0.08, 1.35, 0.02], 0.07, 0.09, 7).done(true),
  green_grape: () => new Build().add(new THREE.SphereGeometry(1, 26, 18), (p, c) => { c.set('#8fae3a').lerp(new THREE.Color('#d2dd7e'), Math.max(0, p.y) * 0.6); }, [0, 0, 0], [0, 0, 0], [0.86, 1, 0.86]).limb('#7a6a34', [0, 0.95, 0], [0.08, 1.3, 0.02], 0.07, 0.09, 7).done(true),
  olive: () => new Build().ball('#77803a', [0, 0, 0], [0.8, 1, 0.8], [0, 0, 0], 20).ball('#c2391f', [0, 0.95, 0], [0.26, 0.12, 0.26], [0, 0, 0], 10).done(true),
  popcorn: () => { const b = new Build(); const R = mulberry(5); b.add(lumpy(0.55, 2, 0.2, 2), '#e8b04a'); for (let i = 0; i < 6; i++) b.add(lumpy(0.55 + R() * 0.2, 2, 0.35, i + 20), '#fff3d6', [(R() - 0.5) * 1.3, 0.25 + R() * 0.6, (R() - 0.5) * 1.3]); return b.done(true); },
  bottlecap: () => { const b = new Build(); const s = new THREE.Shape(); const N = 21; for (let i = 0; i <= N * 6; i++) { const a = i / (N * 6) * Math.PI * 2, r = 1 + 0.05 * Math.cos(a * N); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); }
    const g = lathe([[0, 0.32], [0.72, 0.32], [0.84, 0.29], [0.92, 0.2], [1, 0], [1.08, -0.2], [1.02, -0.2], [0.9, 0.0], [0.8, 0.2], [0, 0.22]], 84); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x); const k = y < 0.15 ? 1 + 0.045 * Math.cos(a * N) * (0.15 - y) * 3 : 1; p.setXYZ(i, x * k, y, z * k); } g.computeVertexNormals();
    b.add(g, (q, c) => { const r = Math.hypot(q.x, q.z); c.set(q.y > 0.21 && r < 0.86 ? (r < 0.5 ? '#f1e2c0' : '#b5301f') : q.y > 0.0 && r > 0.8 ? '#b5301f' : '#a8a296'); }); return b.done(true); },
  toothpick: () => new Build().limb('#e2bd84', [-1, 0, 0], [1, 0, 0], 0.028, 0.028, 7).limb('#e2bd84', [1, 0, 0], [1.13, 0, 0], 0.028, 0.004, 7).limb('#e2bd84', [-1.13, 0, 0], [-1, 0, 0], 0.004, 0.028, 7).done(),
  match: () => new Build().add(new THREE.BoxGeometry(2, 0.09, 0.09), '#e6c795').ball('#b32c1c', [1.0, 0, 0], [0.15, 0.09, 0.09]).done(true),
  button: () => { const b = new Build().add(lathe([[0, 0.03], [0.62, 0.03], [0.72, 0.12], [0.92, 0.13], [1, 0.03], [0.94, -0.1], [0, -0.1]], 36), '#2f7480'); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.ball('#16323a', [x * 0.2, 0.03, z * 0.2], [0.09, 0.015, 0.09], [0, 0, 0], 10); return b.done(true); },
  pretzel: () => { const c = new THREE.CatmullRomCurve3([[-0.25, -0.5], [0.1, -0.05], [0.6, 0.35], [0.75, -0.1], [0.4, -0.55], [0, -0.68], [-0.4, -0.55], [-0.75, -0.1], [-0.6, 0.35], [-0.1, -0.05], [0.25, -0.5]].map(([x, z]) => new THREE.Vector3(x, 0, z))); const b = new Build().add(new THREE.TubeGeometry(c, 60, 0.13, 10), (p, k) => { k.set(p.y > 0.02 ? '#8a4518' : '#b8712f'); }); const R = mulberry(4); for (let i = 0; i < 26; i++) { const q = c.getPoint(R()); b.add(new THREE.BoxGeometry(0.06, 0.05, 0.05), '#fffaf0', [q.x + (R() - 0.5) * 0.1, 0.12, q.z + (R() - 0.5) * 0.1], [R(), R(), R()]); } return b.done(true); },
  chip: () => { const s = new THREE.Shape(); s.moveTo(0, 1); s.quadraticCurveTo(0.5, 0.1, 0.92, -0.55); s.quadraticCurveTo(0, -0.62, -0.92, -0.55); s.quadraticCurveTo(-0.5, 0.1, 0, 1); let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 }); g.deleteAttribute('uv'); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) ** 2 * 0.28 - p.getY(i) ** 2 * 0.08); g.computeVertexNormals(); return new Build().add(g, '#e9ab3c', [0, 0, 0], [-Math.PI / 2, 0, 0]).done(true); },
  choc_chip: () => new Build().add(lathe([[0, 0.95], [0.1, 0.84], [0.3, 0.6], [0.6, 0.34], [0.82, 0.08], [0.84, -0.12], [0.7, -0.24], [0, -0.25]], 20), '#5c2f16').done(true),
  raisin: () => new Build().add(lumpy(1, 3, 0.55, 14, [1.2, 0.7, 0.8]), '#3f1d25').done(),
  umbrella: () => { const b = new Build().limb('#d9b680', [0, -1.2, 0], [0, 0.42, 0], 0.025, 0.025, 7); const g = new THREE.ConeGeometry(1, 0.48, 16, 4, true); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + 0.05 * Math.cos(a * 8) * Math.hypot(p.getX(i), p.getZ(i))); } g.computeVertexNormals(); b.add(g, (q, c) => { c.set(Math.sin(Math.atan2(q.z, q.x) * 4) > 0 ? '#c8402f' : '#f3d9a4'); }, [0, 0.2, 0]); const g2 = g.clone(); g2.scale(0.99, 0.98, 0.99); const idx = g2.index!; for (let i = 0; i < idx.count; i += 3) { const t = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, t); } g2.computeVertexNormals(); b.add(g2, '#e2c391', [0, 0, 0]); return b.done(true); },
  napkin: () => { const g = new THREE.PlaneGeometry(2, 2, 40, 40); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.09 * Math.sin(x * 4 + y * 2.2) * Math.cos(y * 3.3 - x) + 0.16 * Math.pow(Math.max(0, x + y - 0.7), 2) + 0.1); } g.computeVertexNormals(); const h = g.clone(); h.translate(0, 0, -0.012); h.index!.array.reverse(); h.computeVertexNormals(); const col = (q: THREE.Vector3, c: THREE.Color) => { c.set(Math.max(Math.abs(q.x), Math.abs(q.y)) > 0.84 && Math.max(Math.abs(q.x), Math.abs(q.y)) < 0.91 ? '#a8432f' : '#f4ead6'); }; return new Build().add(g, col, [0, 0, 0], [-Math.PI / 2, 0, 0]).add(h, col, [0, 0, 0], [-Math.PI / 2, 0, 0]).done(true); },
  basket: () => { const b = new Build(); const W = 1, D = 0.66, rows = 13; const rr = (w: number, d: number, r: number) => { const pts: THREE.Vector3[] = []; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); const k = Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), -1 / 5); pts.push(new THREE.Vector3(c * k * w, 0, s * k * d)); } void r; return pts; };
    for (let y = 0; y < rows; y++) { const f = 0.86 + 0.14 * (y / rows); const pts = rr(W * f, D * f, 0.1); pts.forEach((q, i) => q.multiplyScalar(1 + 0.018 * ((i + y) % 2 ? 1 : -1))); b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 144, 0.043, 6, true), y % 4 === 3 ? '#8a5525' : '#c08a48', [0, y * 0.074 + 0.04, 0]); }
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rr(W * 1.02, D * 1.02, 0.1), true), 96, 0.06, 8, true), '#7d4a1f', [0, rows * 0.074 + 0.03, 0]);
    b.add(new THREE.TorusGeometry(0.86, 0.045, 8, 40, Math.PI), '#7d4a1f', [0, rows * 0.074, 0], [0, 0, 0], [1.05, 1, 1]);
    const cl = new THREE.PlaneGeometry(1.9, 1.24, 30, 20); const p = cl.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.12 * Math.cos(x * 1.5) * Math.cos(y * 2) + 0.045 * Math.sin(x * 9 + y * 5)); } cl.computeVertexNormals();
    b.add(cl, (q, c) => { const k = (Math.floor(q.x * 8 + 50) + Math.floor(q.y * 8 + 50)) % 2; c.set(k ? '#f6ecd8' : '#5f8f96'); }, [0, rows * 0.074 + 0.02, 0], [-Math.PI / 2, 0, 0]); return b.done(true); },
  bbq: () => { const b = new Build().add(new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#2c2d30', [0, 0, 0], [0, 0, 0], [1, 0.75, 1]).add(new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#a5301f', [0, 0.03, -0.75], [-1.15, 0, 0], [1.02, 0.6, 1.02]).add(new THREE.TorusGeometry(1, 0.04, 8, 40), '#8d8b86', [0, 0, 0], [Math.PI / 2, 0, 0]); for (let i = -6; i <= 6; i++) { const L = Math.sqrt(1 - (i / 7) ** 2); b.limb('#9a968e', [i / 7, 0.02, -L], [i / 7, 0.02, L], 0.02); } for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; b.limb('#6b6a68', [Math.cos(a) * 0.5, -0.55, Math.sin(a) * 0.5], [Math.cos(a) * 0.95, -2.1, Math.sin(a) * 0.95], 0.045); } return b.done(true); },
  blimp: () => { const b = new Build().add(new THREE.SphereGeometry(1, 40, 24), (p, c) => { c.set(Math.abs(p.y) < 0.13 ? '#b53a26' : Math.sin(Math.atan2(p.y, p.z) * 9) > 0 ? '#eee0c4' : '#e2d0ad'); }, [0, 0, 0], [0, 0, 0], [3, 1, 1]).add(new THREE.CapsuleGeometry(0.17, 0.7, 6, 14), '#4d5b63', [0.2, -1.1, 0], [0, 0, Math.PI / 2]); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b.add(new THREE.BoxGeometry(0.8, 0.9, 0.05), '#b53a26', [-2.55, Math.sin(a) * 0.75, Math.cos(a) * 0.75], [-a + Math.PI / 2, 0, 0]); } return b.done(true); },
  parasol: () => { const b = new Build().limb('#e9dcc2', [0, -2, 0], [0, 0.6, 0], 0.035); const g = new THREE.SphereGeometry(1.7, 40, 10, 0, Math.PI * 2, 0, 0.95); b.add(g, (p, c) => { c.set(Math.sin(Math.atan2(p.z, p.x) * 4) > 0 ? '#c8452f' : '#f4e6c8'); }, [0, -1.05, 0]); const h = new THREE.SphereGeometry(1.68, 40, 10, 0, Math.PI * 2, 0, 0.95); h.index!.array.reverse(); h.computeVertexNormals(); b.add(h, '#b99b6d', [0, -1.05, 0]); return b.done(true); },
};
