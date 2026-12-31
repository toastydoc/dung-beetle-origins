import * as THREE from 'three';
import { GARY, Gary } from './gary';
import { look } from './materials';
import { Mash } from './mash';
import type { BallState } from './physics';
import type { Props } from './props';
import { hills, mark } from './sweep';
import { angDelta, clamp, lerp, smooth } from './util';

/** The universe, seen from further back: it is a crumb, on a blanket, at a picnic, and somebody has found it. */
const CRUMB = 0.0027, AT = new THREE.Vector3(0.06, 0, 0.9), HER = 0.0125;
const FOOD: [string, number, number, number][] = [['basket', -0.42, 0.12, 0.4], ['watermelon', 0.52, 0.02, 1], ['wine_bottle', 0.24, 0.12, 0], ['mug', -0.12, 0.42, 1], ['sandwich', 0.36, 0.45, 0.6], ['pie', -0.62, 0.66, 0], ['apple', -0.28, 0.56, 0], ['donut', 0.12, 0.56, 0], ['grape', 0.02, 0.76, 0], ['grape', 0.045, 0.745, 1], ['strawberry', -0.09, 0.79, 0.6], ['cookie', 0.2, 0.72, 0], ['cherries', 0.31, 0.84, 1], ['blueberry', -0.02, 0.84, 0], ['cupcake', 0.7, 0.5, 0], ['seed', 0.1, 0.862, 0.4], ['sprinkle', 0.025, 0.872, 0.9], ['crumb', 0.13, 0.915, 0], ['crumb', 0.0, 0.93, 2], ['crust', -0.05, 0.885, 1]];
const v = new THREE.Vector3(), q = new THREE.Quaternion();
export class Ending {
  group = new THREE.Group(); sandra: Gary; t = -1; /** metres of space to a metre of picnic */ k = 1; day = 0; /** camera, in metres of space */ P = new THREE.Vector3(); L = new THREE.Vector3(); /** how big a thing the lens is set up for */ focus = 1; hold: THREE.Vector3 | null = null; holdQ = new THREE.Quaternion();
  private her: BallState = { p: new THREE.Vector3(0.42, HER, 0.83), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), r: HER }; private dung: THREE.Mesh; private az0 = 0; private el0 = 0; private heading = 0; private grabbed: THREE.Vector3 | null = null; private grabQ = new THREE.Quaternion();
  constructor(root: THREE.Object3D, private first: THREE.Object3D[], private near: THREE.Object3D, props: Props) {
    this.group.visible = false; root.add(this.group); this.sandra = new Gary(this.group, true); const m = new Mash(); this.dung = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 14), m.material({ value: 0 }, { value: 0 })); this.dung.castShadow = this.dung.receiveShadow = true; this.dung.scale.setScalar(HER); this.group.add(this.dung);
    for (const [key, x, z, yaw] of FOOD) { const t = props.type(key), o = new THREE.Mesh(t.geo, look(t.item.look)); let lo = 0; const h = t.hull; if (t.rests[0]) q.copy(t.rests[0]); else q.identity(); q.premultiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw)); for (let i = 0; i < h.length; i += 3) lo = Math.min(lo, v.set(h[i], h[i + 1], h[i + 2]).applyQuaternion(q).y); o.quaternion.copy(q); o.scale.setScalar(t.item.size); o.position.set(x, -lo * t.item.size, z); o.castShadow = o.receiveShadow = true; this.group.add(o); }
  }
  begin(p: THREE.Vector3, r: number, yaw: number, pitch: number) {
    this.t = 0; this.k = r / CRUMB; this.group.scale.setScalar(this.k); this.group.position.set(p.x - AT.x * this.k, -0.0011 * this.k, p.z - AT.z * this.k); for (const o of this.first) { this.group.add(o); o.visible = true; } mark(this.near, 0); hills(this.near, 1); this.group.visible = true; this.az0 = yaw + Math.PI; this.el0 = pitch; this.heading = Math.atan2(AT.x - this.her.p.x, AT.z - this.her.p.z);
  }
  /** `take` is when she picks it up. */
  update(dt: number, time: number, p: THREE.Vector3, bq: THREE.Quaternion, r: number, take: boolean) {
    this.t += dt; const t = this.t, b = this.her, k = this.k, dx = AT.x - b.p.x, dz = AT.z - b.p.z, d = Math.hypot(dx, dz), gap = d - 2.08 * Math.sqrt(HER * CRUMB); let sp = 0; if (t > 7.5 && !this.grabbed) sp = Math.min(0.052, Math.max(0, gap) * 2.4); if (take && !this.grabbed) { sp = 0.02; if (gap < CRUMB * 0.1) { this.grabbed = v.set(AT.x, CRUMB, AT.z).sub(b.p).setLength(HER + CRUMB * 0.72).clone().applyQuaternion(q.copy(b.q).invert()); this.grabQ.copy(b.q).invert().multiply(bq); } } else if (this.grabbed) sp = 0.026 * smooth(0, 0.35, this.far) * smooth(0.05, 0.036, this.went) + 0.006 * smooth(6.5, 9, this.far) * smooth(60, 40, this.far);
    if (this.grabbed) { this.far += dt; this.went += sp * dt; } const h = this.heading, sx = Math.sin(h), sz = Math.cos(h); b.v.set(sx * sp, 0, sz * sp); b.p.addScaledVector(b.v, dt); b.q.premultiply(q.setFromAxisAngle(v.set(sz, 0, -sx), sp * dt / HER)); this.dung.position.copy(b.p); this.dung.quaternion.copy(b.q); this.sandra.update(b, h, dt, time, sp > 0.004 ? 0.7 : 0);
    if (this.grabbed) { this.hold ??= new THREE.Vector3(); this.hold.copy(this.grabbed).applyQuaternion(b.q).add(b.p).multiplyScalar(k).add(this.group.position); this.holdQ.copy(b.q).multiply(this.grabQ); }
    // out to the edge of the blanket, then in on the pair of them
    this.group.position.y = -0.0011 * k - 0.17 * k * (1 - smooth(0, 2.6, t)); /* the picnic comes up over the horizon */ this.day = smooth(1.2, 9, t); const a = smooth(0, 9, t), c = smooth(10.5, 17, t), D0 = 9.8 * CRUMB, D = Math.exp(lerp(lerp(Math.log(D0), Math.log(0.74), a), Math.log(0.105), c)), az = this.az0 + angDelta(this.az0, 0.62) * smooth(0, 9, t) + 0.03 * smooth(14, 60, t), el = lerp(lerp(this.el0, 0.42, a), 0.16, c); this.focus = D / 9.8 * k;
    v.set(AT.x, CRUMB * lerp(1.95, 1, a), AT.z); v.y += 0.02 * a * (1 - c); v.x += 0.013 * c; if (this.grabbed) { const g = smooth(0, 3, this.far) * 0.9; if (this.far < 6.5) this.stay.copy(b.p); /* then she walks out of the shot, and the picnic stays */ v.x += (this.stay.x - AT.x - HER * 0.6) * g; v.z += (this.stay.z - AT.z) * g; } v.y += HER * 0.75 * c; v.z += -0.04 * a * (1 - c); this.L.copy(v).multiplyScalar(k).add(this.group.position); this.L.y = (v.y - 0.0011) * k; this.P.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(D * k).add(this.L); this.P.y = Math.max(this.P.y, GARY * 0.3 * k); return clamp(a);
  }
  private far = 0; private went = 0; private stay = new THREE.Vector3();
}
