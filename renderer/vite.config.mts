import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react(), tailwindcss(), { name: 'strip-crossorigin', transformIndexHtml: (html) => html.replace(/ crossorigin/g, '') }],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    outDir: path.resolve(__dirname, '../dist-renderer'),
    emptyOutDir: true,
    target: 'chrome128',
    // Fonts go inline (data: URLs): Kyma pictures the pill as an SVG, and an SVG picture can't load
    // fonts from file://, so without this the wave shows the pill in a fallback font (wider, cut off).
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? true : undefined),
    // lib/sensitive.js, lib/phrase.js, lib/notes.js, lib/marks.js, lib/noteprefs.js, lib/tidy.js, lib/rules.js and lib/tags.js are shared with main (CommonJS); let Rollup turn them into modules.
    commonjsOptions: { include: [/node_modules/, /lib[\\/](?:sensitive|phrase|notes|noteprefs|marks|tags|tidy|rules)\.js$/] },
    rollupOptions: { input: { widget: path.resolve(__dirname, 'widget.html'), mneme: path.resolve(__dirname, 'mneme.html'), grab: path.resolve(__dirname, 'grab.html'), gallery: path.resolve(__dirname, 'gallery.html'), preview: path.resolve(__dirname, 'preview.html'), board: path.resolve(__dirname, 'board.html'), approve: path.resolve(__dirname, 'approve.html'), startup: path.resolve(__dirname, 'startup.html'), splash: path.resolve(__dirname, 'splash.html') } }
  }
});
