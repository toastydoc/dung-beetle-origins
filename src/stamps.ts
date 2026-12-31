import * as THREE from 'three';
import type { Game } from './game';
import type { State } from './country';
import { CONTINENTS } from './globe';
import { POWERS, type PowerKey } from './powerups';
import { CATALOG } from './catalog';
import { CRITTERS } from './catalog';
import { SUN, SUN_COLOR, U, look } from './materials';
import { skin } from './orbs';
import { RIGS, RigRenderer } from './rigs';

export interface Entry { key: string; name: string; desc: string; /** 0 to 7 */ place: number; kind: 'folk' | 'thing' | 'land' | 'power'; /** metres; 0 where a size would mean nothing */ size: number; lands?: State[] }
const PICNIC = new Set(['ant', 'ladybird', 'snail', 'caterpillar', 'ginger', 'squirrel']);
const title = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase());
/** Everything there is to collect, place by place, smallest first. */
export function entries(g: Game): Entry[] {
  const out: Entry[] = [], size = new Map<string, number>(); for (const p of g.props.all) size.set(p.type.item.key, Math.min(size.get(p.type.item.key) ?? 1e30, p.s)); size.set('last_star', 0); size.set('studio', size.get('studio') ?? 0);
  for (const i of CATALOG) if (size.has(i.key) && g.props.types.has(i.key)) out.push({ key: i.key, name: i.name, desc: i.desc, place: Math.max(1, Math.min(8, i.tier ?? 1)) - 1, kind: 'thing', size: size.get(i.key)! });
  const met = new Set<string>(); for (const c of g.critters.list) { if (met.has(c.key)) continue; met.add(c.key); const d = CRITTERS[c.key], f = c as unknown as Record<string, boolean>; out.push({ key: c.key, name: d.name, desc: d.desc, place: f.space ? 7 : f.world ? 6 : f.country ? 5 : f.metro ? 4 : f.town ? 3 : f.street ? 2 : PICNIC.has(c.key) ? 0 : 1, kind: 'folk', size: c.scale }); }
  for (const s of g.country.states) out.push({ key: 'state:' + s.name, name: title(s.name), desc: s.desc, place: 5, kind: 'land', size: 0, lands: [s] });
  for (const s of g.globe.lands) out.push({ key: 'nation:' + s.name, name: title(s.name), desc: s.desc, place: 6, kind: 'land', size: 0, lands: [s] });
  for (const k of Object.keys(CONTINENTS)) { const l = g.globe.lands.filter((s) => s.group === k); if (l.length) out.push({ key: 'continent:' + k, name: CONTINENTS[k][0], desc: CONTINENTS[k][1], place: 6, kind: 'land', size: 0, lands: l }); }
  for (const s of g.globe.states) if (s.sea) out.push({ key: 'ocean:' + s.name, name: title(s.name), desc: s.desc, place: 6, kind: 'land', size: 0, lands: [s] });
  out.push({ key: 'world', name: 'The World', desc: 'The box it came in. One piece missing.', place: 6, kind: 'land', size: 0 });
  for (const p of Object.values(POWERS)) out.push({ key: 'power:' + p.key, name: p.name, desc: p.desc, place: 0, kind: 'power', size: 0 });
  return out.sort((a, b) => a.size - b.size);
}
/** Card colours for each place: middle, edge. */
export const CARD: [string, string][] = [['#d98a5c', '#a2502f'], ['#a9b35c', '#66752f'], ['#d8b27a', '#9a6b3e'], ['#8fb0a4', '#4c7068'], ['#a8a4b4', '#5d5a70'], ['#c9bd7e', '#7f8244'], ['#7fb2c4', '#3a6d86'], ['#33407a', '#121736']];
export const LAND = ['#a3b85a', '#5f8a4a', '#e0bf78', '#eef0ea', '#8c8f6a', '#cfae5c', '#e9e2d2', '#6f9a86'], SEA = '#3f87ab';
const LAYER = 2, NAT = '#e9d9b4';

/** Runs f with the scene lit for a portrait: no sky, no haze, no planet. Then puts everything back. */
export function studio(R: Game['r'], key: number, f: () => void) {
  const gl = R.gl, S = R.scene, bg = S.background, env = S.environmentIntensity, fog = (S.fog as THREE.FogExp2).density, lights = R.csm.lights.map((l) => [l.color.clone(), l.intensity] as const), ac = gl.autoClear, su = gl.shadowMap.autoUpdate, cc = gl.getClearColor(new THREE.Color()), ca = gl.getClearAlpha(), uv = U.uView.value.clone(), gr = U.uGR.value;
  S.background = null; S.environmentIntensity = 1; (S.fog as THREE.FogExp2).density = 0; for (const l of R.csm.lights) { l.color.copy(SUN_COLOR); l.intensity = key; } U.uView.value.set(0, 0, -1e6, 1e-6); U.uGR.value = 0; gl.shadowMap.autoUpdate = false; gl.autoClear = true; gl.setClearColor(0, 0);
  f(); S.background = bg; S.environmentIntensity = env; (S.fog as THREE.FogExp2).density = fog; R.csm.lights.forEach((l, i) => { l.color.copy(lights[i][0]); l.intensity = lights[i][1]; }); U.uView.value.copy(uv); U.uGR.value = gr; gl.shadowMap.autoUpdate = su; gl.autoClear = ac; gl.setClearColor(cc, ca);
}

