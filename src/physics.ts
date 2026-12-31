import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { RigDef } from './rigs';
import { newPoses } from './rigs';
import { type Pose, clamp, pose, rnd } from './util';

/** Collision groups. Limbs on the ball touch only a ghost copy of it, so they can never disturb steering. */
const G = { STATIC: 1, BALL: 2, PROP: 4, RAG: 8, STUCK: 16, GHOST: 32 };
const grp = (m: number, f: number) => (m << 16) | f;
export const GROUPS = {
  static: grp(G.STATIC, G.BALL | G.PROP | G.RAG), ball: grp(G.BALL, G.STATIC | G.PROP | G.RAG), prop: grp(G.PROP, G.STATIC | G.BALL | G.PROP | G.RAG),
  /** the ball while it slips out of a gap it cannot leave */ slip: grp(G.BALL, G.STATIC),
  rag: grp(G.RAG, G.STATIC | G.BALL | G.PROP), stuck: grp(G.STUCK, G.GHOST), ghost: grp(G.GHOST, G.STUCK),
};
export const STEP = 1 / 120;
export const R_MIN = 0.5, R_MAX = 2;

/**
 * The game keeps all state in metres. Physics and rendering run in "sim units" = metres * S,
 * with S chosen so the ball radius always stays between R_MIN and R_MAX.
 */
export class Phys {
  world!: RAPIER.World; S = 50; ground!: RAPIER.RigidBody; ghost!: RAPIER.RigidBody; ghostCol!: RAPIER.Collider;
  static async init() { await RAPIER.init(); }
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -10, z: 0 }); this.world.timestep = STEP; this.world.numSolverIterations = 6;
    this.ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -50, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(60000, 50, 60000).setFriction(0.9).setCollisionGroups(GROUPS.static), this.ground);
    this.ghost = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.ghostCol = this.world.createCollider(RAPIER.ColliderDesc.ball(1).setFriction(0.5).setCollisionGroups(GROUPS.ghost), this.ghost);
  }
  step() { this.world.step(); }
}

const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion(), qi = new THREE.Quaternion();
export interface Vel { l: THREE.Vector3; a: THREE.Vector3 }
export interface BallState { p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3; r: number }

