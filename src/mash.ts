import * as THREE from 'three';
import { NOISE, prep } from './materials';
import type { PropType } from './props';
import { clamp } from './util';

const N = 64; const c = new THREE.Color(), t = new THREE.Color();
/**
 * What the ball is made of. It starts as dung; after that it is whatever he has rolled up, crushed.
 * 64 swatches are sampled from the colours of the items he really collected, and each fragment in the surface wears one.
 */
export class Mash {
  private now = new Float32Array(N * 4); private want = new Float32Array(N * 4); private next = 0; private busy = 0;
  readonly tex = new THREE.DataTexture(this.now, N, 1, THREE.RGBAFormat, THREE.FloatType); /** 0 all dung, 1 no dung showing */ readonly mix = { value: 0 }; /** light getting out through the cracks, once there is a sun in there */ readonly glow = { value: 0 };
  constructor() { this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; for (let i = 0; i < N; i++) c.setHSL(0.07 + Math.random() * 0.04, 0.5, 0.12 + Math.random() * 0.1).toArray(this.want, i * 4); this.now.set(this.want); this.tex.needsUpdate = true; }
  private put(k: THREE.Color, slots: number) { for (let i = 0; i < slots; i++) { k.toArray(this.want, this.next * 4); this.next = (this.next + 29) % N; } this.busy = 4; }
  /** Take one to three colours from the item itself. Big things leave more behind. */
  add(type: PropType, tint: THREE.Color, rel: number) {
    const a = type.geo.attributes.color as THREE.BufferAttribute | undefined; const n = rel > 0.5 ? 3 : rel > 0.15 ? 2 : 1;
    for (let i = 0; i < n; i++) { if (a) { const j = Math.floor(Math.random() * a.count); c.setRGB(a.getX(j), a.getY(j), a.getZ(j)); } else c.setRGB(0.5, 0.45, 0.4); this.put(c.multiply(tint), 1); }
  }
  addColor(k: THREE.Color) { this.put(c.copy(k), 1); }
  /** Colours for a run that starts part-way through. */
  seed(types: Iterable<PropType>, tier: number) { const l = [...types].filter((x) => (x.item.tier ?? 1) <= tier && (x.item.tier ?? 1) >= tier - 1); if (l.length) for (let i = 0; i < N; i++) this.add(l[Math.floor(Math.random() * l.length)], t.set('#ffffff'), 0.1); this.now.set(this.want); this.tex.needsUpdate = true; }
  update(dt: number, r: number) { this.mix.value = clamp(1.12 - 1.12 * Math.pow(0.0125 / Math.max(r, 0.0125), 1.5)); if (this.busy <= 0) return; this.busy -= dt; const k = 1 - Math.exp(-dt * 2); for (let i = 0; i < N * 4; i++) this.now[i] += (this.want[i] - this.now[i]) * k; this.tex.needsUpdate = true; }

