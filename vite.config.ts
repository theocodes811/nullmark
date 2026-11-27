import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * In dev mode (`vite`), @vitejs/plugin-react injects an inline preamble script
 * and Vite HMR opens a local WebSocket. Relax CSP only during `serve` while
 * keeping production builds (`vite build`) locked to `script-src 'self'` and `connect-src 'none'`.
 */
function devCspPlugin(): Plugin {
  return {
    name: 'nullmark-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(
        /content="default-src 'self'[^"]*"/,
        `content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws://localhost:* ws://127.0.0.1:*; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"`,
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), devCspPlugin()],
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
