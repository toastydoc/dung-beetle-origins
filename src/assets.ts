import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
interface Entry { verts: number; tris: number; size: number[]; p: number; n: number; c: number; i: number }
const url = (p: string) => new URL(`assets/${p}`, document.baseURI).href;
export const pack = new Map<string, THREE.BufferGeometry>();
export const tex: Record<string, THREE.Texture> = {};
export let sky: THREE.DataTexture;
async function get(p: string) { const r = await fetch(url(p)); if (!r.ok) throw new Error(`Could not load ${p} (${r.status})`); return r; }
export async function loadAssets(onProgress: (f: number) => void) {
  let done = 0; const total = 9; const tick = <T>(x: T) => { onProgress(++done / total); return x; };
  const names: [string, boolean][] = [['gingham_check_diff', true], ['gingham_check_nor_gl', false], ['gingham_check_rough', false], ['leafy_grass_diff', true], ['leafy_grass_nor_gl', false], ['rough_linen_nor_gl', false]];
  const tl = new THREE.TextureLoader();
  const [index, bin, hdr] = await Promise.all([
    get('props.json').then((r) => r.json() as Promise<Record<string, Entry>>).then(tick), get('props.bin').then((r) => r.arrayBuffer()).then(tick),
    new HDRLoader().loadAsync(url('hdri/sky.hdr')).then(tick),
    ...names.map(([n, srgb]) => tl.loadAsync(url(`tex/${n}.jpg`)).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tex[n] = t; return tick(t); })),
  ]) as [Record<string, Entry>, ArrayBuffer, THREE.DataTexture];
  sky = hdr; sky.mapping = THREE.EquirectangularReflectionMapping;
  for (const [name, e] of Object.entries(index)) {
    const g = new THREE.BufferGeometry(); const p = new Int16Array(bin, e.p, e.verts * 3), c = new Uint8Array(bin, e.c, e.verts * 3), n = new Int8Array(bin, e.n, e.verts * 3);
    const P = new Float32Array(p.length), C = new Float32Array(p.length), N = new Float32Array(p.length);
    for (let i = 0; i < p.length; i++) { P[i] = p[i] / (32767 * 1.9); C[i] = (c[i] / 255) ** 2; N[i] = n[i] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, e.i, e.tris * 3), 1)); pack.set(name, g);
  }
}
