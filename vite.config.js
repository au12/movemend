import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
export default defineConfig({
  root: 'web', base: './', define: { __VERSION__: JSON.stringify(version) },
  resolve: { alias: { postprocessing: fileURLToPath(new URL('./web/src/pp-stub.js', import.meta.url)) } },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 }
});
