import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { pages } from './build/pages.ts';

/** The live site's headers, so the local preview and the browser tests run under the same rules. */
function liveHeaders(): Record<string, string> {
  const { headers } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../vercel.json'), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const all = Object.fromEntries(headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]));
  all['Content-Security-Policy'] = all['Content-Security-Policy']!.replace('wss:', 'wss: http://localhost:* ws://localhost:*');
  return all;
}

export default defineConfig(({ mode }) => {
  const root = import.meta.dirname;
  const env = { ...loadEnv(mode, root, ''), ...process.env };
  const artifact = mode === 'artifact';
  const names = artifact ? ['index', 'resume'] : ['index', 'resume', 'torch', 'beam-test'];
  const hasPdf = existsSync(resolve(root, 'public/resume.pdf'));
  // Vercel and Netlify both say where the site will live, which the sharing image needs.
  const host = env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`) || env.URL || '';
  return {
    root,
    base: artifact ? './' : '/',
    plugins: [react(), pages({ artifact, hasPdf, siteUrl: host.replace(/\/+$/, '') })],
    define: { __HAS_RESUME_PDF__: JSON.stringify(hasPdf), __ARTIFACT__: JSON.stringify(artifact) },
    build: {
      target: 'es2022',
      emptyOutDir: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: { input: Object.fromEntries(names.map((n) => [n, resolve(root, `${n}.html`)])) },
    },
    server: { port: 5173 },
    preview: { headers: liveHeaders() },
  };
});