/** Portraits for the log, taken with the game's own renderer the first time each is needed. */
export class Stamps {
  private queue: { e: Entry; found: boolean; c: HTMLCanvasElement }[] = []; private cam = new THREE.PerspectiveCamera(26, 1, 0.05, 60); private rt: THREE.WebGLRenderTarget; private out: THREE.WebGLRenderTarget; private quad = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private m: THREE.ShaderMaterial; private made = new Map<string, HTMLCanvasElement>();
  constructor(private g: Game) {
    this.cam.layers.set(LAYER); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.out = new THREE.WebGLRenderTarget(4, 4);
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.rt.texture }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, dark: { value: 0 }, lit: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D t; uniform vec3 a, b; uniform float dark, lit; varying vec2 q;
        vec3 film(vec3 x){ x *= .56; return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
        void main(){ vec4 s = texture2D(t, q); float al; vec3 bg = mix(a, b, smoothstep(.1, .72, length(q - vec2(.5, .56)))); vec3 bs = pow(bg, vec3(1. / 2.2)); vec2 e = (q - vec2(.5, .13)) * vec2(1., 3.4); bs *= 1. - .3 * smoothstep(.42, .05, length(e));
          vec3 o; if (lit > .5) { al = clamp(max(s.r, max(s.g, s.b)) * 1.4, 0., 1.); o = 1. - (1. - bs) * (1. - pow(film(s.rgb), vec3(1. / 2.2))); } else { al = clamp(s.a, 0., 1.); o = bs * (1. - al) + pow(film(s.rgb / max(al, .01)), vec3(1. / 2.2)) * al; } if (dark > .5) o = mix(bs * .62, bs * .3, al); gl_FragColor = vec4(o, 1.); }` });
    this.quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m)); for (const l of g.r.csm.lights) l.layers.enable(LAYER); g.r.scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(LAYER); });
  }
  /** A canvas now, with the picture in it a moment later. */
  get(e: Entry, found: boolean, px: number) { const id = `${e.key}|${found}|${px}`; let c = this.made.get(id); if (!c) { c = document.createElement('canvas'); c.width = c.height = px; this.made.set(id, c); this.queue.push({ e, found, c }); } return c; }
  /** Forget what is still waiting: the player has turned the page. */
  drop() { for (const q of this.queue) for (const [k, c] of this.made) if (c === q.c) this.made.delete(k); this.queue = []; }
  get waiting() { return this.queue.length; }
  tick(ms = 7) { const t = performance.now(); while (this.queue.length && performance.now() - t < ms) { const q = this.queue.shift()!; if (q.e.lands || q.e.key === 'world') this.map(q.e, q.found, q.c); else this.take(q.e, q.found, q.c); } }
  model(e: Entry): THREE.Object3D {
    const g = this.g, o = new THREE.Group(); if (e.kind === 'power') return g.powers.model(e.key.slice(6) as PowerKey);
    if (e.kind === 'folk') { const { c, poses } = g.critters.portrait(e.key), d = new RigRenderer(RIGS[e.key], 1, o); d.begin(); d.push(poses, 1, true, c.tint); d.end(); return o; }
    const t = g.props.type(e.key), im = new THREE.InstancedMesh(t.geo, skin(e.key) ?? look(t.item.look, t.item.tier === 8), 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color(t.item.tint?.[0] ?? '#ffffff')); if (t.rests[0]) im.quaternion.copy(t.rests[0]); o.add(im); return o;
  }
  box(o: THREE.Object3D) { const b = new THREE.Box3(), m = new THREE.Matrix4(); o.updateMatrixWorld(true); o.traverse((x) => { const h = x as THREE.InstancedMesh; if (!h.isMesh) return; h.geometry.boundingBox ?? h.geometry.computeBoundingBox(); m.copy(h.matrixWorld); if (h.isInstancedMesh) { const i = new THREE.Matrix4(); h.getMatrixAt(0, i); m.multiply(i); } b.union(h.geometry.boundingBox!.clone().applyMatrix4(m)); }); return b; }
  private take(e: Entry, found: boolean, c: HTMLCanvasElement) {
    const R = this.g.r, gl = R.gl, S = R.scene, px = c.width, o = this.model(e), az = Math.atan2(SUN.x, SUN.z) + 0.75, el = e.kind === 'folk' ? 0.16 : 0.34; o.rotation.y += az + (e.kind === 'folk' ? 0.42 : 0.55); if (e.kind === 'thing') { /* long things lie across the picture */ const t = this.g.props.type(e.key), x = t.rests[0] ? t.axis.clone().applyQuaternion(t.rests[0]) : null; if (x && Math.hypot(x.x, x.z) > 0.6) o.rotation.y = az + 0.45 + Math.atan2(x.z, x.x); } S.add(o);
    const b = this.box(o), mid = b.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), cam = this.cam; cam.position.copy(mid).add(dir); cam.lookAt(mid); cam.updateMatrixWorld(); const v = new THREE.Vector3(), tan = Math.tan((cam.fov * Math.PI) / 360) * 0.88; let dist = 0; const inv = cam.matrixWorldInverse;
    /* fit the shape itself, not its box: anything long and thin would come out tiny */ const lo = new THREE.Vector2(1e9, 1e9), hi = new THREE.Vector2(-1e9, -1e9), pts: THREE.Vector3[] = [], mm = new THREE.Matrix4(); o.traverse((x) => { const h = x as THREE.InstancedMesh; if (!h.isMesh) return; const p = h.geometry.attributes.position, n = Math.max(1, Math.floor(p.count / 500)); mm.copy(inv).multiply(h.matrixWorld); if (h.isInstancedMesh) { const i = new THREE.Matrix4(); h.getMatrixAt(0, i); mm.multiply(i); } for (let i = 0; i < p.count; i += n) { const q = v.fromBufferAttribute(p, i).applyMatrix4(mm).clone(); pts.push(q); lo.min(q as never); hi.max(q as never); } });
    const ox = (lo.x + hi.x) / 2, oy = (lo.y + hi.y) / 2; mid.addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), ox).addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), oy); for (const v of pts) { v.x -= ox; v.y -= oy; dist = Math.max(dist, Math.max(Math.abs(v.x), Math.abs(v.y)) / tan + v.z + 1); } cam.position.copy(mid).addScaledVector(dir, dist); cam.near = dist * 0.05; cam.far = dist * 6; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    o.traverse((x) => { x.layers.set(LAYER); x.frustumCulled = false; x.castShadow = x.receiveShadow = false; });
    if (this.rt.width !== px) { this.rt.setSize(px, px); this.out.setSize(px, px); }
    const buf = new Uint8Array(px * px * 4); studio(R, 4.6, () => {
    gl.setRenderTarget(this.rt); gl.render(S, cam); const [a, d] = CARD[e.place]; this.m.uniforms.a.value.set(a); this.m.uniforms.b.value.set(d); this.m.uniforms.dark.value = found ? 0 : 1; this.m.uniforms.lit.value = /^(galaxy|nebula)_/.test(e.key) ? 1 : 0; gl.setRenderTarget(this.out); gl.render(this.quad, this.qc); gl.readRenderTargetPixels(this.out, 0, 0, px, px, buf); gl.setRenderTarget(null);
    }); S.remove(o); o.traverse((x) => { const i = x as THREE.InstancedMesh; if (i.isInstancedMesh) i.dispose(); });
    const im = new ImageData(px, px); for (let y = 0; y < px; y++) im.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4); c.getContext('2d')!.putImageData(im, 0, 0);
  }
  /** Places are drawn as pieces cut out of a map. */
  private map(e: Entry, found: boolean, c: HTMLCanvasElement) {
    const x = c.getContext('2d')!, n = c.width, [a, d] = CARD[e.place], k = x.createRadialGradient(n / 2, n * 0.44, n * 0.1, n / 2, n * 0.44, n * 0.72); k.addColorStop(0, a); k.addColorStop(1, d); x.fillStyle = k; x.fillRect(0, 0, n, n);
    const L = e.lands ?? this.g.globe.lands, polys = L.flatMap((s) => (s.parts ?? [s.poly]).map((p) => ({ p, s }))), all = polys.flatMap((q) => q.p), xs = all.map((p) => -p[0]), ys = all.map((p) => -p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), f = (n * 0.76) / Math.max(x1 - x0, y1 - y0), ox = n / 2 - ((x0 + x1) / 2) * f, oy = n / 2 - ((y0 + y1) / 2) * f;
    const path = (p: readonly (readonly number[])[], dy = 0) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo : x.moveTo).call(x, -q[0] * f + ox, -q[1] * f + oy + dy)); x.closePath(); }; if (!found) x.fillStyle = 'rgb(20 14 8 / .42)', x.fillRect(0, 0, n, n);
    for (const { p } of polys) { path(p, n * 0.028); x.fillStyle = found ? 'rgb(30 18 8 / .5)' : 'rgb(20 14 8 / .3)'; x.fill(); }
    for (const { p, s } of polys) { path(p); x.fillStyle = !found ? 'rgb(20 14 8 / .55)' : s.sea ? SEA : LAND[s.bio] ?? LAND[0]; x.fill(); if (found) { x.lineWidth = n * (L.length > 1 ? 0.008 : 0.018); x.strokeStyle = NAT; x.lineJoin = 'round'; x.stroke(); } }
  }
}
