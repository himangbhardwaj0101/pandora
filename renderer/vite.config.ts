import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react(), { name: 'strip-crossorigin', transformIndexHtml: (html) => html.replace(/ crossorigin/g, '') }],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    outDir: path.resolve(__dirname, '../dist-renderer'),
    emptyOutDir: true,
    target: 'chrome128',
    rollupOptions: { input: { widget: path.resolve(__dirname, 'widget.html'), gallery: path.resolve(__dirname, 'gallery.html') } }
  }
});