/** Jointed ragdoll built from a rig definition. Poses are in metres; bodies are in sim units. */
export class Ragdoll {
  bodies: RAPIER.RigidBody[] = []; prev: Pose[]; cur: Pose[]; stuck: { part: number; p: THREE.Vector3; q: THREE.Quaternion } | null = null; age = 0; flail = 1; private kick = 0;
  constructor(public phys: Phys, public def: RigDef, public scale: number, poses: Pose[], vels: Vel[]) {
    this.prev = newPoses(def); this.cur = newPoses(def); poses.forEach((p, i) => { this.prev[i].p.copy(p.p); this.prev[i].q.copy(p.q); this.cur[i].p.copy(p.p); this.cur[i].q.copy(p.q); });
    this.build(vels);
  }
  build(vels: Vel[]) {
    const { world, S } = this.phys, k = this.scale * S; const groups = this.stuck ? GROUPS.stuck : GROUPS.rag;
    this.bodies = this.def.parts.map((d, i) => {
      const P = this.cur[i], anchor = this.stuck?.part === i; const desc = anchor ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.dynamic();
      desc.setTranslation(P.p.x * S, P.p.y * S, P.p.z * S).setRotation(P.q).setLinearDamping(0.25).setAngularDamping(1.4).setAdditionalSolverIterations(4);
      const b = world.createRigidBody(desc); if (!anchor) { const v = vels[i]; b.setLinvel(tv.copy(v.l).multiplyScalar(S), false); b.setAngvel(v.a, false); if (this.stuck) b.setGravityScale(0.55, false); }
      tv.set(...d.b).sub(tv2.set(...d.a)); const L = tv.length(), r = Math.max(d.r, 0.02) * k;
      const c = L * k > r * 0.2 ? RAPIER.ColliderDesc.capsule(L * k / 2, r).setRotation(tq.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, tv.normalize())) : RAPIER.ColliderDesc.ball(r);
      // Even masses along a chain keep the joints stiff; true volumes would make thin limbs unstable.
      c.setMass(d.limb ? 0.5 * k ** 3 * 0.02 : k ** 3 * 0.02).setFriction(0.7).setRestitution(0.1).setCollisionGroups(groups); world.createCollider(c, b); return b;
    });
    this.def.parts.forEach((d, i) => { if (d.parent < 0) return; const P = this.def.parts[d.parent];
      const a1 = { x: (d.joint[0] - P.center.x) * k, y: (d.joint[1] - P.center.y) * k, z: (d.joint[2] - P.center.z) * k }, a2 = { x: (d.joint[0] - d.center.x) * k, y: (d.joint[1] - d.center.y) * k, z: (d.joint[2] - d.center.z) * k };
      if (d.hinge) { const j = RAPIER.JointData.revolute(a1, a2, { x: d.hinge.axis[0], y: d.hinge.axis[1], z: d.hinge.axis[2] }); j.limitsEnabled = true; j.limits = [d.hinge.min, d.hinge.max]; world.createImpulseJoint(j, this.bodies[d.parent], this.bodies[i], true); }
      else world.createImpulseJoint(RAPIER.JointData.spherical(a1, a2), this.bodies[d.parent], this.bodies[i], true); });
  }
  velocities(): Vel[] { const S = this.phys.S; return this.bodies.map((b) => { const l = b.linvel(), a = b.angvel(); return { l: new THREE.Vector3(l.x, l.y, l.z).divideScalar(S), a: new THREE.Vector3(a.x, a.y, a.z) }; }); }
  free() { for (const b of this.bodies) this.phys.world.removeRigidBody(b); this.bodies = []; }
  /** Rebuild at the current phys.S. `vels` must have been captured before S changed. */
  rebuild(vels: Vel[]) { this.free(); this.build(vels); }
  /** Glue one part to the ball. The other parts keep simulating. */
  attach(ball: BallState, prefer?: number) {
    const vels = this.velocities(); let best = 0, bd = 1e9;
    this.cur.forEach((p, i) => { const d = p.p.distanceTo(ball.p) - this.def.parts[i].r * this.scale; if (d < bd) { bd = d; best = i; } }); if (prefer !== undefined) best = prefer;
    const c = this.cur[best]; const dir = tv.copy(c.p).sub(ball.p); if (dir.lengthSq() < 1e-12) dir.set(0, 1, 0); dir.normalize();
    const shift = dir.multiplyScalar(ball.r + this.def.parts[best].r * this.scale * 0.25).add(ball.p).sub(c.p).clone(); for (let i = 0; i < this.cur.length; i++) { this.cur[i].p.add(shift); this.prev[i].p.copy(this.cur[i].p); this.prev[i].q.copy(this.cur[i].q); }
    qi.copy(ball.q).invert(); this.stuck = { part: best, p: c.p.clone().sub(ball.p).applyQuaternion(qi), q: qi.clone().multiply(c.q) }; this.age = 0; this.rebuild(vels);
  }
  /** Called before each fixed step. */
  pre(ball: BallState, dt: number) {
    this.age += dt; const S = this.phys.S;
    this.def.parts.forEach((d, i) => { // soft cone limits for ball-and-socket joints
      if (d.cone === undefined || d.parent < 0) return; const A = this.bodies[d.parent], B = this.bodies[i]; const ra = A.rotation(), rb = B.rotation();
      tq.set(ra.x, ra.y, ra.z, ra.w).invert().multiply(qi.set(rb.x, rb.y, rb.z, rb.w)); if (tq.w < 0) tq.set(-tq.x, -tq.y, -tq.z, -tq.w);
      const ang = 2 * Math.acos(clamp(tq.w, -1, 1)); if (ang <= d.cone) return; const s = Math.sqrt(Math.max(1e-9, 1 - tq.w * tq.w));
      tv.set(tq.x / s, tq.y / s, tq.z / s).applyQuaternion(qi.set(ra.x, ra.y, ra.z, ra.w)); const w = B.angvel(), wa = A.angvel(); const rel = (w.x - wa.x) * tv.x + (w.y - wa.y) * tv.y + (w.z - wa.z) * tv.z;
      const want = -Math.min(14, (ang - d.cone) * 16); if (rel > want && B.isDynamic()) { const k = (want - rel) * 0.6; B.setAngvel({ x: w.x + tv.x * k, y: w.y + tv.y * k, z: w.z + tv.z * k }, true); } });
    if (!this.stuck) return;
    // drive the glued part with the ball's predicted motion
    const a = this.bodies[this.stuck.part]; tv.copy(ball.w).multiplyScalar(dt); const an = tv.length(); const dq = an > 1e-7 ? tq.setFromAxisAngle(tv.divideScalar(an), an) : tq.identity(); qi.copy(dq).multiply(ball.q);
    a.setNextKinematicTranslation(tv.copy(this.stuck.p).applyQuaternion(qi).add(ball.p).addScaledVector(ball.v, dt).multiplyScalar(S)); a.setNextKinematicRotation(tq.copy(qi).multiply(this.stuck.q));
    // panic: random bursts of limb motion
    this.kick -= dt; const burst = this.kick <= 0; if (burst) this.kick = rnd(0.05, 0.14);
    this.bodies.forEach((b, i) => { if (!b.isDynamic()) return; const d = this.def.parts[i];
      if (burst && d.limb && Math.random() < 0.55) { const w = b.angvel(), f = 15 * this.flail; b.setAngvel({ x: w.x + rnd(-f, f), y: w.y + rnd(-f, f), z: w.z + rnd(-f, f) }, true); }
      const t = b.translation(), lo = d.r * this.scale * S; if (t.y < lo) { const v = b.linvel(); const up = Math.min((lo - t.y) * 14, 6); if (v.y < up) b.setLinvel({ x: v.x, y: up, z: v.z }, true); } });
  }
  /** Called after each fixed step. Returns false if the solver produced garbage. */
  post(): boolean {
    const S = this.phys.S; let ok = true; const vmax = 60;
    this.bodies.forEach((b, i) => { const t = b.translation(), r = b.rotation(); if (!Number.isFinite(t.x + t.y + t.z + r.w)) { ok = false; return; } this.prev[i].p.copy(this.cur[i].p); this.prev[i].q.copy(this.cur[i].q); this.cur[i].p.set(t.x / S, t.y / S, t.z / S); this.cur[i].q.set(r.x, r.y, r.z, r.w);
      const v = b.linvel(), m = Math.hypot(v.x, v.y, v.z); if (m > vmax && b.isDynamic()) b.setLinvel({ x: v.x / m * vmax, y: v.y / m * vmax, z: v.z / m * vmax }, true); const w = b.angvel(), wm = Math.hypot(w.x, w.y, w.z); if (wm > 40 && b.isDynamic()) b.setAngvel({ x: w.x / wm * 40, y: w.y / wm * 40, z: w.z / wm * 40 }, true); });
    return ok;
  }
  punch(dir: THREE.Vector3, speed: number) { const S = this.phys.S; this.bodies.forEach((b) => { if (!b.isDynamic()) return; const k = rnd(0.7, 1.25); b.setLinvel({ x: dir.x * speed * S * k, y: dir.y * speed * S * k, z: dir.z * speed * S * k }, true); b.setAngvel({ x: rnd(-14, 14), y: rnd(-14, 14), z: rnd(-14, 14) }, true); }); }
  speed() { let m = 0; for (const b of this.bodies) { const v = b.linvel(); m = Math.max(m, Math.hypot(v.x, v.y, v.z)); } return m / this.phys.S; }
}
export const lerpPose = (a: Pose, b: Pose, t: number, out: Pose = pose()) => { out.p.lerpVectors(a.p, b.p, t); out.q.slerpQuaternions(a.q, b.q, t); return out; };
export { RAPIER };
