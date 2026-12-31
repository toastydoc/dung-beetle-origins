import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import * as THREE from 'three';
import { SWEEP, grown } from './sweep';
import { CATALOG, type Item } from './catalog';
import { pack } from './assets';
import { PROC } from './geo';
import { look, seenAt } from './materials';
import { skin } from './orbs';
import { GROUPS, type BallState, type Phys, RAPIER } from './physics';
import { clamp, rnd, smooth, damp } from './util';

/** Cheap distant version of a hand-built prop. */
export function simplify(g: THREE.BufferGeometry, keep = 0.14, err = 0.05, min = 2400): THREE.BufferGeometry | null {
  if (!g.index || g.index.count < min) return null; const p = g.attributes.position as THREE.BufferAttribute, pos = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) pos.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
  const [ix] = MeshoptSimplifier.simplify(new Uint32Array(g.index.array), pos, 3, Math.max(300, Math.floor(g.index.count * keep / 3) * 3), err); if (ix.length > g.index.count * 0.7) return null; const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setIndex(new THREE.BufferAttribute(p.count > 65535 ? ix : new Uint16Array(ix), 1)); return o;
}
const m2 = new THREE.Matrix4(), n3 = new THREE.Vector3(), v3 = new THREE.Vector3(), v0 = new THREE.Vector3();
export interface PropType { item: Item; geo: THREE.BufferGeometry; half: THREE.Vector3; hull: Float32Array; world: THREE.InstancedMesh; far: THREE.InstancedMesh | null; onBall: THREE.InstancedMesh; props: Prop[]; ballList: Prop[]; axis: THREE.Vector3; rests: THREE.Quaternion[] }
export interface Prop { type: PropType; p: THREE.Vector3; q: THREE.Quaternion; s: number; tint: THREE.Color; grab: number; vol: number; rad: number; state: 'idle' | 'dyn' | 'fixed' | 'stuck' | 'buried'; body: RAPIER.RigidBody | null; cool: number; slot: number; lp: THREE.Vector3; lq: THREE.Quaternion; outer: number; /** 1 as collected, falling to about 0.2 once the ball has rolled over it enough */ crush: number; pp: THREE.Vector3; pq: THREE.Quaternion }

const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), s3 = new THREE.Vector3();
/** Pickup rule: blend of volume-equivalent size and length, compared with the ball's diameter. */
export const GRAB = 0.64;
export const grabSize = (x: number, y: number, z: number) => Math.cbrt(x * y * z) * 0.62 + Math.max(x, y, z) * 0.38;

function hullPoints(g: THREE.BufferGeometry, n = 40) { // extreme vertices along a spread of directions
  const p = g.attributes.position.array, out = new Set<number>(); const ga = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < n; k++) { const y = 1 - (k / (n - 1)) * 2, r = Math.sqrt(1 - y * y), a = k * ga, dx = Math.cos(a) * r, dz = Math.sin(a) * r; let b = 0, bd = -1e9; for (let i = 0; i < p.length; i += 3) { const d = p[i] * dx + p[i + 1] * y + p[i + 2] * dz; if (d > bd) { bd = d; b = i; } } out.add(b); }
  const arr = new Float32Array(out.size * 3); let j = 0; for (const i of out) { arr[j++] = p[i]; arr[j++] = p[i + 1]; arr[j++] = p[i + 2]; } return arr;
}

