import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// One self-contained index.html: works on GitHub Pages and as an artifact.
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { target: 'es2020', assetsInlineLimit: 1e9 } });
