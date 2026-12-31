import { defineConfig } from 'vite';
// Relative base so the build runs from any folder (itch.io, GitHub Pages, a subdirectory).
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 6000 }, server: { port: 5179 } });
