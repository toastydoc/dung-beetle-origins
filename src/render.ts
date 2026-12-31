import * as THREE from 'three';
import { BlendFunction, BloomEffect, DepthOfFieldEffect, Effect, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { SUN, SUN_COLOR, setCSM } from './materials';
import { Heavens } from './heavens';
import { sky } from './assets';
import { clamp, lerp } from './util';

/** The colour of the distance in the town, the city, the country and the world. */
const AIR = ['#c9ae90', '#a39f92', '#a9aaa2', '#8fa9b8', '#0b1026'].map((c) => new THREE.Color(c));

export type Quality = 'low' | 'medium' | 'high';
const Q = { low: { dpr: 1, min: 0.6, shadow: 1024, ao: false, dof: false, grass: 0.35, smaa: SMAAPreset.LOW }, medium: { dpr: 1.25, min: 0.62, shadow: 2048, ao: true, dof: true, grass: 0.7, smaa: SMAAPreset.MEDIUM }, high: { dpr: 2, min: 0.75, shadow: 2048, ao: true, dof: true, grass: 1, smaa: SMAAPreset.HIGH } };

/** Turns every colour, for the other universes. */
const HUE = new THREE.Uniform(0);
/** Final grade: contrast, split-tone, vignette and fine grain, applied after tone mapping. */
class Grade extends Effect { constructor() { super('Grade', `uniform float uGrain, uHue;
  float hsh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void mainImage(const in vec4 i, const in vec2 uv, out vec4 o){ vec3 c=i.rgb; if (uHue != 0.) { vec3 k=vec3(.57735); float ch=cos(uHue); c=max(c*ch+cross(k,c)*sin(uHue)+k*dot(k,c)*(1.-ch),0.); } float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,1.06); vec3 sh=vec3(1.0,.98,1.01), hi=vec3(1.02,1.0,.95); c.g-=.035*smoothstep(.25,.75,c.r-c.b)*c.g;  c*=mix(sh,hi,smoothstep(.05,.75,l)); c=mix(c,c*c*(3.-2.*c),.12);
    vec2 d=uv-.5; d.x*=1.15; float v=smoothstep(.92,.28,length(d)); c*=mix(.62,1.,v); c+=(hsh(uv*vec2(1931.,1087.)+fract(time)*71.)-.5)*uGrain*(.3+.7*smoothstep(.0,.35,l)); o=vec4(c,i.a); }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uGrain', new THREE.Uniform(0.022)], ['uHue', HUE]]) }); } }

export class Renderer {
  gl: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(40, 1, 0.1, 60000); csm!: CSM; composer!: EffectComposer; private dof: DepthOfFieldEffect | null = null; private ao: N8AOPostPass | null = null; quality: Quality = 'high'; scale = 1; private csmR = 0; onGrass: (f: number) => void = () => {}; private slow = 0; private ft = 16; locked = false;
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' }); this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.toneMapping = THREE.NoToneMapping; this.gl.info.autoReset = false; this.gl.debug.checkShaderErrors = import.meta.env.DEV;
    this.scene.fog = new THREE.FogExp2('#c9ae90', 0.002);
  }
  setup(q: Quality) {
    // sun and cascades
    this.csm = new CSM({ camera: this.cam, parent: this.scene, cascades: 3, maxFar: 60, mode: 'custom', shadowMapSize: Q[q].shadow, lightDirection: SUN.clone().negate(), lightIntensity: 5.4, lightNear: 1, lightFar: 900, lightMargin: 260, shadowBias: -0.0004, customSplitsCallback: ((_n: number, _a: number, _f: number, t: number[]) => { t.push(0.16, 0.4, 1); }) as never }); this.csm.fade = true; setCSM(this.csm); for (const l of this.csm.lights) { l.color.copy(SUN_COLOR); l.shadow.normalBias = 0.03; l.shadow.radius = 2.4; }
    // sky: rotate the HDRI so its sun sits where the key light comes from
    const d = sky.image.data as Uint16Array | Float32Array, w = sky.image.width, h = sky.image.height; let best = -1, bx = 0; for (let y = Math.floor(h * 0.3); y < h * 0.5; y += 2) for (let x = 0; x < w; x += 2) { const o = (y * w + x) * 4; const l = d[o] + d[o + 1]; if (l > best) { best = l; bx = x; } }
    const u = (bx + 0.5) / w; const hdrAz = (u - 0.5) * Math.PI * 2; const sunAz = Math.atan2(SUN.z, SUN.x); const rot = new THREE.Euler(0, hdrAz - sunAz, 0);
    const pm = new THREE.PMREMGenerator(this.gl); this.scene.environment = pm.fromEquirectangular(sky).texture; pm.dispose(); this.scene.background = sky; this.scene.backgroundRotation.copy(rot); this.scene.environmentRotation.copy(rot); this.scene.environmentIntensity = 0.55; this.scene.backgroundIntensity = 0.62; this.scene.backgroundBlurriness = 0.02;
    this.composer = new EffectComposer(this.gl, { frameBufferType: THREE.HalfFloatType, depthBuffer: true }); this.setQuality(q);
  }
  setQuality(q: Quality) {
    this.quality = q; const c = Q[q]; this.scale = 1; this.composer.removeAllPasses(); this.composer.addPass(new RenderPass(this.scene, this.cam)); this.ao = null; this.dof = null;
    if (c.ao) { this.ao = new N8AOPostPass(this.scene, this.cam); const a = this.ao.configuration; a.halfRes = true; a.aoSamples = q === 'high' ? 16 : 8; a.denoiseSamples = q === 'high' ? 8 : 4; a.denoiseRadius = 10; a.intensity = 3.2; a.distanceFalloff = 0.6; a.color = new THREE.Color('#1a0f0a'); a.gammaCorrection = false; a.transparencyAware = false; this.composer.addPass(this.ao); }
    const fx: Effect[] = []; if (c.dof) { this.dof = new DepthOfFieldEffect(this.cam, { focusDistance: 5, focusRange: 3, bokehScale: 4, resolutionScale: q === 'high' ? 0.6 : 0.5 }); fx.push(this.dof); }
    fx.push(new BloomEffect({ mipmapBlur: true, intensity: 0.55, luminanceThreshold: 1.1, luminanceSmoothing: 0.35, radius: 0.78 })); this.composer.addPass(new EffectPass(this.cam, ...fx));
    this.composer.addPass(new EffectPass(this.cam, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), new Grade())); this.composer.addPass(new EffectPass(this.cam, new SMAAEffect({ preset: c.smaa })));
    for (const l of this.csm.lights) if (l.shadow.mapSize.x !== c.shadow) { l.shadow.mapSize.setScalar(c.shadow); l.shadow.map?.dispose(); l.shadow.map = null as never; } this.csm.shadowMapSize = c.shadow; this.onGrass(c.grass); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.gl.setPixelRatio(Math.min(devicePixelRatio, Q[this.quality].dpr) * this.scale); this.gl.setSize(w, h, false); this.composer.setSize(w, h, false); this.csm.updateFrustums(); }
  /** r is the ball radius in sim units; every range below follows it, so a rescale changes nothing on screen. */
  tune(r: number, focus: number, macro: number, S: number) {
    this.cam.near = 0.12 * r; this.cam.far = this.day || this.space ? Math.max(4e8 * S, (this.day ? 60000 : 6000) * r) : this.globe ? 2200000 * S : this.vast ? 150000 * S : this.wide ? 11000 * S : 1700 * S; if (this.cam.far > this.cam.near * 2e6) { /* millimetres in front, miles behind: past this ratio 32-bit depth divides by zero */ this.cam.near = Math.min(0.4 * r, this.cam.far / 2e6); this.cam.far = Math.min(this.cam.far, this.cam.near * 2e6); } this.cam.updateProjectionMatrix(); const F = this.scene.fog as THREE.FogExp2; F.color.copy(AIR[0]).lerp(AIR[1], this.wide).lerp(AIR[2], this.vast).lerp(AIR[3], this.globe).lerp(AIR[4], this.space).lerp(AIR[0], this.day); if (this.globe) { this.heavens.uK.value = this.globe * (1 - this.day); this.heavens.uSp.value = this.space; if (!this.heavens.mesh.parent) this.scene.add(this.heavens.mesh); this.heavens.mesh.visible = this.day < 1; if (this.globe >= 1) this.scene.background = this.day ? sky : null; } this.scene.backgroundIntensity = lerp(lerp(0.62, 0.5, this.wide), 0.56, this.vast); if (this.day) this.scene.backgroundIntensity = 0.62 * this.day; F.density = 0.0021 * this.haze / S;
    if (Math.abs(r / this.csmR - 1) > (this.day ? 0.0001 : 0.012)) { this.csmR = r; this.csm.maxFar = 72 * r; for (const l of this.csm.lights) { l.shadow.camera.near = 0.5 * r; l.shadow.camera.far = 900 * r; l.shadow.normalBias = 0.025 * r; } this.csm.lightMargin = 240 * r; this.csm.updateFrustums(); }
    if (this.ao) { this.ao.configuration.aoRadius = 1.5 * r; }
    if (this.dof) { const m = this.dof.cocMaterial; m.adoptCameraSettings(this.cam); m.focusDistance = focus - r * 0.4; m.focusRange = r * (11 + (1 - macro) * 40); this.dof.bokehScale = 1.6 + 2.9 * macro; }
  }
  /** Thins the air as the ball outgrows it, so the far side of town stays readable. */
  set hue(a: number) { HUE.value = a; }
  haze = 1; /** the city needs a longer view than the town */ wide = 0; /** and the country a longer one still */ vast = 0; /** then the planet, with a sky that runs out */ globe = 0; /** then no planet at all */ space = 0; /** and at the very end, a summer afternoon */ day = 0; heavens = new Heavens();
  /** Key light colour and strength, and how much comes back off the sky. */
  light(c: THREE.Color, key: number, env: number) { for (const l of this.csm.lights) { l.color.copy(c); l.intensity = key; l.shadow.bias = this.day ? -0.00005 : -0.0004; } this.scene.environmentIntensity = env; }
  /** Build every shader for the target it will really be drawn to, hidden places included, so nothing stutters when they appear. */
  async warm() { this.scene.add(this.heavens.mesh); this.gl.setRenderTarget(this.composer.inputBuffer); const p = this.gl.compileAsync(this.scene, this.cam); this.gl.setRenderTarget(null); this.scene.remove(this.heavens.mesh); await p; }
  prime() { const rt = new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType }); this.gl.setRenderTarget(rt); this.gl.render(this.scene, this.cam); this.gl.setRenderTarget(null); rt.dispose(); }
  render(dt: number) { this.csm.update(); this.gl.info.reset(); this.composer.render(dt); }
  private spot: { cam: THREE.PerspectiveCamera; rt: THREE.WebGLRenderTarget; quad: THREE.Scene; qc: THREE.OrthographicCamera } | null = null;
  /** Telephoto inset: draws only layer 1 (Gary, the ball, a patch of ground) into a corner of the finished frame. */
  inset(box: DOMRect, place: (cam: THREE.PerspectiveCamera) => void) {
    if (box.width < 8) return; if (!this.spot) { const cam = new THREE.PerspectiveCamera(24, 1, 0.01, 10); cam.layers.set(1); const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); const quad = new THREE.Scene(); quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: rt.texture, depthTest: false, depthWrite: false }))); this.spot = { cam, rt, quad, qc: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }; for (const l of this.csm.lights) l.layers.enable(1); }
    const { cam, rt, quad, qc } = this.spot, k = Math.min(devicePixelRatio, 2), w = Math.round(box.width * k), h = Math.round(box.height * k); if (rt.width !== w || rt.height !== h) rt.setSize(w, h); cam.aspect = w / h; place(cam); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const g = this.gl, ac = g.autoClear, su = g.shadowMap.autoUpdate; g.shadowMap.autoUpdate = false; g.setRenderTarget(rt); g.autoClear = true; g.render(this.scene, cam); g.shadowMap.autoUpdate = su; g.setRenderTarget(null); g.autoClear = false; const y = innerHeight - box.bottom; g.setViewport(box.left, y, box.width, box.height); g.setScissor(box.left, y, box.width, box.height); g.setScissorTest(true); g.toneMapping = THREE.ACESFilmicToneMapping; g.render(quad, qc); g.toneMapping = THREE.NoToneMapping; g.setScissorTest(false); g.setViewport(0, 0, innerWidth, innerHeight); g.autoClear = ac;
  }
  /** Lower internal resolution when frames run long; raise it again when there is headroom. */
  auto(dtMs: number) { if (this.locked || dtMs > 200) return; this.ft += (dtMs - this.ft) * 0.05; this.slow += dtMs; if (this.slow < 900) return; this.slow = 0; const s = this.ft > 18.6 ? this.scale * 0.9 : this.ft < 16.9 && this.scale < 1 ? this.scale * 1.05 : this.scale; const n = clamp(s, Q[this.quality].min, 1); if (Math.abs(n - this.scale) > 0.01) { this.scale = n; this.resize(); } }
}
