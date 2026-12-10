import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// One self-contained index.html: works on GitHub Pages and as an artifact.
// Each build stamps a build id into <meta name="build"> so open tabs can notice a newer deploy and reload.
const BUILD = Date.now().toString(36);
const stamp = { name: 'build-stamp', transformIndexHtml: html => html.replace('<head>', `<head>\n<meta name="build" content="${BUILD}">`) };
export default defineConfig({ base: './', plugins: [stamp, viteSingleFile()], build: { target: 'es2020', assetsInlineLimit: 1e9 } });
