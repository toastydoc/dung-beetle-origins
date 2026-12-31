declare module 'n8ao' {
  import { Pass } from 'postprocessing';
  import { Camera, Color, Scene } from 'three';
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, w?: number, h?: number);
    configuration: { aoRadius: number; distanceFalloff: number; intensity: number; color: Color; halfRes: boolean; aoSamples: number; denoiseSamples: number; denoiseRadius: number; gammaCorrection: boolean; screenSpaceRadius: boolean; transparencyAware: boolean };
  }
}
