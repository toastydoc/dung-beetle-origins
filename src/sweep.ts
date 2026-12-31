import * as THREE from 'three';
import { smooth } from './util';

/** One place becoming the next without a cut: a front spreads out from under the ball. Behind it the old ground has gone and the new things have grown. */
export const SWEEP = { on: false, x: 0, z: 0, /** how far out the front is, in metres */ F: 1, /** the tier that is growing */ tier: 0, /** everything up to this tier sinks away */ leave: 0 };
/** Where the old ground stops, as x, z, radius. Past there the new ground shows from the start, so the horizon is never empty. */
export const OLD = { value: new THREE.Vector3(0, 0, 1e9) };
const uFront = { value: new THREE.Vector4(0, 0, 1, 0) };
/** How far behind the front a point is: 0 not reached, 1 well inside. */
const inside = (x: number, z: number) => 1 - smooth(0.7, 1, Math.hypot(x - SWEEP.x, z - SWEEP.z) / SWEEP.F);
/** The size something standing here should be drawn at just now, 0 to 1. */
export function grown(x: number, z: number, tier: number) { if (!SWEEP.on) return 1; if (tier === SWEEP.tier) return inside(x, z); return tier <= SWEEP.leave ? 1 - inside(x, z) : 1; }
export function setFront(F: number) { SWEEP.F = F; uFront.value.set(SWEEP.x, SWEEP.z, F, 0); }

type Sw = { value: number };
const each = (root: THREE.Object3D, f: (m: THREE.Mesh, mat: THREE.Material) => void) => root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) f(m, m.material as THREE.Material); });
/** Rings of hills sink and rise instead of dissolving. */
const ring = (m: THREE.Mesh) => m.geometry.type === 'CylinderGeometry';
/** Teach every sheet of ground under root to dissolve at the front. Call before anything is compiled. */
export function sweepable(root: THREE.Object3D) {
  each(root, (mesh, mat) => { if (ring(mesh) || mat.userData.sw || /* shared with the things on the ball */ mat.customProgramCacheKey().startsWith('look-')) return; const sw: Sw = mat.userData.sw = { value: 0 }, base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.uniforms.uSw = sw; s.uniforms.uFront = uFront; s.uniforms.uOld = OLD; s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vSw;\nvoid main() { vSw = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec2 vSw; uniform float uSw; uniform vec4 uFront; uniform vec3 uOld;\nvoid main() { if (uSw != 0.) { vec2 sd = vSw - uFront.xy; float sa = atan(sd.y, sd.x), se = length(sd) / uFront.z * (1. + .05 * sin(sa * 5. + 1.) + .035 * sin(sa * 13. + 2.) + .02 * sin(sa * 31.)); float si = 1. - smoothstep(.78, 1., se), dh = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * .998 + .001; if (uSw > 0. ? si < dh && length(vSw - uOld.xy) < uOld.z * .985 : si >= dh) discard; }`); };
    mat.customProgramCacheKey = () => key + '-sw'; });
}
/** 1 arrives behind the front, -1 leaves as it passes, 0 is left alone. */
export const mark = (root: THREE.Object3D, how: number, skip?: (m: THREE.Mesh) => boolean) => each(root, (m, mat) => { if (mat.userData.sw) (mat.userData.sw as Sw).value = skip?.(m) ? 0 : how; });
/** Hills raised to k of their height; the rest is still under the ground. */
export const hills = (root: THREE.Object3D, k: number) => each(root, (m) => { if (ring(m)) { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); m.position.y = (k - 1) * m.geometry.boundingBox!.max.y * 1.02; m.visible = k > 0.002; } });