  material(glaze: { value: number }, rim: { value: number }) {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.92 });
    prep(m, 'mash', (s) => { s.uniforms.uGlaze = glaze; s.uniforms.uRim = rim; s.uniforms.uMash = this.mix; s.uniforms.uGlow = this.glow; s.uniforms.uSwatch = { value: this.tex };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform float uMash;\n${NOISE}`).replace('#include <begin_vertex>', 'vOP = position; float dn = fbm3(position * 3.2 + 5.); vec3 transformed = position * mix(.955 + .085 * dn, .975 + .035 * dn, uMash);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform float uGlaze, uRim, uMash, uGlow, uTime; float gGap = 0., gMag = 0.; uniform sampler2D uSwatch; uniform mat3 normalMatrix; float gRough = .92; vec3 gTilt = vec3(0.);\n${NOISE}
        float straw(vec3 p, float sc, float sd){ vec3 c = floor(p * sc), f = fract(p * sc) - .5; vec3 d = normalize(vec3(h31(c + sd), h31(c + sd + 7.), h31(c + sd + 13.)) - .5); float t = clamp(dot(f, d), -.42, .42); return smoothstep(.065, .03, length(f - d * t)) * step(.35, h31(c + sd + 3.)); }
        vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        // one layer of broken pieces: rgb colour, a height; e is the distance to the nearest crack
        vec4 rubble(vec3 p, float sd, float fine, out float e, out vec3 id, out vec3 tilt){ vec3 ip = floor(p), fp = fract(p); float d1 = 9., d2 = 9.; vec3 v1 = vec3(0.), v2 = vec3(0.); id = ip;
          for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 g = vec3(i, j, k); vec3 o = h33(ip + g + sd); vec3 v = g + o - fp; vec3 q = abs(v); float d = mix(dot(v, v), pow(max(q.x, max(q.y, q.z)) * 1.12, 2.), step(.45, fract(o.x * 7.3))); if (d < d1) { d2 = d1; v2 = v1; d1 = d; v1 = v; id = ip + g; } else if (d < d2) { d2 = d; v2 = v; } }
          e = sqrt(d2) - sqrt(d1); vec3 h = h33(id + sd + 4.); vec3 col = texture2D(uSwatch, vec2((floor(h.x * 64.) + .5) / 64., .5)).rgb; vec3 dir = normalize(h - .5); tilt = (h - .5) * .75 + normalize(v1 - v2 + 1e-4) * (1. - smoothstep(.04, .2, e)) * -.55; float along = dot(v1, dir), cross1 = dot(v1, normalize(h.zxy - .5));
          float kind = h.y; float ridge = 0.; if (kind < .3) { ridge = smoothstep(.3, .5, abs(fract(along * 5.) - .5)) * fine; col *= 1. - .3 * ridge; } else if (kind < .45) { vec2 b = step(.55, fract(vec2(along, cross1) * 3.2)); col = mix(col, texture2D(uSwatch, vec2((floor(h.z * 64.) + .5) / 64., .5)).rgb, b.x * b.y * fine); ridge = -b.x * b.y * fine * .6; }
          col *= .72 + .5 * h.z; return vec4(col, along * .55 + h.z * .5 - ridge * .12); }`)
        .replace('#include <color_fragment>', `float hn = fbm3(vOP * 9.) * .6 + fbm3(vOP * 31.) * .4; float hf = 1. - smoothstep(.1, .5, length(fwidth(vOP * 31.))); vec3 dc = vec3(0.); float hh = 0.;
          if (uMash < .999) { float st = max(straw(vOP, 4.3, 0.), straw(vOP + .37, 6.1, 5.)); dc = mix(vec3(.06,.024,.009), vec3(.25,.115,.042), hn * 1.25 - .1); dc = mix(dc, mix(vec3(.62,.44,.19), vec3(.42,.36,.14), h31(floor(vOP * 4.3))), st * .85); hh = (fbm3(vOP * 9.) * .6 + fbm3(vOP * 31.) * .3 * hf) + st * .3 * hf; }
          if (uMash > .001) { vec3 wp = vOP + (vec3(fbm3(vOP * 5.), fbm3(vOP * 5. + 9.), fbm3(vOP * 5. + 17.)) - .5) * .09; float e1, e2; vec3 i1, i2, t1, t2; float px = length(fwidth(vOP));
            vec4 a = rubble(wp * 4.4, 0., 1. - smoothstep(.03, .12, px * 4.4), e1, i1, t1), b = rubble(wp * 9.5 + 3.7, 31., 1. - smoothstep(.03, .12, px * 9.5), e2, i2, t2);
            float big = smoothstep(.03, .03 + max(.03, px * 6.), e1) * step(.3, h31(i1 + 2.)); vec3 pc = mix(b.rgb * .9, a.rgb, big); float gap = mix(smoothstep(0., max(.16, px * 24.), e2) * .85, smoothstep(.02, .1, e1), big);
            gGap = 1. - gap; pc *= .6 + .5 * hn; pc = mix(vec3(.05, .032, .02), pc, .3 + .7 * gap); float scuff = smoothstep(.55, .75, fbm3(vOP * 21.)); pc = mix(pc, vec3(.2, .14, .09), scuff * .32);
            float lump = h31(i1 + 6.); float on = smoothstep(lump - .08, lump + .08, uMash * 1.16 - .08); dc = mix(dc, pc, on); hh = mix(hh, hn * .22 * hf, on); gTilt = mix(t2 * .7, t1, big) * on; gRough = mix(.92, .5 + .4 * h31(i1 + 8.), on * big); }
          gMag = uGlaze * smoothstep(-.25, .35, uGlaze * 1.4 - .75 + fbm3(vOP * 2.3)); dc = mix(dc, dc * .3 + vec3(.36,.42,.48) * (.6 + .4 * hn), gMag * .82); diffuseColor.rgb = dc;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(gRough, .3, gMag * .9);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .85, gMag);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(2.6, 1.05, .22) * uGlow * gGap * gGap * (.75 + .25 * sin(uTime * 1.7 + vOP.x * 5. + vOP.y * 7.)); totalEmissiveRadiance += vec3(1.5,.95,.25) * uRim * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.2);')
        .replace('#include <normal_fragment_maps>', `{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float bx = clamp(dFdx(hh), -.35, .35), by = clamp(dFdy(hh), -.35, .35); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1); vec3 nn = abs(dt) * normal - sign(dt) * (bx * r1 + by * r2) * length(vViewPosition) * mix(.007, .0085, uMash); if (dot(nn, nn) > 1e-20) normal = normalize(nn); float tl = length(gTilt); if (tl > 1e-3) normal = normalize(normal + normalize(normalMatrix * gTilt) * tl); }`); });
    return m;
  }
}
