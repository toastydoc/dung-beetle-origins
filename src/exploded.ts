import * as THREE from 'three';
import type { Game } from './game';
import { TIERS } from './game';
import { type Entry, type Stamps, LAND, SEA, studio } from './stamps';
import { SUN, look } from './materials';
import { sizeOf } from './ui';
import { clamp, damp, lerp } from './util';

const $ = (id: string) => document.getElementById(id)!; const num = (n: number) => n.toLocaleString('en');
/** Its own camera layer, so the game never sees any of this. */ const LAYER = 3;
/** The most kinds hung in the air at once. The list always has all of them. */ const MOST = 48;
interface Row { e: Entry; n: number; b: HTMLButtonElement }
interface Piece { row: Row; o: THREE.Group; dir: THREE.Vector3; at: number; size: number; out: number; lift: number; tag: HTMLElement; w: number; h: number; shown: boolean; sx: number; sy: number; sr: number; /** half its height on screen */ sh: number; tall: number; z: number }
const v = new THREE.Vector3(), q = new THREE.Quaternion(), e3 = new THREE.Euler();

/** The pause screen: the ball taken apart, one of each thing in it, with how many there are. */
export class Exploded {
  on = false; private root = new THREE.Group(); private hub: THREE.Mesh; private rods: THREE.LineSegments; private rows: Row[] = []; private pieces: Piece[] = []; private queue: { row: Row; i: number; n: number }[] = []; private byKey: Map<string, Entry>; private slabs = new Map<string, THREE.BufferGeometry>();
  private cam = new THREE.PerspectiveCamera(36, 1, 0.1, 80); private rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); private back: THREE.FramebufferTexture | null = null; private key = ''; private quad = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private m: THREE.ShaderMaterial;
  private yaw = 0; private pitch = 0.2; private vy = 0; private zoom = 1; private R = 3; private pick: Row | null = null; private aim: { yaw: number; pitch: number } | null = null; private t = 0; private fade = 0; private drag: { x: number; y: number; moved: number } | null = null; private layer = -1; private box = new DOMRect();
  constructor(private g: Game, all: Entry[], private stamps: Stamps) {
    this.byKey = new Map(all.map((e) => [e.key, e])); this.hub = new THREE.Mesh(g.core.geometry, g.core.material); this.hub.layers.set(LAYER); this.root.add(this.hub);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MOST + 1) * 6), 3)); this.rods = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#e9d9b4', transparent: true, opacity: 0.42, fog: false })); this.rods.frustumCulled = false; this.rods.layers.set(LAYER); this.root.add(this.rods); this.cam.layers.set(LAYER);
    g.r.scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(LAYER); });
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.rt.texture }, bg: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D t, bg; uniform vec2 px; uniform float k; varying vec2 q;
        vec3 film(vec3 x){ x *= .56; return pow(clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
        void main(){ vec3 b = vec3(0.); for (int i = 0; i < 24; i++) { float f = float(i) + .5, r = sqrt(f / 24.) * 15., a = f * 2.39996; b += texture2D(bg, q + vec2(cos(a), sin(a)) * r * px * k).rgb; } b /= 24.; b = mix(b, mix(vec3(.11, .062, .03), b, .24), k);
          vec4 s = texture2D(t, q); float a = clamp(s.a, 0., 1.), w = smoothstep(0., .25, a); gl_FragColor = vec4(b * (1. - a) + mix(film(s.rgb), film(s.rgb / max(a, .01)) * a, w), 1.); }` });
    this.quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m));
    const st = $('stage'); st.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, y: e.clientY, moved: 0 }; st.setPointerCapture(e.pointerId); });
    st.addEventListener('pointermove', (e) => { const d = this.drag; if (!d) { st.style.cursor = this.under(e.clientX, e.clientY) ? 'pointer' : ''; return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy); if (d.moved < 5) return; this.aim = null; this.yaw += dx * 0.008; this.vy = dx * 0.4; this.pitch = clamp(this.pitch + dy * 0.006, -1.2, 1.2); });
    st.addEventListener('pointerup', (e) => { const d = this.drag; this.drag = null; if (d && d.moved < 5) { const p = this.under(e.clientX, e.clientY); this.choose(p?.row === this.pick ? null : p?.row ?? null); } }); st.addEventListener('pointercancel', () => { this.drag = null; });
    st.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.001), 0.7, 2.2); }, { passive: false }); $('layer').addEventListener('input', () => { this.layer = +($('layer') as HTMLSelectElement).value; this.fill(); });
  }
  /** The frozen game behind has been photographed, so it need not be drawn again. */
  get ready() { return this.on && !!this.back && this.key === this.now(); }
  private now() { const c = this.g.r.gl.domElement; return `${c.width}x${c.height} ${this.g.r.quality}`; }
  /** Call straight after the game has drawn a frame. */
  photograph() { const gl = this.g.r.gl, c = gl.domElement; this.key = this.now(); this.back?.dispose(); this.back = new THREE.FramebufferTexture(c.width, c.height); this.back.minFilter = this.back.magFilter = THREE.LinearFilter; gl.copyFramebufferToTexture(this.back); this.m.uniforms.bg.value = this.back; this.m.uniforms.px.value.set(1 / innerWidth, 1 / innerHeight); }
  open() {
    this.on = true; this.fade = 0; this.key = ''; this.layer = -1; this.zoom = 1; this.yaw = 0.4; this.pitch = 0.2; this.vy = 0; const P = this.g.pieces, sel = $('layer') as HTMLSelectElement, n = new Map<number, number>(); for (const [k, c] of P) { const e = this.byKey.get(k); if (e) n.set(e.place, (n.get(e.place) ?? 0) + c); }
    sel.replaceChildren(new Option('The whole ball', '-1'), ...[...n.keys()].sort((a, b) => a - b).map((i) => new Option(`${TIERS[i].name} (${num(n.get(i)!)})`, String(i)))); sel.hidden = n.size < 2; $('ball-size').textContent = sizeOf(this.g.ball.r * 2); this.fill();
  }
  close() { this.on = false; this.empty(); this.back?.dispose(); this.back = null; this.rt.setSize(4, 4); }
  private empty() { for (const p of this.pieces) this.drop(p); this.pieces = []; this.queue = []; $('tags').replaceChildren(); }
  private drop(p: Piece) { this.root.remove(p.o); p.tag.remove(); p.o.traverse((x) => { const i = x as THREE.InstancedMesh; if (i.isInstancedMesh) i.dispose(); }); }
  private fill() {
    this.empty(); this.t = 0; this.pick = null; this.aim = null; const list = [...this.g.pieces].map(([k, n]) => ({ e: this.byKey.get(k)!, n })).filter((r) => r.e && (this.layer < 0 || r.e.place === this.layer)).sort((a, b) => b.n - a.n || b.e.place - a.e.place || b.e.size - a.e.size);
    this.rows = list.map((r) => { const b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('b'); a.textContent = r.e.name; c.textContent = `×${num(r.n)}`; b.append(a, c); const row: Row = { ...r, b }; b.onclick = () => this.choose(this.pick === row ? null : row); return row; }); $('contents').replaceChildren(...this.rows.map((r) => r.b)); $('contents').scrollTop = 0;
    const items = list.reduce((s, r) => s + r.n, 0); $('ball-n').textContent = items ? `${num(items)} item${items === 1 ? '' : 's'}, ${num(list.length)} kind${list.length === 1 ? '' : 's'}` : 'Nothing in it yet. It is early.';
    // half of them for how many there are, the rest for how big they are
    const show = new Set(this.rows.slice(0, this.rows.length > MOST ? MOST / 2 : MOST)); for (const r of [...this.rows].sort((a, b) => b.e.place - a.e.place || b.e.size - a.e.size)) if (show.size < MOST) show.add(r); const S = [...show]; $('ball-few').textContent = S.length < this.rows.length ? `Showing ${S.length} kinds. Pick any other from the list to see it.` : '';
    /* big next to small, so nothing crowds */ S.sort((a, b) => this.rank(a) - this.rank(b)); const N = S.length, half = Math.ceil(N / 2), mix = S.map((_, i) => S[i % 2 ? half + (i >> 1) : i >> 1] ?? S[N - 1]); this.R = N < 8 ? 2 : N < 20 ? 2.3 : 2.3 + 1.1 * Math.min(1, (N - 20) / 28); this.queue = mix.map((row, i) => ({ row, i, n: N })); this.say();
  }
  private rank(r: Row) { return r.e.place * 100 + (r.e.size > 0 ? Math.log(r.e.size) : 90); }
  /** How large to draw it: true sizes run from a crumb to a galaxy, so only the order is kept. */
  private scale(r: Row) { const l = this.rows.map((x) => this.rank(x)), a = Math.min(...l), b = Math.max(...l), n = Math.min(this.rows.length, MOST); return lerp(0.55, 1.05, b > a ? (this.rank(r) - a) / (b - a) : 0.5) * (n < 20 ? 1.05 : lerp(1.05, 0.85, (n - 20) / 28)); }
  private build(row: Row, dir: THREE.Vector3) {
    const e = row.e, o = new THREE.Group(), k = this.scale(row), globe = e.key === 'world' ? this.byKey.get('planet_blue') : undefined, m = globe ? this.stamps.model(globe) : e.lands || e.key === 'world' ? this.slab(e) : this.stamps.model(e), b = this.stamps.box(m), c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), f = k / Math.max(z.x, z.y, z.z, 1e-9), hold = new THREE.Group(); m.position.sub(c); hold.add(m); hold.scale.setScalar(f); o.add(hold);
    o.traverse((x) => { x.layers.set(LAYER); x.frustumCulled = false; x.castShadow = x.receiveShadow = false; }); o.scale.setScalar(1e-4); this.root.add(o);
    const tag = document.createElement('div'), n = document.createElement('b'), t = document.createElement('span'); n.textContent = `×${num(row.n)}`; t.textContent = e.name; tag.append(n, t); $('tags').append(tag); const p: Piece = { row, o, dir, at: this.t, size: k, out: 0, lift: 0, tag, w: tag.offsetWidth, h: tag.offsetHeight, shown: false, sx: 0, sy: 0, sr: 0, sh: 0, tall: z.y * f, z: 0 }; this.pieces.push(p); return p;
  }
  /** A country cut out like a biscuit. */
  private slab(e: Entry) {
    let geo = this.slabs.get(e.key); if (!geo) { const L = e.lands ?? this.g.globe.lands, shapes = L.flatMap((s) => (s.parts ?? [s.poly]).map((p) => ({ p, c: new THREE.Color(s.sea ? SEA : LAND[s.bio] ?? LAND[0]) }))), xs = shapes.flatMap((s) => s.p.map((a) => a[0])), ys = shapes.flatMap((s) => s.p.map((a) => a[1])), w = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), pos: number[] = [], nor: number[] = [], col: number[] = [], soil = new THREE.Color('#7a5232');
      for (const { p, c } of shapes) { const g0 = new THREE.ExtrudeGeometry(new THREE.Shape(p.map((a) => new THREE.Vector2(-a[0] / w, a[1] / w))), { depth: 0.09, bevelEnabled: false }), g = g0.index ? g0.toNonIndexed() : g0; const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); (Math.abs(N.getZ(i)) > 0.5 ? c : soil).toArray(col, col.length); } g.dispose(); }
      geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.slabs.set(e.key, geo); }
    const im = new THREE.InstancedMesh(geo, look('matte', true), 1); im.setMatrixAt(0, new THREE.Matrix4().makeRotationX(-0.25)); im.setColorAt(0, new THREE.Color('#ffffff')); const o = new THREE.Group(); o.add(im); return o;
  }
  /** Bring one round to the front, with what it says in the log. */
  private choose(row: Row | null) {
    this.pick?.b.classList.remove('on'); this.pick = row; this.say(); if (!row) return; row.b.classList.add('on'); row.b.scrollIntoView({ block: 'nearest' }); let p = this.pieces.find((x) => x.row === row); const wait = this.queue.findIndex((x) => x.row === row);
    if (!p && wait >= 0) { const w = this.queue.splice(wait, 1)[0]; p = this.build(row, this.dir(w.i, w.n)); } if (!p) { /* not one of those on show: it takes the place of the last one asked for */ const old = this.pieces.findIndex((x) => x.row.b.dataset.extra); if (old >= 0) { delete this.pieces[old].row.b.dataset.extra; this.drop(this.pieces[old]); this.pieces.splice(old, 1); } row.b.dataset.extra = '1'; p = this.build(row, new THREE.Vector3(0.35, 0.93, 0.1).normalize()); }
    const d = p.dir; this.aim = { yaw: -Math.atan2(d.x, d.z), pitch: clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.2, 1.2) };
  }
  private say() { const r = this.pick, s = $('about'); s.hidden = !r; $('stage-tip').hidden = !!r || !this.rows.length; if (!r) return; s.children[0].textContent = `${r.e.name} ×${num(r.n)}`; s.children[1].textContent = r.e.desc; }
  private dir(i: number, n: number) { const y = n < 2 ? 0.1 : (1 - ((i + 0.5) / n) * 2) * 0.93, r = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.6; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); }
  private under(x: number, y: number) { let best: Piece | null = null; for (const p of this.pieces) if (Math.hypot(p.sx + this.box.left - x, p.sy + this.box.top - y) < p.sr && (!best || p.z > best.z)) best = p; return best; }
  render(dt: number, spin: number) {
    const R = this.g.r, gl = R.gl, still = this.g.reducedMotion; this.t += dt; this.fade = still ? 1 : Math.min(1, this.fade + dt / 0.35); this.box = $('stage').getBoundingClientRect(); const B = this.box; if (B.width < 10) return;
    { const t0 = performance.now(); let k = 0; while (this.queue.length && k++ < 4 && performance.now() - t0 < 6) { const w = this.queue.shift()!; this.build(w.row, this.dir(w.i, w.n)); } }
    if (spin) { this.aim = null; this.yaw += spin; } if (this.aim) { const d = Math.atan2(Math.sin(this.aim.yaw - this.yaw), Math.cos(this.aim.yaw - this.yaw)); this.yaw += d * (still ? 1 : 1 - Math.exp(-dt * 6)); this.pitch = still ? this.aim.pitch : damp(this.pitch, this.aim.pitch, 6, dt); } else if (!this.drag) { this.vy = damp(this.vy, still ? 0 : 0.13, 2.5, dt); this.yaw += this.vy * dt; }
    // turning the ball moves the pieces round it; each one keeps facing the front, so it can always be read
    const turn = q.setFromEuler(e3.set(this.pitch, this.yaw, 0, 'XYZ')).clone(), az = Math.atan2(SUN.x, SUN.z) + 0.75, el = 0.2, look0 = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, az), tip = new THREE.Quaternion().setFromAxisAngle(v.set(1, 0, 0), -el), face = look0.clone().multiply(tip);
    this.hub.quaternion.copy(face).multiply(turn).multiply(this.g.ball.q); const hub = this.pieces.length || this.queue.length ? 0.92 : 1.5; this.hub.scale.setScalar(hub); const reach = this.R + 0.72, tan = Math.tan((this.cam.fov * Math.PI) / 360), dist = (reach / tan / Math.min(1, B.width / B.height) + 0.6) / this.zoom;
    const cam = this.cam; cam.aspect = B.width / B.height; cam.position.set(0, 0, dist).applyQuaternion(face); cam.quaternion.copy(face); cam.near = Math.max(0.3, dist - reach - 2); cam.far = dist + reach + 3; cam.setViewOffset(B.width, B.height, -B.left, -B.top, innerWidth, innerHeight); cam.updateMatrixWorld();
    const rod = this.rods.geometry.attributes.position as THREE.BufferAttribute; let j = 0; const px = B.height / (2 * tan);
    for (const p of this.pieces) {
      const age = this.t - p.at, x = still ? 1 : clamp(age / 0.55), pop = 1 + 2.3 * (x - 1) ** 3 + 1.3 * (x - 1) ** 2; p.out = pop; const on = p.row === this.pick; p.lift = still ? +on : damp(p.lift, on ? 1 : 0, 8, dt); const far = (this.R + ((p.size * 7.3) % 0.5) - 0.2) * lerp(0.25, 1, pop);
      v.copy(p.dir).applyQuaternion(turn); const depth = v.z; v.multiplyScalar(far + p.lift * 0.9); const vx = v.x, vy = v.y, vz = v.z; v.applyQuaternion(face); p.o.position.copy(v); p.o.scale.setScalar(Math.max(1e-4, pop * (1 + p.lift * 0.75))); p.o.quaternion.copy(look0).multiply(q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 0.45 + (still ? 0 : Math.sin(this.t * 0.7 + p.dir.x * 9) * 0.35)));
      const s = px / (dist - vz); p.sx = B.width / 2 + vx * s; p.sy = B.height / 2 - vy * s; p.sr = p.size * (1 + p.lift * 0.75) * 0.5 * s; p.sh = p.sr * p.tall / p.size; p.z = depth; const l = far + p.lift * 0.9, in0 = hub * 0.96 / l, in1 = Math.max(in0, 1 - (p.size * 0.42) / l); rod.setXYZ(j++, v.x * in0, v.y * in0, v.z * in0); rod.setXYZ(j++, v.x * in1, v.y * in1, v.z * in1);
    }
    rod.needsUpdate = true; this.rods.geometry.setDrawRange(0, j); this.label(B);
    const c = gl.domElement; if (this.rt.width !== c.width || this.rt.height !== c.height) this.rt.setSize(c.width, c.height);
    gl.info.reset(); studio(R, 4.6, () => { R.scene.add(this.root); gl.setRenderTarget(this.rt); gl.render(R.scene, cam); R.scene.remove(this.root); gl.setRenderTarget(null); this.m.uniforms.k.value = this.fade; gl.render(this.quad, this.qc); });
  }
  /** Nearest first; a label that would sit on another one waits its turn. */
  private label(B: DOMRect) {
    const floor = B.height - (this.pick ? $('about').offsetHeight + 8 : 30);
    const taken: [number, number, number, number][] = []; for (const p of [...this.pieces].sort((a, b) => b.lift - a.lift || b.z - a.z)) {
      const x = clamp(p.sx - p.w / 2, 4, B.width - p.w - 4), y = p.sy + p.sh + 5, slack = p.shown ? 0 : 4; const ok = p.row !== this.pick && p.out > 0.9 && p.z > (p.shown ? -0.12 : 0) && y + p.h < floor && y > 0 && !taken.some((t) => x < t[2] + slack && x + p.w > t[0] - slack && y < t[3] + slack && y + p.h > t[1] - slack); if (ok) taken.push([x, y, x + p.w, y + p.h]); if (ok !== p.shown) { p.shown = ok; p.tag.classList.toggle('on', ok); }
      p.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
  }
}
