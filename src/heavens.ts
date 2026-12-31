import * as THREE from 'three';
import { NOISE, SUN } from './materials';

/** The sky from outside: air hugging the planet's edge, thinning to black with stars as he outgrows it. */
export class Heavens {
  /** planet centre as seen from the camera, in planet radii; w is how far out he has got, 0 to 1 */
  uC = { value: new THREE.Vector4(0, -1, 0, 0) }; uTime = { value: 0 }; /** fades in over the old sky */ uK = { value: 1 }; /** 1 once there is no planet under him */ uSp = { value: 0 }; /** how many stars are left */ uSt = { value: 1 }; mesh: THREE.Mesh;
  constructor() {
    const m = new THREE.ShaderMaterial({ depthWrite: false, transparent: true, side: THREE.BackSide, uniforms: { uC: this.uC, uTime: this.uTime, uK: this.uK, uSp: this.uSp, uSt: this.uSt, uSun: { value: SUN } }, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec4 uC; uniform vec3 uSun; uniform float uTime, uK, uSp, uSt;\n${NOISE}
        float stars(vec3 q, float n, float cut){ vec3 p = q * n, i = floor(p); float h = h31(i); if (h < cut) return 0.; vec3 o = vec3(h31(i + 3.1), h31(i + 7.7), h31(i + 5.3)) * .6 + .2; float r = length(fract(p) - o); return smoothstep(.17, 0., r) * (.35 + .65 * fract(h * 91.)); }
        void main(){ vec3 r = normalize(d); float t = dot(r, uC.xyz), b = t > 0. ? length(uC.xyz - r * t) : length(uC.xyz), alt = max(b - 1., 0.); float s = uC.w, sd = max(dot(r, uSun), 0.);
          float air = 1. - uSp; float thick = exp(-alt * mix(2.6, 15., s)) * air, thin = exp(-alt * mix(.55, 5., s)) * air; s = max(s, uSp); vec3 blue = mix(vec3(.07, .19, .42), vec3(.04, .16, .42), s), pale = mix(vec3(.5, .62, .7), vec3(.34, .62, .86), s); vec3 c = mix(vec3(.0035, .005, .013), blue, thin * mix(1., .75, s)); c = mix(c, pale, thick * .86);
          c = mix(c, vec3(1.25, .82, .5), thick * pow(sd, 5.) * .7); c += vec3(1., .72, .45) * air * (pow(sd, 90.) * .55 + pow(sd, 9.) * .1 * thin); c += vec3(9., 7.4, 5.4) * air * smoothstep(.99965, .9998, sd);
          float dark = s * (1. - thin); float band = exp(-pow(dot(r, normalize(vec3(.42, .5, -.75))) * 3.4, 2.)); float mw = band * fbm3(r * 5. + 3.) * smoothstep(.3, .75, fbm3(r * 9. + 11.)); c += dark * (vec3(.09, .085, .13) * mw + vec3(1., .95, .86) * (stars(r, 64., .955) * 1.1 + stars(r + 9., 130., .95 - .05 * band) * .5)); if (uSp > 0.) { vec3 q = r * 2.1 + vec3(3., 1., 7.); float w = fbm3(q * 1.7) * 1.6; float n1 = fbm3(q + w), n2 = fbm3(q * 1.6 - w + 9.), n3 = fbm3(r * 11. + w); vec3 cl = vec3(.05, .1, .3) * smoothstep(.42, .8, n1) + vec3(.34, .07, .2) * pow(smoothstep(.45, .82, n2), 1.5) + vec3(.04, .22, .24) * smoothstep(.55, .85, fbm3(q * 1.3 + 20.)); cl *= .55 + .9 * n3; cl += vec3(.5, .34, .22) * band * band * pow(n3, 2.) * .8; c += uSp * uSt * cl * .75; c += uSp * uSt * vec3(1., .93, .85) * stars(r + 4., 52., .975) * 2.6; }
          c = mix(vec3(.0012, .0012, .0025), c, mix(1., uSt, uSp)); gl_FragColor = vec4(c, uK); }` });
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -900;
  }
}
