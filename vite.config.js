import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { liveSite } from './server/live-site.js';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  plugins: [liveSite()],
  build: {
    manifest: true,
    rollupOptions: { input: { index: resolve('index.html'), live: resolve('live.html') } },
  },
});
