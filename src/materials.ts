import * as THREE from 'three';
import type { CSM } from 'three/examples/jsm/csm/CSM.js';

/** Direction pointing toward the sun. Low and ahead of the player: everything is back-lit. */
export const SUN = new THREE.Vector3(-0.66, 0.40, -0.70).normalize();
export const SUN_COLOR = new THREE.Color('#ffc996');
/** Uniforms shared by every patched shader. Positions are in metres. */
export const U = { uTime: { value: 0 }, uBall: { value: new THREE.Vector4(0, 0, 0, 0.01) }, /** ball centre in view space, radius in sim units */ uView: { value: new THREE.Vector4(0, 0, -5, 0.5) }, /** patch of grass pressed flat for close-ups: x, z, radius, amount */ uFlat: { value: new THREE.Vector4(0, 0, 1, 0) }, /** the planet: ground point under the ball in view space, and how far round him stays flat */ uGB: { value: new THREE.Vector4(0, 0, 0, 1) }, /** planet radius in sim units; 0 is a flat world */ uGR: { value: 0 }, /** instances longer than this are not bent */ uGM: { value: 1e30 }, /** the planet's own copy of uGB and uGR, so that it can be rolled up while everything else stays put */ uPB: { value: new THREE.Vector4(0, 0, 0, 1) }, uPR: { value: 0 } };
/** The world is stored flat and wrapped round a sphere as it is drawn, so rolling and collisions never know. */
export const BEND = `uniform vec4 uGB; uniform float uGR, uGM; vec3 gBU = vec3(0.), gBL = vec3(0.); float gBA = 0.;
/* tip a normal over with the ground it stands on */ vec3 bendN(vec3 n){ if (gBA <= 0.) return n; float u = dot(n, gBU), l = dot(n, gBL), c = cos(gBA) - 1., s = sin(gBA); return n + gBU * (u * c - l * s) + gBL * (l * c + u * s); }
vec4 toGlobe(vec4 mv){ if (uGR <= 0.) return mv; vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, q = mv.xyz - uGB.xyz; float h = dot(q, up); vec3 l = q - up * h; float d = length(l); if (d <= uGB.w) return mv;
  float a = min((d - uGB.w) / uGR, 3.), s = sin(a * .5); gBU = up; gBL = l / d; gBA = a; return vec4(uGB.xyz + l / d * (uGB.w + sin(a) * (uGR + h)) + up * (h - 2. * s * s * (uGR + h)), 1.); }`;
export const globe = { R: 0, r0: 1, x: 0, z: 0 };
/** The same wrap for one point, in metres: where something will be seen. */
export function seenAt(p: THREE.Vector3, out: THREE.Vector3) { out.copy(p); if (!globe.R) return out; const dx = p.x - globe.x, dz = p.z - globe.z, d = Math.hypot(dx, dz); if (d <= globe.r0) return out; const a = Math.min((d - globe.r0) / globe.R, 3), h = globe.R + p.y, l = (globe.r0 + Math.sin(a) * h) / d; return out.set(globe.x + dx * l, Math.cos(a) * h - globe.R, globe.z + dz * l); }
/** Dissolve anything that comes between the lens and the ball. */
export const DISSOLVE = `{ vec3 P = -vViewPosition; float D = length(uView.xyz); vec3 dr = uView.xyz / D; float t = dot(P, dr); float rr = length(P - dr * t) / (uView.w * (.55 + 1.75 * clamp(t / D, 0., 1.))); float k = smoothstep(D - uView.w * 1.9, D - uView.w * 3.2, t) * smoothstep(1.35, .8, rr); k = max(k, smoothstep(uView.w * 2.4, uView.w * 1.2, length(P))); if (k > .02 && k * 1.02 > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard; }`;
const sunGLSL = `vec3(${SUN.x.toFixed(5)},${SUN.y.toFixed(5)},${SUN.z.toFixed(5)})`;

// Replace stock fog with sun-tinted aerial haze. Applies to every material in the scene.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogPos;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogPos = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;\nvarying vec3 vFogPos;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear;\nuniform float fogFar;\n#endif\n#endif';
THREE.ShaderChunk.fog_fragment = `if (!(dot(gl_FragColor.rgb, vec3(1.)) < 200.)) gl_FragColor.rgb = vec3(.35, .24, .14);
#if defined(USE_FOG) && defined(FOG_EXP2)
  { float fd = length(vFogPos); float ff = 1.0 - exp(-fogDensity * fd);
    vec3 wd = normalize((vec4(vFogPos, 0.0) * viewMatrix).xyz);
    float sg = pow(max(dot(wd, ${sunGLSL}), 0.0), 5.0);
    vec3 fc = mix(fogColor, fogColor * vec3(2.31, 2.03, 1.72), sg * 0.6);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff * 0.94); }
#endif`;

export const NOISE = `
float h31(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ return vn3(p)*.55 + vn3(p*2.3+7.1)*.3 + vn3(p*5.1+3.7)*.15; }
`;

