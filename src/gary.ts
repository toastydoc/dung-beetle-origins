import * as THREE from 'three';
import { Build } from './geo';
import { look } from './materials';
import { angDelta, clamp, damp, yawQ } from './util';
import type { BallState } from './physics';

/** Body length in metres. He never grows; only the ball does. */
export const GARY = 0.0112;
/** Gary walks backwards on his front legs and pushes with the back ones, as real dung beetles do. */
export class Gary {
  root = new THREE.Group(); private body = new THREE.Group(); private legs: { g: THREE.Group; low: THREE.Group; side: number; i: number }[] = []; private head = new THREE.Group(); yaw = 0; private ph = 0; size = GARY; private squash = 0; private lids: THREE.Object3D[] = []; private blink = 2;
  constructor(parent: THREE.Object3D, bow = false) {
    parent.add(this.root); this.root.add(this.body); const mesh = (b: Build, lk: Parameters<typeof look>[0] = 'chitin') => { const m = new THREE.Mesh(b.done(), look(lk)); m.castShadow = m.receiveShadow = true; return m; };
    // body along +Z (head at +Z), one unit long
    const D = '#1d2b34', E2 = '#243d46', P = '#182329';
    const b = new Build().add(new THREE.SphereGeometry(1, 36, 24), (p, c) => { const seam = Math.abs(p.x) < 0.02 && p.y > 0; const rib = Math.abs(Math.sin(p.x * 15)) < 0.16 && p.y > 0.1; c.set(seam ? '#0a0f12' : rib ? '#16242b' : p.y < -0.1 ? '#2a1d18' : E2); }, [0, 0, -0.13], [0, 0, 0], [0.31, 0.25, 0.37]).add(new THREE.SphereGeometry(1, 30, 20), D, [0, 0.0, 0.2], [0, 0, 0], [0.27, 0.22, 0.17]);
    this.body.add(mesh(b));
    const h = new Build().ball(P, [0, -0.02, 0.1], [0.17, 0.1, 0.15], [0.15, 0, 0], 22).ball(D, [0, -0.045, 0.2], [0.15, 0.03, 0.09], [0.2, 0, 0], 20).limb(P, [0, 0.04, 0.12], [0, 0.17, 0.19], 0.035, 0.012, 10);
    for (const s of [-1, 1]) { h.limb('#3b2a20', [s * 0.1, -0.02, 0.2], [s * 0.18, 0.02, 0.28], 0.012, 0.01, 7).ball('#b98a4a', [s * 0.19, 0.03, 0.29], [0.03, 0.018, 0.022]);  }
    this.head.add(mesh(h)); const eyes = new Build(); for (const s of [-1, 1]) eyes.ball('#fbf3e0', [s * 0.105, 0.075, 0.13], 0.058, [0, 0, 0], 20).ball('#1a0f0a', [s * 0.112, 0.082, 0.176], [0.03, 0.034, 0.016], [0, s * 0.2, 0], 14).ball('#ffffff', [s * 0.122, 0.098, 0.19], 0.009, [0, 0, 0], 8); this.head.add(mesh(eyes, 'gloss'));
    // wireless earbuds: he is still listening to the podcast
    const buds = new Build(); for (const s of [-1, 1]) buds.ball('#ffffff', [s * 0.178, 0.02, 0.07], 0.03, [0, 0, 0], 14).limb('#ffffff', [s * 0.19, 0.015, 0.075], [s * 0.2, -0.065, 0.1], 0.013, 0.012, 8); this.head.add(mesh(buds, 'gloss'));
    for (const s of [-1, 1]) { const l = mesh(new Build().add(new THREE.SphereGeometry(0.063, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), E2)); l.position.set(s * 0.105, 0.075, 0.13); this.head.add(l); this.lids.push(l); }
    if (bow) this.head.add(mesh(new Build().ball('#e9b93c', [0, 0.16, 0.02], 0.04, [0, 0, 0], 12).ball('#f0c65a', [0.1, 0.19, 0.02], [0.095, 0.07, 0.035], [0, 0, 0.35], 14).ball('#f0c65a', [-0.1, 0.19, 0.02], [0.095, 0.07, 0.035], [0, 0, -0.35], 14), 'food')); this.head.position.set(0, 0, 0.3); this.body.add(this.head);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const g = new THREE.Group(), low = new THREE.Group(); const L1 = [0.2, 0.2, 0.26][i], L2 = [0.22, 0.24, 0.32][i]; const up = new Build().limb(P, [0, 0, 0], [0, -L1, 0], 0.034, 0.03, 9); const lo = new Build().limb(P, [0, 0, 0], [0, -L2, 0], 0.028, 0.014, 9); for (let k = 1; k < 4; k++) lo.limb('#3b2a20', [0, -L2 * k / 4, 0], [0, -L2 * k / 4 - 0.02, -0.04], 0.01, 0.002, 5); g.add(mesh(up)); low.position.y = -L1; low.add(mesh(lo)); g.add(low); g.position.set(s * [0.2, 0.25, 0.23][i], -0.1, [0.24, 0.05, -0.2][i]); this.body.add(g); this.legs.push({ g, low, side: s, i }); }
  }
  kick() { this.squash = 1; }
  update(b: BallState, heading: number, dt: number, time: number, effort: number, bulge = 0) {
    const sp = Math.hypot(b.v.x, b.v.z); const target = heading; this.yaw += angDelta(this.yaw, target) * (1 - Math.exp(-dt * 7)); const L = this.size; this.ph += dt * Math.min(clamp(sp / b.r, 0, 16) * 1.1 * Math.pow(b.r * 1.12 / L, 0.55), 46);
    const h = Math.min(L * 0.55, b.r); const back = Math.sqrt(b.r * b.r - (b.r - h) ** 2) + L * 0.40 + bulge * 0.9; // where the ball's curve meets his back feet
    // a huge ball rests a few millimetres into the ground, which is enough to bury him
    this.root.position.set(b.p.x - Math.sin(this.yaw) * back, b.p.y - b.r < b.r * 0.01 ? 0.0003 : b.p.y - b.r, b.p.z - Math.cos(this.yaw) * back); this.root.quaternion.copy(yawQ(this.yaw + Math.PI)); this.root.scale.setScalar(L);
    this.squash = damp(this.squash, 0, 6, dt); const mv = clamp(sp / b.r / 4); const bob = Math.sin(this.ph * 2) * 0.03 * mv + Math.sin(time * 2.4) * 0.008; const tilt = 0.62 + Math.sin(this.ph) * 0.05 * mv - this.squash * 0.25 + effort * 0.08;
    this.body.position.set(0, 0.42 + bob, 0); this.body.rotation.set(tilt, 0, Math.sin(this.ph) * 0.07 * mv); this.head.rotation.set(-tilt * 0.95 + Math.sin(time * 1.1) * 0.06, Math.sin(time * 0.6) * 0.22 * (1 - mv), Math.sin(this.ph) * 0.05);
    for (const { g, low, side, i } of this.legs) { const a = this.ph * 1.0 + (side > 0 ? 0 : Math.PI) + i * 2.1; const sw = Math.sin(a) * mv, li = Math.max(0, Math.cos(a)) * mv;
      if (i === 0) { g.rotation.set(-tilt - 0.15 + sw * 0.55, 0, side * (0.55 + li * 0.35)); low.rotation.set(0.1, 0, -side * 0.55); } else if (i === 1) { g.rotation.set(-tilt * 0.3 + sw * 0.5, 0, side * (1.05 + li * 0.3)); low.rotation.set(0, 0, -side * 0.9); } else { g.rotation.set(0.95 + sw * 0.4 + this.squash * 0.7, 0, side * 0.55); low.rotation.set(0.35 - sw * 0.3, 0, -side * 0.35); } }
    this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3.5; const lid = this.blink < 0 ? 1.3 : -0.35 + effort * 0.5; for (const l of this.lids) l.rotation.x = damp(l.rotation.x, lid - 0.15, 30, dt);
  }
}