export class Props {
  /** Raised for a while by the Growth Mindset powerup. */
  reach = 1; /** Set once the city can be seen. */ metro = false; /** Set once he is over the mountains. */ country = false; /** Set once there is only the planet. */ world = false; /** And once there is not. */ space = false; private pulled = new Set<Prop>();
  /** Which tier is being played: some things stay put until theirs. */
  tier = 0;
  /** Belongs to a place he has not reached yet. */
  hid(i: Item) { return (i.tier === 5 && !this.metro) || (i.tier === 6 && !this.country) || (i.tier === 7 && !this.world) || (i.tier === 8 && !this.space); }
  /** Fully arrived, and not on its way out. */ there(p: Prop) { return grown(p.p.x, p.p.z, p.type.item.tier) > 0.95; }
  can(p: Prop, lim: number) { return p.grab < lim && (p.type.item.lock ?? 0) <= this.tier; }
  limit(r: number) { return r * 2 * GRAB * this.reach; }
  types = new Map<string, PropType>(); all: Prop[] = []; stuck: Prop[] = []; private frustum = new THREE.Frustum(); private live = new Set<Prop>();
  constructor(private phys: Phys, private worldRoot: THREE.Object3D, private ballRoot: THREE.Object3D) {}
  type(key: string): PropType {
    let t = this.types.get(key); if (t) return t; const item = CATALOG.find((i) => i.key === key); if (!item) throw new Error('Unknown item ' + key);
    const proc = (PROC[key] ?? PROC[item.src ?? '']) as (() => THREE.BufferGeometry) | undefined; let geo = proc?.() ?? pack.get(item.src ?? key); if (!geo) throw new Error('No geometry for ' + key);
    if (proc) { geo.computeBoundingBox(); const b = geo.boundingBox!, c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); geo.translate(-c.x, -c.y, -c.z); const k = 1 / Math.max(z.x, z.y, z.z); geo.scale(k, k, k); }
    geo.computeBoundingBox(); const half = geo.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const axis = half.x >= half.y && half.x >= half.z ? new THREE.Vector3(1, 0, 0) : half.y >= half.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    let lo = proc ? simplify(geo) : item.tier === 5 && item.src === 'donut' ? null : pack.get((item.src ?? key) + '_lo'); if (lo && key.startsWith('tree_')) lo = simplify(lo, 0.4, 0.08, 1200) ?? lo; const mk = (parent: THREE.Object3D, g = geo) => { const im = new THREE.InstancedMesh(g, skin(key) ?? look(item.look, item.tier === 8), 1); im.castShadow = item.look !== 'glass'; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; parent.add(im); return im; };
    t = { item, geo, half, hull: hullPoints(geo), world: mk(this.worldRoot), far: lo ? mk(this.worldRoot, lo) : null, onBall: mk(this.ballRoot), props: [], ballList: [], axis, rests: [] }; if (item.lay !== 'up') t.rests = this.settle(t.hull, half, item.lay === 'any' ? 5 : 3); this.types.set(key, t); return t;
  }
  /** Drop the item a few times in a scratch world and remember how it actually comes to rest. */
  private settle(hull: Float32Array, half: THREE.Vector3, n: number): THREE.Quaternion[] {
    const w = new RAPIER.World({ x: 0, y: -10, z: 0 }); w.timestep = 1 / 60; w.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0)); const bodies = Array.from({ length: n }, (_, i) => { const r = new THREE.Quaternion().random(); const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i * 4, 0.9, 0).setRotation(r).setAngularDamping(1.5)); w.createCollider((RAPIER.ColliderDesc.convexHull(hull) ?? RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)).setFriction(0.9), b); return b; });
    for (let i = 0; i < 260; i++) w.step(); const out = bodies.map((b) => { const r = b.rotation(); return new THREE.Quaternion(r.x, r.y, r.z, r.w); }); w.free(); return out;
  }
  /** Place an item at rest on a surface of height `base`. */
  add(key: string, x: number, z: number, o: { yaw?: number; base?: number; scale?: number; lay?: Item['lay']; tilt?: THREE.Euler } = {}): Prop {
    const t = this.type(key); const s = t.item.size * (o.scale ?? rnd(0.9, 1.12)); const lay = o.lay ?? t.item.lay; const qq = new THREE.Quaternion();
    if (o.tilt) qq.setFromEuler(o.tilt); else if (lay !== 'up' && t.rests.length) qq.copy(t.rests[Math.floor(Math.random() * t.rests.length)]);
    qq.premultiply(q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, o.yaw ?? rnd(6.28)));
    let lo = 0; for (let i = 0; i < t.hull.length; i += 3) lo = Math.min(lo, v.set(t.hull[i], t.hull[i + 1], t.hull[i + 2]).applyQuaternion(qq).y);
    const d = t.half.clone().multiplyScalar(2 * s); const p = new THREE.Vector3(x, (o.base ?? 0) - lo * s, z);
    const tint = new THREE.Color('#ffffff'); if (t.item.tint) tint.set(t.item.tint[Math.floor(Math.random() * t.item.tint.length)]); else tint.multiplyScalar(rnd(0.86, 1.06));
    const pr: Prop = { type: t, p, q: qq, s, tint, grab: grabSize(d.x, d.y, d.z), vol: d.x * d.y * d.z * (t.item.trunk ? 0.08 : 0.52), rad: t.half.length() * s, state: 'idle', body: null, cool: 0, slot: -1, lp: new THREE.Vector3(), lq: new THREE.Quaternion(), outer: 0, crush: 1, pp: p.clone(), pq: qq.clone() };
    t.props.push(pr); this.all.push(pr); return pr;
  }
  /** Allocate instance buffers once everything is placed. */
  finalize() { for (const t of this.types.values()) for (const im of [t.world, t.onBall, t.far]) { if (!im) continue; im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(t.props.length * 16), 16); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(t.props.length * 3), 3); } }
  topOf(p: Prop) { let hi = 0; const h = p.type.hull; for (let i = 0; i < h.length; i += 3) hi = Math.max(hi, v.set(h[i], h[i + 1], h[i + 2]).applyQuaternion(p.q).y); return p.p.y + hi * p.s; }

  private desc(p: Prop) { const S = this.phys.S, k = p.s * S; let c: RAPIER.ColliderDesc | null = null;
    if (p.type.item.trunk) c = RAPIER.ColliderDesc.cylinder(p.type.half.y * k, p.type.item.trunk * k);
    else if (p.type.item.trimesh) { const a = p.type.geo.attributes.position.array as Float32Array, w = new Float32Array(a.length); for (let i = 0; i < a.length; i++) w[i] = a[i] * k; c = RAPIER.ColliderDesc.trimesh(w, new Uint32Array(p.type.geo.index!.array)); }
    else { const w = p.type.hull.map((x) => x * k); c = RAPIER.ColliderDesc.convexHull(w); }
    return (c ?? RAPIER.ColliderDesc.cuboid(p.type.half.x * k, p.type.half.y * k, p.type.half.z * k)).setFriction(0.7).setRestitution(0.15).setCollisionGroups(GROUPS.prop); }
  activate(p: Prop, dynamic: boolean, vel?: THREE.Vector3, ang?: THREE.Vector3) {
    this.deactivate(p); const S = this.phys.S; if (p.type.item.trimesh || p.type.item.trunk || p.type.item.fixed) dynamic = false; /* a speck: its mass is so small that the engine's sums fail, and it then switches off everything touching it, the ball too */ if (dynamic && p.rad * S < 0.004) return; const d = dynamic ? RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.35).setAngularDamping(0.9) : RAPIER.RigidBodyDesc.fixed();
    d.setTranslation(p.p.x * S, p.p.y * S, p.p.z * S).setRotation(p.q); if (dynamic && !vel) d.setSleeping(true); const b = this.phys.world.createRigidBody(d); const c = this.desc(p); if (dynamic) c.setMass(p.vol * S ** 3 * 0.9); this.phys.world.createCollider(c, b);
    if (vel) { b.setLinvel(v.copy(vel).multiplyScalar(S), true); if (ang) b.setAngvel(ang, true); }
    p.body = b; p.state = dynamic ? 'dyn' : 'fixed'; p.pp.copy(p.p); p.pq.copy(p.q); this.live.add(p);
  }
  /** Let go of anything the engine has switched off. */
  dropDead() { for (const p of [...this.live]) if (p.body && !p.body.isEnabled()) this.deactivate(p); }
  deactivate(p: Prop) { if (p.body) this.phys.world.removeRigidBody(p.body); p.body = null; this.live.delete(p); if (p.state === 'dyn' || p.state === 'fixed') p.state = 'idle'; p.pp.copy(p.p); p.pq.copy(p.q); }
  /** Give colliders to things near the ball that are too big to pick up; retire the rest. */
  refresh(ball: BallState) {
    const lim = this.limit(ball.r); const near = ball.r * 7;
    for (const p of this.all) { if (p.state === 'stuck' || p.state === 'buried' || p.cool > 50 || (p.type.item.tier > 5 && this.hid(p.type.item))) continue; if (SWEEP.on && !this.there(p)) { if (p.body) this.deactivate(p); continue; } const d = p.p.distanceTo(ball.p) - p.rad; const pick = this.can(p, lim); const wantDyn = p.s < ball.r * 6.5;
      if (!p.body) { if (!pick && d < near) this.activate(p, wantDyn); }
      else if (p.state === 'fixed') { if (pick || d > near * 1.4) this.deactivate(p); else if (wantDyn && !p.type.item.trimesh && !p.type.item.trunk && !p.type.item.fixed) this.activate(p, true); }
      else if (d > near * 1.8 || (p.body.isSleeping() && pick && p.cool <= 0)) this.deactivate(p); }
  }
  /** Magnet: drag everything he could pick up towards the ball. */
  pull(ball: BallState, dt: number) { const lim = this.limit(ball.r), R = ball.r * 4.4;
    for (const p of this.all) { if (p.state === 'stuck' || p.state === 'buried' || p.state === 'fixed' || !this.can(p, lim) || p.cool > 0) continue; const d = p.p.distanceTo(ball.p); if (d > R + p.rad || d < 1e-5) continue; if (!this.pulled.has(p)) { this.wakeAbove(p); this.deactivate(p); this.pulled.add(p); }
      const sp = ball.r * (1.5 + 11 * (1 - clamp(d / R)) ** 1.5); v2.copy(ball.p).sub(p.p).divideScalar(d); p.p.addScaledVector(v2, Math.min(sp * dt, d)); p.q.premultiply(q.setFromAxisAngle(v.set(v2.z, 0.3, -v2.x).normalize(), dt * 5)); p.p.y = Math.max(p.p.y, Math.min(p.rad * 0.5, p.pp.y)); } }
  /** Let go of anything still on its way. */
  release() { for (const p of this.pulled) if (p.state === 'idle') { this.activate(p, true, new THREE.Vector3()); p.cool = 0.05; } this.pulled.clear(); }
  /** Things resting on a removed support should fall. */
  wakeAbove(r: Prop) { const top = this.topOf(r); for (const p of this.all) if (p.state === 'idle' && p !== r && p.p.y > r.p.y && p.p.y < top + p.rad * 1.6 && Math.hypot(p.p.x - r.p.x, p.p.z - r.p.z) < r.rad) { this.activate(p, true, v2.set(0, 0, 0).clone()); p.cool = 0.12; } }
  step(dt: number) { const S = this.phys.S; for (const p of this.live) { if (p.cool > 0) p.cool -= dt; if (p.state !== 'dyn') continue; p.pp.copy(p.p); p.pq.copy(p.q); const b = p.body!; if (b.isSleeping()) continue; const t = b.translation(), r = b.rotation(); p.p.set(t.x / S, t.y / S, t.z / S); p.q.set(r.x, r.y, r.z, r.w); if (p.p.y < -1) { p.p.y = p.rad; b.setTranslation(v.copy(p.p).multiplyScalar(S), true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); } } }
  /** Passengers that have become small next to the ball switch to their light version. */
  private ballLod(t: PropType, r: number) { t.onBall.visible = t.ballList.length > 0; if (t.far) { const g = t.item.size < r * (r > 5 ? 0.7 : 0.3) ? t.far.geometry : t.geo; if (t.onBall.geometry !== g) t.onBall.geometry = g; } }
  /** Forget loose things that have become too small to see. */
  retire(r: number) { let n = 0; for (const p of this.all) if (p.state === 'idle' && p.rad < r * 0.03) { p.state = 'buried'; n++; } if (n || this.all.some((p) => p.state === 'buried')) this.all = this.all.filter((p) => p.state !== 'buried'); }
  /** Rebuild every live body after a rescale by factor k. */
  rescale(k: number) { for (const p of [...this.live]) { const dyn = p.state === 'dyn'; if (!dyn) { this.activate(p, false); continue; } const l = p.body!.linvel(), a = p.body!.angvel(), sl = p.body!.isSleeping(), cool = p.cool; const pp = p.pp.clone(), pq = p.pq.clone(); this.activate(p, true, sl ? undefined : new THREE.Vector3(l.x, l.y, l.z).divideScalar(this.phys.S / k), new THREE.Vector3(a.x, a.y, a.z)); p.cool = cool; p.pp.copy(pp); p.pq.copy(pq); } }

  /** Distance from the ball centre to the item's oriented box; closest point is left in `hit`. */
  hit = new THREE.Vector3();
  distance(p: Prop, c: THREE.Vector3) { const tr = p.type.item.trunk; if (tr) { const dx = c.x - p.p.x, dz = c.z - p.p.z, d = Math.hypot(dx, dz) || 1e-6, k = Math.min(1, tr * p.s / d); this.hit.set(p.p.x + dx * k, c.y, p.p.z + dz * k); return Math.max(0, d - tr * p.s); } const h = p.type.half; v.copy(c).sub(p.p).applyQuaternion(q.copy(p.q).invert()); v2.set(clamp(v.x, -h.x * p.s, h.x * p.s), clamp(v.y, -h.y * p.s, h.y * p.s), clamp(v.z, -h.z * p.s, h.z * p.s)); const d = v.distanceTo(v2); this.hit.copy(v2).applyQuaternion(p.q).add(p.p); return d; }
  stick(p: Prop, ball: BallState) {
    const resting = p.state === 'idle'; if (resting) this.wakeAbove(p); this.deactivate(p); p.state = 'stuck'; p.crush = 1;
    this.distance(p, ball.p); // sink the contact point slightly below the surface
    const dir = v2.copy(this.hit).sub(ball.p); const dl = dir.length(); if (dl < 1e-6) dir.set(0, 1, 0); else dir.divideScalar(dl); const thin = Math.min(p.type.half.x, p.type.half.y, p.type.half.z) * p.s; const want = ball.r - Math.min(thin * 0.8, ball.r * 0.14);
    if (p.type.item.tier > 5 && !p.type.item.wobbly) { dir.y = Math.max(dir.y, -0.75); dir.normalize(); p.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, dir).multiply(q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.s)); p.p.copy(ball.p).addScaledVector(dir, ball.r * 0.985 + p.type.half.y * p.s * 0.85); /* land lands the right way up */ } else p.p.addScaledVector(dir, want - dl); q.copy(ball.q).invert(); p.lp.copy(p.p).sub(ball.p).applyQuaternion(q); p.lq.copy(q).multiply(p.q); p.outer = this.outerOf(p);
    const t = p.type; p.slot = t.ballList.length; t.ballList.push(p); this.writeBall(p); this.stuck.push(p);
  }
  /** Put an item at an exact place on the ball, in the ball's own frame. */
  fix(p: Prop, lp: THREE.Vector3, lq: THREE.Quaternion) { p.state = 'stuck'; p.crush = 1; p.lp.copy(lp); p.lq.copy(lq); p.outer = this.outerOf(p); p.slot = p.type.ballList.length; p.type.ballList.push(p); this.writeBall(p); this.stuck.push(p); }
  /** Press everything sticking out on one side (a direction in the ball's own frame) down inside the ball. */
  tuck(dir: THREE.Vector3, r: number, cos: number) { for (const p of this.stuck) if (p.outer > r * 1.02 && p.lp.dot(dir) > p.lp.length() * cos) { p.lp.multiplyScalar(0.02); p.outer = Math.min(r * 0.9, this.outerOf(p)); this.writeBall(p); } }
  private outerOf(p: Prop) { let o = 0; const h = p.type.hull, sq = this.squash(p, m2); for (let i = 0; i < h.length; i += 3) o = Math.max(o, v.set(h[i], h[i + 1], h[i + 2]).multiplyScalar(p.s).applyQuaternion(p.lq).applyMatrix4(sq).add(p.lp).length()); return o; }
  /** Flattens an item towards the ball's surface, like a car in a crusher. */
  squash(p: Prop, out: THREE.Matrix4) { const k = p.crush, t = 0.72 + 0.28 * k, d = k - t; n3.copy(p.lp).normalize(); const { x, y, z } = n3; return out.set(t + d * x * x, d * x * y, d * x * z, 0, d * x * y, t + d * y * y, d * y * z, 0, d * x * z, d * y * z, t + d * z * z, 0, 0, 0, 0, 1); }
  /** An item's place on the ball, in the ball's frame. */
  local(p: Prop, out: THREE.Matrix4) { out.compose(v0, p.lq, s3.setScalar(p.s)); if (p.crush < 1) out.premultiply(this.squash(p, m2)); return out.setPosition(p.lp); }
  private turn = 0;
  /**
   * The ball's own weight. Whatever is underneath gets pressed a little flatter each time round, then rides at the surface
   * as part of the crust until it is too small to matter.
   */
  press(dt: number, ball: BallState, core: number) {
    this.turn = (this.turn + 1) % 3; dt *= 3; const lim = 230; let extra = this.stuck.length - lim; q.copy(ball.q); const down = v3.set(0, -1, 0).applyQuaternion(q.invert()), moving = clamp(Math.hypot(ball.v.x, ball.v.z) / (ball.r * 4));
    for (let i = 0; i < this.stuck.length; i++) { if (i % 3 !== this.turn) { if (extra > 0) extra--; continue; } const p = this.stuck[i], L = p.lp.length(), rel = p.s / ball.r; const under = p.lp.dot(down) / L; const flat = 0.2 + 0.12 * ((p.s * 977) % 1); let hit = false;
      if (under > 0.35 && p.crush > flat && moving > 0.05) { p.crush = Math.max(flat, p.crush * Math.exp(-dt * moving * 1.05 / (0.45 + rel))); hit = true; }
      if (p.crush < 0.8) { const h = p.type.half, ext = (Math.abs(n3.copy(p.lp).normalize().dot(v.set(1, 0, 0).applyQuaternion(p.lq))) * h.x + Math.abs(n3.dot(v.set(0, 1, 0).applyQuaternion(p.lq))) * h.y + Math.abs(n3.dot(v.set(0, 0, 1).applyQuaternion(p.lq))) * h.z) * p.s * p.crush; const done = rel < 0.1 || (extra > 0 && p.crush < 0.5); const want = done ? core * 0.93 - ext * 2 : core * 0.985 + ext * 0.15; const nl = damp(L, want, (0.8 - p.crush) * 4 + 0.4, dt); if (Math.abs(nl - L) > ball.r * 1e-4) { p.lp.multiplyScalar(nl / L); hit = true; } }
      if (extra > 0) extra--; if (hit) { p.outer = this.outerOf(p); this.writeBall(p); } }
  }
  private writeBall(p: Prop) { const im = p.type.onBall; im.setMatrixAt(p.slot, this.local(p, m)); im.setColorAt(p.slot, p.tint); im.count = p.type.ballList.length; im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true; }
  private unslot(p: Prop) { const l = p.type.ballList, last = l.pop()!; if (last !== p) { last.slot = p.slot; l[p.slot] = last; this.writeBall(last); } p.type.onBall.count = l.length; p.slot = -1; }
  bury(core: number) { for (let i = this.stuck.length - 1; i >= 0; i--) { const p = this.stuck[i]; if (p.outer < core * 0.985) { this.unslot(p); p.state = 'buried'; this.stuck.splice(i, 1); } } }
  /** Knock the most recent items off. Returns those that fell. */
  shed(n: number, ball: BallState, dir: THREE.Vector3): Prop[] {
    const out: Prop[] = []; while (n-- > 0 && this.stuck.length > 3) { const i = this.stuck.length - 1 - Math.floor(Math.random() * Math.min(6, this.stuck.length - 1)); const p = this.stuck.splice(i, 1)[0]; this.unslot(p);
      p.p.copy(p.lp).applyQuaternion(ball.q).add(ball.p); p.q.copy(ball.q).multiply(p.lq); p.p.y = Math.max(p.p.y, p.rad * 0.6); const rel = v.copy(p.p).sub(ball.p).normalize().clone(); p.p.addScaledVector(rel, p.rad * 0.6); p.state = 'idle'; p.crush = 1;
      const g = ball.r; this.activate(p, true, rel.multiplyScalar(5 * g).addScaledVector(dir, 3 * g).add(v2.set(0, 8 * g, 0)), new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9))); p.cool = 1.3; out.push(p); }
    return out;
  }
  render(cam: THREE.Camera, camPos: THREE.Vector3, S: number, alpha: number, minPx: number, r: number) { 
    this.frustum.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const sph = new THREE.Sphere();
    for (const t of this.types.values()) { if (this.hid(t.item)) { t.world.visible = false; if (t.far) t.far.visible = false; t.onBall.visible = false; continue; } const shade = Math.min(r * 80, r * 9 + t.item.size * (r > 5 ? 16 : 45)), tiny = r > 5 ? 0.0017 : 0; let nn = 0, nf = 0, near = false; const lod = t.far;
      if (t.item.size * 0.6 < r * (0.03 + 0.02 * smooth(5, 10, r))) { t.world.visible = false; if (lod) lod.visible = false; this.ballLod(t, r); continue; }
      for (const p of t.props) { if (p.state === 'stuck' || p.state === 'buried') continue; const d = p.p.distanceTo(camPos); if (p.rad / d < minPx) continue; const g = SWEEP.on ? grown(p.p.x, p.p.z, t.item.tier) : 1; if (g < 0.02) continue;
        if (d < shade) near = true; (t.item.tier === 8 ? sph.center.copy(p.p) : seenAt(p.p, sph.center)).multiplyScalar(S); sph.radius = (p.rad * 2 + Math.min(p.p.y + p.rad, 1) * 2) * S; if (!this.frustum.intersectsSphere(sph)) continue;
        if (p.state === 'dyn') m.compose(v.lerpVectors(p.pp, p.p, alpha), q.slerpQuaternions(p.pq, p.q, alpha), s3.setScalar(p.s)); else { v.copy(p.p).setY(p.p.y * g); m.compose(p.type.item.key === 'moon' ? seenAt(v, s3).clone() : v, p.q, s3.setScalar(p.s * g)); } const far = lod && p.rad / d < (r > 5 ? 0.06 : 0.045); if (p.rad / d < tiny) continue; const im = far ? lod : t.world, n = far ? nf++ : nn++; im.setMatrixAt(n, m); im.setColorAt(n, p.tint); }
      for (const [im, n] of [[t.world, nn], [lod, nf]] as const) { if (!im) continue; im.count = n; im.visible = n > 0; im.castShadow = near && t.item.look !== 'glass' && (r < 5 || t.item.size > r * 0.12); if (n) { im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true; } } this.ballLod(t, r); }
  }
}