let csm: CSM | null = null;
export const setCSM = (c: CSM) => { csm = c; };
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
export function prep<T extends THREE.Material>(mat: T, key: string, patch?: (s: Shader) => void): T {
  csm!.setupMaterial(mat); const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.uniforms.uTime = U.uTime; s.uniforms.uBall = U.uBall; s.uniforms.uView = U.uView; s.uniforms.uFlat = U.uFlat; s.uniforms.uGB = U.uGB; s.uniforms.uGR = U.uGR; s.uniforms.uGM = U.uGM; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <project_vertex>', '#include <project_vertex>\nbool rigid = false;\n#ifdef USE_INSTANCING\nrigid = uGR > 0. && length(instanceMatrix[0].xyz) * length(modelMatrix[0].xyz) > uGM; /* the Moon keeps its shape */\n#endif\nif (!rigid) mvPosition = toGlobe(mvPosition); gl_Position = projectionMatrix * mvPosition;\n#ifdef STANDARD\nvNormal = bendN(vNormal);\n#endif'); patch?.(s); };
  mat.customProgramCacheKey = () => key; return mat;
}

export type Look = 'food' | 'gloss' | 'metal' | 'matte' | 'glass' | 'paint' | 'chitin' | 'fur' | 'biscuit' | 'starlit';
const LOOKS: Record<Look, { rough: number; metal?: number; clear?: number; noise: number; amp: number; sss: number; bump: number; irid?: number; /** lights itself */ glow?: number }> = {
  starlit: { rough: 0.7, noise: 4, amp: 0.1, sss: 0, bump: 0, glow: 1.5 },
  food: { rough: 0.55, clear: 0.12, noise: 9, amp: 0.34, sss: 0.55, bump: 0.35 },
  gloss: { rough: 0.24, clear: 0.7, noise: 5, amp: 0.22, sss: 0.6, bump: 0.05 },
  metal: { rough: 0.27, metal: 0.92, noise: 14, amp: 0.18, sss: 0, bump: 0.12 },
  matte: { rough: 0.85, noise: 8, amp: 0.3, sss: 0.3, bump: 0.3 },
  glass: { rough: 0.05, clear: 1, noise: 3, amp: 0.05, sss: 0.9, bump: 0 },
  paint: { rough: 0.62, noise: 30, amp: 0.22, sss: 0.15, bump: 0.1 },
  chitin: { rough: 0.28, clear: 0.8, noise: 6, amp: 0.3, sss: 0.35, bump: 0.12, irid: 0.5 },
  fur: { rough: 0.95, noise: 34, amp: 0.5, sss: 0.85, bump: 0.9 },
  biscuit: { rough: 0.8, noise: 16, amp: 0.42, sss: 0.35, bump: 0.8 },
};
const cache = new Map<string, THREE.MeshPhysicalMaterial>();
/** One material family for every prop, whatever pack it came from. */
/** `rigid` ones belong in space, where nothing is wrapped round a planet. */
export function look(kind: Look, rigid = false): THREE.MeshPhysicalMaterial {
  let m = cache.get(kind + (rigid ? '-r' : '')); if (m) return m; const L = LOOKS[kind];
  m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: L.rough, metalness: L.metal ?? 0, clearcoat: L.clear ?? 0, clearcoatRoughness: 0.18, iridescence: L.irid ?? 0, iridescenceIOR: 1.6 });
  if (kind === 'glass') { m.transparent = true; m.opacity = 0.42; m.depthWrite = false; m.side = THREE.DoubleSide; }
  prep(m, 'look-' + kind, (s) => { if (rigid) s.uniforms.uGR = { value: 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform vec4 uView;\n${NOISE}`)
      .replace('#include <color_fragment>', `${DISSOLVE}\n#include <color_fragment>\nfloat nz = fbm3(vOP * ${(L.noise * 1.5).toFixed(1)} + 11.0);\ndiffuseColor.rgb *= ${(1 - L.amp / 2).toFixed(3)} + ${L.amp.toFixed(3)} * nz;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (nz - .5) * .35, .04, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float bf = 1. - smoothstep(.12, .45, length(fwidth(vOP * ${(L.noise * 1.5).toFixed(1)}))); float bx = dFdx(nz) * bf, by = dFdy(nz) * bf;
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float dt = dot(dpx, r1);
        vec3 gr = sign(dt) * (bx * r1 + by * r2); float sc = length(dpx) + length(dpy);
        vec3 nn = abs(dt) * normal - gr * ${L.bump.toFixed(2)} * min(sc * 6., 0.006 * length(vViewPosition)); if (dot(nn, nn) > 1e-20) normal = normalize(nn); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 V = normalize(vViewPosition); vec3 sv = (viewMatrix * vec4(${sunGLSL}, 0.)).xyz;
        ${L.glow ? `totalEmissiveRadiance += diffuseColor.rgb * ${L.glow.toFixed(2)};` : ''} float fr = pow(clamp(1. - abs(dot(normal, V)), 0., 1.), 3.); float back = pow(clamp(dot(-V, sv) * .5 + .5, 0., 1.), 3.);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .60, .30) * back * (${(L.sss * 0.9).toFixed(3)} * fr + ${(L.sss * 0.16).toFixed(3)}); }`);
  });
  cache.set(kind + (rigid ? '-r' : ''), m); return m;
}
